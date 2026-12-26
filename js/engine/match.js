// The match engine: pure rules, fixed ticks, no DOM, no Three.js, no network and no clock.
// It never looks at a card's id. Cards are numbers plus abilities (see abilities/index.js).
import { MAP, WALL_TILE } from "../config/map.js";
import { ECONOMY } from "../config/economy.js";
import { MAX_FARM_COLS, STANDARD, isBanned, rechargeOf, tuning, withExtras } from "../config/matchRules.js";
import { SIM } from "../config/sim.js";
import { createRng } from "./rng.js";
import { compileHooks } from "./abilities/index.js";
import { deckProblems, tileX, zoneError, zoneOf } from "./rules.js";

const hookCache = new WeakMap();
const hooksOf = (card) => {
  let h = hookCache.get(card);
  if (!h) hookCache.set(card, (h = compileHooks(card)));
  return h;
};
const NONE = Object.freeze([]);
/** Positions sit on a fine binary grid, so Blue's and Red's sums round the same way. */
const snap = (x) => Math.round(x * 4096) / 4096;
const MIN_TILE = WALL_TILE - MAX_FARM_COLS;
const COLS = MAP.sideTiles - MIN_TILE;
const slot = (lane, tile) => lane * COLS + tile - MIN_TILE;
const perLane = (lanes) => Array.from({ length: lanes }, () => [[], []]);

export class Match {
  /** rules: what the host chose, see config/matchRules.js. */
  constructor({ seed = 1, decks, cards, rules = STANDARD, castleHp = null }) {
    decks.forEach((d) => {
      const problems = deckProblems(d, cards);
      if (problems.length) throw new Error(`Invalid deck: ${problems.join(", ")}`);
    });
    this.cards = cards;
    this.lanes = rules.lanes;
    this.farmCols = rules.farmCols;
    this.tune = tuning(rules);
    this.offenceFrom = this.tune.offenceFrom;
    this.rng = createRng(seed);
    this.dt = 1 / SIM.tickRate;
    this.tick = 0;
    this.length = MAP.laneTiles;
    this.castleStop = snap(MAP.laneTiles - SIM.wallContact);
    this.units = new Map();
    this.troops = perLane(this.lanes); // [lane][side], attackers
    this.defenders = perLane(this.lanes); // [lane][side], defenders including wall rangers
    this.farmers = [[], []];
    this.grid = [new Array(this.lanes * COLS).fill(null), new Array(this.lanes * COLS).fill(null)];
    this.shots = [];
    this.pending = [];
    this.doomed = [];
    this.events = [];
    this.nextId = 1;
    this.nextShot = 1;
    this.winner = null; // 0, 1 or "draw"
    const start = cards[ECONOMY.starterCard].cost;
    this.players = decks.map((deck) => ({
      deck: new Set(withExtras(deck, this.tune)),
      wheat: start,
      castle: castleHp ?? this.tune.castleHp,
      readyAt: new Map(),
      stats: { wheat: 0, placed: 0, kills: 0, lost: 0, castleDamage: 0, spent: 0 },
    }));
  }

  get time() {
    return this.tick * this.dt;
  }
  get over() {
    return this.winner !== null;
  }

  // ---- questions the abilities ask ----
  enemies(side, lane) {
    return this.troops[lane]?.[1 - side] ?? NONE;
  }
  friends(side, lane) {
    return this.troops[lane]?.[side] ?? NONE;
  }
  enemyDefenders(side, lane) {
    return this.defenders[lane]?.[1 - side] ?? NONE;
  }
  /** Tiles walked from the unit's own castle. */
  progress(unit) {
    return unit.dir > 0 ? unit.x : this.length - unit.x;
  }
  buffed(unit) {
    return unit.auraTick >= this.tick - 1;
  }
  slowed(unit) {
    return unit.slowUntil > this.tick;
  }
  /** How fast a unit works: only the Faster offence mode changes it. */
  pace(unit) {
    return unit.kind === "offence" ? this.tune.offence : 1;
  }
  rateOf(unit) {
    return this.pace(unit) * (this.slowed(unit) ? 1 - unit.slowBy : 1) * unit.rageRate;
  }
  speedOf(unit) {
    return (
      unit.speed *
      this.pace(unit) *
      (this.slowed(unit) ? 1 - unit.slowBy : 1) *
      unit.rageSpeed *
      (this.buffed(unit) ? unit.auraSpeed : 1)
    );
  }
  damageMul(unit) {
    return this.buffed(unit) ? unit.auraDamage : 1;
  }

  // ---- things that happen ----
  emit(event) {
    this.events.push(event);
  }
  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
  addWheat(side, amount) {
    this.players[side].wheat += amount;
    this.players[side].stats.wheat += amount;
  }
  /** Damage is queued, then applied at the end of the tick, so neither side acts first. */
  hit(target, amount, kind, source = null, slow = null) {
    this.pending.push({ target, amount, kind, side: source ? source.side : -1, slow });
  }
  hitCastle(side, amount) {
    this.pending.push({ castle: side, amount });
  }
  kill(unit, cause) {
    if (!unit.alive) return;
    unit.alive = false;
    unit.hp = 0;
    this.units.delete(unit.id);
    if (unit.tile !== null) this.grid[unit.side][slot(unit.lane, unit.tile)] = null;
    const p = this.players;
    if (cause !== "used" && cause !== "shovel") {
      p[unit.side].stats.lost++;
      p[1 - unit.side].stats.kills++;
    }
    this.dirty = true;
    this.emit({ t: "die", id: unit.id, side: unit.side, lane: unit.lane, x: unit.x, cause });
  }
  /** For kills made while units are acting: takes effect at the end of the tick, for fairness. */
  killLater(unit, cause) {
    this.doomed.push({ unit, cause });
  }
  breakShield(unit) {
    unit.shield = 0;
    this.emit({ t: "shieldBreak", id: unit.id });
    for (const h of unit.hooks.shieldBroken) h.fn(this, unit, h.p);
  }
  startMotion(unit, kind, to, seconds) {
    const time = seconds ?? Math.abs(to - unit.x) / Math.max(0.05, unit.speed * this.pace(unit));
    unit.motion = { kind, from: unit.x, to, left: time, total: time };
    unit.state = kind;
    this.emit({ t: "motion", id: unit.id, kind });
  }
  summon(cardId, by, offset) {
    const card = this.cards[cardId];
    const x = Math.min(Math.max(by.x + by.dir * offset, 0.3), this.length - 0.3);
    return this.spawn(card, by.side, by.lane, null, x, by.id);
  }

  spawn(card, side, lane, tile, x, parent = 0) {
    const unit = {
      id: this.nextId++,
      card,
      hooks: hooksOf(card),
      kind: card.category,
      side,
      dir: side === 0 ? 1 : -1,
      lane,
      tile,
      x,
      wall: tile === WALL_TILE,
      hp: card.hp,
      maxHp: card.hp,
      shield: 0,
      maxShield: 0,
      speed: card.speed ?? 0,
      cd: 0,
      castleCd: 0,
      engaged: false,
      burst: 0,
      burstCd: 0,
      alive: true,
      born: this.time,
      bornTick: this.tick,
      state: "idle",
      motion: null,
      hidden: false, // underground
      untargetable: false,
      invulnerable: tile === WALL_TILE || card.category === "economy",
      armed: false,
      ladder: false,
      enraged: false,
      rageSpeed: 1,
      rageRate: 1,
      auraTick: -9,
      auraSpeed: 1,
      auraDamage: 1,
      slowUntil: -1,
      slowBy: 0,
      moveTo: x,
      vars: {},
    };
    this.units.set(unit.id, unit);
    if (unit.kind === "offence") this.troops[lane][side].push(unit);
    else {
      this.grid[side][slot(lane, tile)] = unit;
      (unit.kind === "economy" ? this.farmers[side] : this.defenders[lane][side]).push(unit);
    }
    for (const h of unit.hooks.spawn) h.fn(this, unit, h.p);
    this.emit({ t: "spawn", unit, parent });
    return unit;
  }

  // ---- commands ----
  unitAt(side, lane, tile) {
    return this.grid[side][slot(lane, tile)];
  }
  /** Seconds until the card can be used again. */
  rechargeLeft(side, cardId) {
    return Math.max(0, ((this.players[side].readyAt.get(cardId) ?? 0) - this.tick) * this.dt);
  }
  /** Returns null if allowed, or a key of REASONS. */
  placeError(side, cardId, lane, tile) {
    if (this.over) return "over";
    const player = this.players[side];
    if (typeof cardId !== "string" || !player?.deck.has(cardId)) return "card";
    if (!Number.isInteger(lane) || lane < 0 || lane >= this.lanes || !zoneOf(tile, this.farmCols)) return "tile";
    const card = this.cards[cardId];
    if (isBanned(card, this.tune)) return "banned";
    const wrong = zoneError(card, tile, this.farmCols, this.offenceFrom);
    if (wrong) return wrong;
    if (card.category !== "offence" && this.unitAt(side, lane, tile)) return "taken";
    if (this.rechargeLeft(side, cardId) > 0) return "recharge";
    if (player.wheat < card.cost) return "wheat";
    return null;
  }
  /** Where a new troop starts: in the middle of the tile. When troops may start among the enemy, it
   *  steps up to the rearmost enemy on that tile, or the two would walk away from each other. */
  startX(side, lane, tile) {
    let x = tileX(side, tile);
    if (this.offenceFrom >= MAP.defenceTiles) return x;
    const dir = side === 0 ? 1 : -1;
    const middle = x;
    for (const e of this.enemies(side, lane)) {
      if (e.alive && !e.hidden && Math.abs(e.x - middle) <= 0.5 && (e.x - x) * dir < 0) x = e.x;
    }
    return x;
  }
  place(side, cardId, lane, tile) {
    const reason = this.placeError(side, cardId, lane, tile);
    if (reason) return { ok: false, reason };
    const card = this.cards[cardId];
    const player = this.players[side];
    player.wheat -= card.cost;
    player.readyAt.set(cardId, this.tick + Math.round(rechargeOf(card, this.tune) / this.dt));
    player.stats.placed++;
    player.stats.spent += card.cost;
    const troop = card.category === "offence";
    const unit = this.spawn(card, side, lane, troop ? null : tile, troop ? this.startX(side, lane, tile) : tileX(side, tile));
    return { ok: true, unit };
  }
  shovelError(side, lane, tile) {
    if (this.over) return "over";
    if (!Number.isInteger(lane) || lane < 0 || lane >= this.lanes || !zoneOf(tile, this.farmCols)) return "tile";
    const unit = this.unitAt(side, lane, tile);
    return unit && unit.kind === "defence" ? null : "empty";
  }
  shovel(side, lane, tile) {
    const reason = this.shovelError(side, lane, tile);
    if (reason) return { ok: false, reason };
    const unit = this.unitAt(side, lane, tile);
    this.kill(unit, "shovel");
    this.sweep();
    return { ok: true, unit };
  }

  // ---- one tick ----
  step() {
    if (this.over) return;
    this.tick++;
    for (const u of this.units.values()) {
      if (u.alive && u.hooks.tick.length) for (const h of u.hooks.tick) if (u.alive) h.fn(this, u, h.p);
    }
    for (let lane = 0; lane < this.lanes; lane++) {
      for (let side = 0; side < 2; side++) for (const u of this.troops[lane][side]) if (u.alive) this.stepTroop(u);
      for (let side = 0; side < 2; side++) {
        for (const u of this.defenders[lane][side]) if (u.alive && u.card.attack) this.stepDefender(u);
      }
      for (let side = 0; side < 2; side++) for (const u of this.troops[lane][side]) u.x = u.moveTo;
    }
    this.stepShots();
    this.applyDamage();
    if (this.dirty) this.sweep();
    const [a, b] = this.players;
    if (a.castle <= 0 || b.castle <= 0) {
      this.winner = a.castle <= 0 && b.castle <= 0 ? "draw" : a.castle <= 0 ? 1 : 0;
      this.emit({ t: "end", winner: this.winner });
    }
  }

  sweep() {
    this.dirty = false;
    const alive = (u) => u.alive;
    for (let lane = 0; lane < this.lanes; lane++) {
      for (let side = 0; side < 2; side++) {
        this.troops[lane][side] = this.troops[lane][side].filter(alive);
        this.defenders[lane][side] = this.defenders[lane][side].filter(alive);
      }
    }
  }

  /** Can this defender stop this troop? Wall rangers, traps and laddered blockers cannot. */
  blocks(defender, troop) {
    if (!defender.alive || defender.wall || defender.untargetable) return false;
    return !(defender.ladder && troop.card.tags.includes("foot"));
  }

  /** The nearest enemy troop or defender within arm's reach, or null. */
  obstacle(unit) {
    let best = null;
    let bestD = SIM.contact;
    for (const e of this.troops[unit.lane][1 - unit.side]) {
      if (!e.alive || e.hidden) continue;
      const d = (e.x - unit.x) * unit.dir;
      if (d >= 0 && d <= bestD) (best = e), (bestD = d);
    }
    for (const e of this.defenders[unit.lane][1 - unit.side]) {
      const d = (e.x - unit.x) * unit.dir;
      if (d >= 0 && d < bestD && this.blocks(e, unit)) (best = e), (bestD = d);
    }
    return best;
  }

  stepTroop(u) {
    u.moveTo = u.x;
    if (u.motion) {
      const m = u.motion;
      m.left -= this.dt * (this.slowed(u) ? 1 - u.slowBy : 1);
      const k = Math.min(1, 1 - m.left / m.total);
      u.moveTo = u.dir > 0 ? snap(m.from + (m.to - m.from) * k) : this.length - snap(this.length - m.from + (m.from - m.to) * k);
      if (k >= 1) {
        u.motion = null;
        u.hidden = false;
        u.state = "walk";
        this.emit({ t: "motion", id: u.id, kind: "end" });
      }
      return;
    }
    const attack = u.card.attack;
    const rate = this.rateOf(u) * this.dt;
    u.cd -= rate;
    u.castleCd -= rate;
    const target = this.obstacle(u);
    if (target) {
      for (const h of u.hooks.blocked) if (h.fn(this, u, target, h.p)) return;
      u.state = "attack";
      if (!u.engaged) {
        u.engaged = true;
        u.cd = Math.max(u.cd, attack.every * 0.4); // the first swing takes a moment
      }
      if (u.cd <= 0) {
        u.cd = attack.every;
        this.hit(target, attack.damage * this.damageMul(u), "melee", u);
      }
      return;
    }
    u.engaged = false;
    const at = this.progress(u);
    if (at >= this.castleStop - 1e-6) {
      for (const h of u.hooks.atCastle) if (h.fn(this, u, h.p)) return;
      const every = attack.castleEvery ?? attack.every;
      if (u.state !== "castle") u.castleCd = Math.max(u.castleCd, every * 0.4);
      u.state = "castle";
      if (u.castleCd <= 0) {
        u.castleCd = every;
        this.hitCastle(1 - u.side, (attack.castle ?? attack.damage) * this.damageMul(u));
      }
      return;
    }
    u.state = "walk";
    const to = Math.min(snap(at + this.speedOf(u) * this.dt), this.castleStop);
    u.moveTo = u.dir > 0 ? to : this.length - to;
  }

  /** The nearest enemy troop ahead of a defender, no further than `range` tiles. */
  targetAhead(u, lane, range) {
    let best = null;
    let bestD = range + 0.5;
    for (const e of this.enemies(u.side, lane)) {
      if (!e.alive || e.hidden) continue;
      const d = (e.x - u.x) * u.dir;
      if (d >= -0.4 && d <= bestD) (best = e), (bestD = d);
    }
    return best;
  }

  stepDefender(u) {
    const a = u.card.attack;
    u.cd -= this.dt;
    if (u.burst > 0 && (u.burstCd -= this.dt) <= 0) this.fire(u);
    if (u.cd > 0) return;
    if (a.shot === "melee") {
      const target = this.targetAhead(u, u.lane, a.range);
      if (!target) return;
      u.cd = a.every;
      this.hit(target, a.damage, "melee", u);
      this.emit({ t: "strike", id: u.id });
      return;
    }
    for (const dl of a.lanes ?? [0]) {
      if (!this.targetAhead(u, u.lane + dl, a.range)) continue;
      u.cd = a.every;
      u.burst = a.count ?? 1;
      this.fire(u);
      return;
    }
  }

  fire(u) {
    const a = u.card.attack;
    u.burst--;
    u.burstCd = 0.12;
    for (const dl of a.lanes ?? [0]) {
      const lane = u.lane + dl;
      if (lane < 0 || lane >= this.lanes) continue;
      const shot = {
        id: this.nextShot++,
        side: u.side,
        dir: u.dir,
        lane,
        x: u.x,
        ammo: a.ammo,
        damage: a.damage,
        lob: a.shot === "lob",
        lit: false,
        slow: null,
        splash: null,
        pierced: null,
        target: null,
        left: a.range + 1,
        done: false,
      };
      if (shot.lob) {
        const target = this.targetAhead(u, lane, a.range);
        if (!target) continue;
        shot.target = target;
        shot.aim = target.x;
        shot.flight = shot.left = Math.max(0.6, Math.abs(target.x - u.x) / SIM.lobSpeed);
      }
      for (const h of u.hooks.launch) h.fn(this, u, shot, h.p);
      this.shots.push(shot);
      this.emit({ t: "shot", shot, by: u.id, fromLane: u.lane });
    }
  }

  stepShots() {
    let live = 0;
    for (const s of this.shots) {
      if (s.lob) this.stepLob(s);
      else this.stepStraight(s);
      if (!s.done) this.shots[live++] = s;
    }
    this.shots.length = live;
  }

  stepLob(s) {
    if (s.target.alive && !s.target.hidden) s.aim = s.target.x;
    s.left -= this.dt;
    if (s.left > 0) return;
    s.done = true;
    let main = s.target.alive && !s.target.hidden ? s.target : null;
    if (!main) {
      let bestD = 0.6;
      for (const e of this.enemies(s.side, s.lane)) {
        const d = Math.abs(e.x - s.aim);
        if (e.alive && !e.hidden && d <= bestD) (main = e), (bestD = d);
      }
    }
    if (main) this.hit(main, s.damage, "lob", s, s.slow);
    if (s.splash) {
      const reach = Math.floor(s.splash.radius);
      for (let lane = s.lane - reach; lane <= s.lane + reach; lane++) {
        for (const e of this.enemies(s.side, lane)) {
          if (e === main || !e.alive || e.hidden || Math.abs(e.x - s.aim) > s.splash.radius) continue;
          this.hit(e, s.damage * s.splash.fraction, "lob", s, s.slow);
        }
      }
    }
    this.emit({ t: "shotEnd", id: s.id, x: s.aim, lane: s.lane, hit: !!main, splash: !!s.splash });
  }

  stepStraight(s) {
    const move = Math.min(s.left, SIM.projectileSpeed * this.dt);
    const from = s.x;
    const to = from + s.dir * move;
    for (const f of this.defenders[s.lane][s.side]) {
      if (!f.hooks.passing.length || !f.alive || f.wall) continue;
      const d = (f.x - from) * s.dir;
      if (d >= 0 && d <= move) for (const h of f.hooks.passing) h.fn(this, f, s, h.p);
    }
    let first = null;
    let firstD = move + 0.25;
    for (const e of this.enemies(s.side, s.lane)) {
      if (!e.alive || e.hidden) continue;
      const d = (e.x - from) * s.dir;
      if (d < -0.45 || d > firstD) continue;
      if (s.pierced) {
        if (d > move || s.pierced.includes(e.id)) continue;
        s.pierced.push(e.id);
        this.hit(e, s.damage, "straight", s, s.slow);
      } else (first = e), (firstD = d);
    }
    s.x = to;
    s.left -= move;
    if (first) {
      this.hit(first, s.damage, "straight", s, s.slow);
      s.done = true;
      this.emit({ t: "shotEnd", id: s.id, x: first.x, lane: s.lane, hit: true, splash: false });
    } else if (s.left <= 1e-6) {
      s.done = true;
      this.emit({ t: "shotEnd", id: s.id, x: s.x, lane: s.lane, hit: false, splash: false });
    }
  }

  applyDamage() {
    const list = this.pending;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (d.castle !== undefined) {
        const p = this.players[d.castle];
        const dealt = Math.min(p.castle, d.amount);
        p.castle -= dealt;
        this.players[1 - d.castle].stats.castleDamage += dealt;
        if (dealt > 0) this.emit({ t: "castle", side: d.castle, hp: p.castle });
        continue;
      }
      const u = d.target;
      if (!u.alive || u.invulnerable || (u.untargetable && u.kind === "defence")) continue;
      if (u.hidden && d.kind !== "ground") continue;
      let left = d.amount;
      for (const h of u.hooks.damaged) left = h.fn(this, u, left, d.kind, h.p);
      if (left <= 0) continue;
      u.hp -= left;
      if (d.slow) {
        u.slowUntil = this.tick + Math.round(d.slow.duration / this.dt);
        u.slowBy = d.slow.factor;
      }
      if (u.hp <= 0) this.kill(u, d.kind);
    }
    list.length = 0;
    for (const { unit, cause } of this.doomed) this.kill(unit, cause);
    this.doomed.length = 0;
  }
}
