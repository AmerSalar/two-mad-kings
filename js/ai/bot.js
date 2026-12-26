// A bot that plays by the same rules as people. It reads the board (public), and only its OWN
// wheat, deck and recharge times. It judges cards by their numbers and abilities, never by name,
// so new cards work without touching this file.
import { MAP, WALL_TILE } from "../config/map.js";
import { STANDARD, isBanned } from "../config/matchRules.js";
import { createRng } from "../engine/rng.js";
import { isBlocker, isRanger } from "../engine/rules.js";

export const LEVELS = Object.freeze({
  easy: { think: 70, mistakes: 0.45, farmers: 8, name: "Easy" },
  normal: { think: 28, mistakes: 0.15, farmers: 13, name: "Normal" },
  hard: { think: 10, mistakes: 0, farmers: 16, name: "Hard" },
});
export const STYLES = Object.freeze({
  balanced: { attack: 0.5, early: 3, opening: 5 },
  rush: { attack: 0.68, early: 2, opening: 3 },
  defend: { attack: 0.36, early: 3, opening: 5 },
  economy: { attack: 0.48, early: 4, opening: 9 },
});

const ability = (card, type) => card.abilities.find((a) => a.type === type);
const dpsOf = (card) => {
  const a = card.attack;
  if (!a) return 0;
  const many = (a.count ?? 1) * (ability(card, "pierce") ? 1.6 : 1) * (ability(card, "splash") ? 1.5 : 1);
  return (a.damage * many) / a.every;
};
const isTrick = (card) => card.abilities.some((a) => ["mine", "grenade", "spikes", "ignite"].includes(a.type));

export class Bot {
  constructor({ side, level = "hard", style = "balanced", seed = 1, rules = STANDARD }) {
    this.side = side;
    this.level = LEVELS[level];
    this.style = STYLES[style];
    this.lanes = rules.lanes;
    this.farmCols = rules.farmCols;
    // smaller or larger farms: the same share of the fields as on the standard map
    const fields = rules.lanes * rules.farmCols;
    this.farmers = Math.max(1, Math.round((this.level.farmers * fields) / (STANDARD.lanes * STANDARD.farmCols)));
    this.early = Math.min(this.style.early, fields);
    this.settled = Math.min(7, Math.ceil(this.farmers * 0.85)); // farmers it wants before a siege
    this.rng = createRng(seed * 7919 + side * 104729 + 17);
    this.next = 5 + this.rng.int(10);
    this.plan = null;
    this.push = this.rng.int(this.lanes);
    this.pushLeft = 3;
  }

  /** Returns the commands to send this tick (usually none). */
  think(match) {
    if (match.tick < this.next || match.over) return [];
    this.next = match.tick + this.level.think;
    this.m = match;
    this.me = match.players[this.side];
    this.hand = [...this.me.deck].map((id) => match.cards[id]).filter((c) => !isBanned(c, match.tune));
    this.guards = this.hand.some((c) => c.category === "defence" && !ability(c, "grenade")); // some modes have no defenders
    const out = [];
    for (let i = 0; i < 2; i++) {
      const cmd = this.decide();
      if (!cmd || out.some((c) => c.card === cmd.card)) break;
      if (match.placeError(this.side, cmd.card, cmd.lane, cmd.tile)) break;
      out.push(cmd);
      break;
    }
    return out;
  }

  ready(card) {
    return this.m.rechargeLeft(this.side, card.id) <= 0;
  }
  can(card) {
    return this.ready(card) && this.me.wheat >= card.cost;
  }
  free(lane, tile) {
    return tile >= WALL_TILE && tile < MAP.defenceTiles && !this.m.unitAt(this.side, lane, tile);
  }
  /** Enemy distance from my castle, in tiles. */
  dist(u) {
    return this.side === 0 ? u.x : MAP.laneTiles - u.x;
  }

  survey(lane) {
    const { m, side } = this;
    const foes = m.troops[lane][1 - side];
    const mine = m.defenders[lane][side];
    let hp = 0;
    let near = 99;
    let speed = 0.3;
    for (const f of foes) {
      hp += f.hp + f.shield * 0.8;
      const d = this.dist(f);
      if (d < near) (near = d), (speed = Math.max(0.2, f.speed * m.tune.offence));
    }
    let dps = 0;
    let wallHp = 0;
    let front = -1;
    for (let l = Math.max(0, lane - 1); l <= Math.min(this.lanes - 1, lane + 1); l++) {
      for (const u of m.defenders[l][side]) {
        if (!isRanger(u.card) || (l !== lane && !u.card.attack.lanes)) continue;
        dps += dpsOf(u.card);
      }
    }
    let tricks = 0;
    for (const u of mine) {
      if (isBlocker(u.card)) wallHp += u.hp;
      if (isTrick(u.card)) tricks++;
      if (u.card.attack?.shot === "melee" && u.cd < 6) tricks += 1;
      if (!u.wall) front = Math.max(front, u.tile);
    }
    for (const u of m.troops[lane][side]) if (foes.length) dps += (u.card.attack.damage / u.card.attack.every) * 0.4;
    const time = Math.max(1, near / speed) + wallHp / 45;
    const need = foes.length ? hp / Math.max(8, Math.min(time, 40)) : 0;
    return { lane, foes, mine, hp, near, dps, wallHp, front, need, tricks };
  }

  decide() {
    const lanes = Array.from({ length: this.lanes }, (_, l) => this.survey(l));
    const urgent = (this.guards ? lanes : [])
      .filter((s) => s.foes.length && s.dps + s.tricks * 25 < s.need * 1.15 && s.near < 24)
      .sort((a, b) => a.near - b.near || b.need - a.need);
    const slip = this.level.mistakes && this.rng.next() < this.level.mistakes;
    if (urgent.length && !slip) {
      const cmd = this.defend(urgent[0]) ?? (urgent[1] && this.defend(urgent[1]));
      if (cmd) return cmd;
      if (urgent[0].near < 12 && this.me.wheat < 200) return null; // save up for the answer
    }
    if (!this.guards && !slip) {
      const cmd = this.intercept(lanes);
      if (cmd !== undefined) return cmd;
    }
    const farms = this.m.farmers[this.side].length;
    const minutes = this.m.time / 60;
    const goal = Math.min(this.farmers, this.style.opening + minutes * 5);
    if (farms < goal || farms < this.early) {
      const cmd = this.farm();
      if (cmd) return cmd;
      if (farms < this.early) return null;
    }
    const siege = this.siege(lanes, minutes, farms);
    if (siege !== undefined) return siege;
    if (this.plan && this.usable(this.plan)) {
      if (!this.can(this.plan.card) || this.me.wheat < this.plan.card.cost + this.reserve(minutes)) return null;
      const cmd = this.plan.attack ? this.attackWith(this.plan.card, lanes) : this.fortify(this.plan.card, lanes);
      this.plan = null;
      if (cmd) return cmd;
    }
    this.plan = this.choosePlan(lanes, minutes);
    return null;
  }

  /**
   * Later in the match single attackers achieve little, so the bot saves up and then sends
   * everything it has down one lane. Returns undefined when it is not planning a siege.
   */
  siege(lanes, minutes, farms) {
    if (this.assault) {
      const troops = this.hand.filter((c) => c.category === "offence" && this.can(c));
      if (troops.length && this.m.tick < this.assault.until) {
        const s = lanes[this.assault.lane];
        // Slow, tough troops first; quick ones and helpers catch up.
        const card = this.weighted(troops.map((c) => ({ c, w: (this.attackValue(c, s) ** 2) / c.speed }))).c;
        const back = card.speed > 0.4 ? 0 : MAP.offenceTiles - 1;
        return { type: "place", card: card.id, lane: s.lane, tile: this.ahead(s, MAP.defenceTiles + back) };
      }
      if (this.m.tick >= this.assault.until || this.me.wheat < 150) this.assault = null;
      return null;
    }
    if (farms < this.settled || minutes < 3) return undefined;
    const late = Math.min(12, Math.max(0, minutes - 9));
    if (this.saving === undefined) {
      // a long match must be decided some day: every style commits more and more
      if (this.rng.next() > this.style.attack * 0.35 + late * 0.05) return undefined;
      this.saving = this.m.tick + 1200 + late * 100;
    }
    const goal = Math.min(700 + minutes * 130, 2600 + late * 200);
    if (this.me.wheat < goal && this.m.tick < this.saving) return null;
    this.saving = undefined;
    const list = lanes.map((s) => {
      const guard = this.m.defenders[s.lane][1 - this.side].reduce((n, u) => n + u.card.cost * (u.hp / u.maxHp), 0);
      return { lane: s.lane, w: 1 / (200 + guard) ** 2.5 };
    });
    this.assault = { lane: this.weighted(list).lane, until: this.m.tick + 260 + late * 40 };
    return null;
  }

  /** Wheat per second. */
  income() {
    return this.m.farmers[this.side].length * 1.67 * this.m.tune.wheat;
  }
  /** Without defenders, wheat to keep for a fire pot, in case a lane is nearly lost. */
  reserve(minutes) {
    const pot = !this.guards && minutes > 2 && this.hand.find((c) => ability(c, "grenade") && this.ready(c));
    return pot ? pot.cost : 0;
  }
  usable(plan) {
    return this.m.rechargeLeft(this.side, plan.card.id) < 4 && this.m.tick < plan.until;
  }

  farm() {
    const card = this.hand.find((c) => c.category === "economy");
    if (!this.can(card)) return null;
    for (let tile = WALL_TILE - 1; tile >= WALL_TILE - this.farmCols; tile--) {
      for (let lane = 0; lane < this.lanes; lane++) {
        if (!this.m.unitAt(this.side, lane, tile)) return { type: "place", card: card.id, lane, tile };
      }
    }
    return null;
  }

  weighted(list) {
    let sum = 0;
    for (const o of list) sum += o.w;
    if (sum <= 0) return null;
    let r = this.rng.next() * sum;
    for (const o of list) if ((r -= o.w) <= 0) return o;
    return list[list.length - 1];
  }

  // ---- defence ----
  defend(s) {
    const options = [];
    for (const card of this.hand) {
      if (card.category !== "defence" || !this.can(card)) continue;
      const spot = this.spotFor(card, s, true);
      if (spot) options.push({ card, ...spot });
    }
    const best = this.level.mistakes ? this.weighted(options) : this.weighted(options.map((o) => ({ ...o, w: o.w ** 3 })));
    return best ? { type: "place", card: best.card.id, lane: best.lane ?? s.lane, tile: best.tile } : null;
  }

  /** Where this card helps in a lane, and how much (w). Null when it makes no sense there.
   *  worth: the share of its price that a fire pot must destroy. */
  spotFor(card, s, urgent, worth = 0.8) {
    const { lane, foes, near, mine } = s;
    const get = (t) => ability(card, t);
    const rear = () => {
      const lead = urgent ? near - 1.5 : 99;
      for (let t = 1; t < 7; t++) if (t < lead && this.free(lane, t)) return t;
      if (this.free(lane, 0) && lead > 0) return 0;
      return this.free(lane, WALL_TILE) ? WALL_TILE : null;
    };
    if (isRanger(card)) {
      let tile = rear();
      if (tile === null) return null;
      if (card.attack.range < 6) {
        // short range: stand close to the line
        for (let t = Math.min(7, Math.floor(near) - 3); t > 1; t--) if (this.free(lane, t)) { tile = t; break; }
      }
      let w = dpsOf(card) / card.cost;
      if (card.attack.lanes) w *= lane > 0 && lane < this.lanes - 1 ? 2.1 : 1.5;
      if (card.attack.shot === "lob" && foes.some((f) => f.shield > 0)) w *= 1.8;
      if (get("slow")) w *= mine.some((u) => ability(u.card, "slow")) ? 0.8 : 1.9;
      if ((get("pierce") || get("splash")) && foes.length < 2) w *= 0.75;
      if (near < 6) w *= 0.7;
      return { tile, w: w * 6 };
    }
    if (isBlocker(card)) {
      if (s.dps < 8 && !urgent) return null;
      if (mine.some((u) => isBlocker(u.card) && u.hp > u.maxHp * 0.4)) return null;
      const lead = urgent ? Math.floor(near - 1.2) : 9;
      for (let t = Math.min(9, lead); t >= Math.max(1, Math.min(s.front, 7)); t--) {
        if (this.free(lane, t)) return { tile: t, w: 0.4 + (card.hp / card.cost) * 0.022 + (s.dps > 15 ? 0.4 : 0) };
      }
      return null;
    }
    const mine_ = get("mine");
    if (mine_) {
      const lead = foes[0] ? near - 1 - mine_.arm * 0.42 : 10;
      const t = Math.floor(Math.min(lead, 9));
      if (t < 1 || mine.some((u) => ability(u.card, "mine"))) return null;
      return this.free(lane, t) ? { tile: t, w: s.hp > 500 ? 1.4 : 0.5 } : null;
    }
    const pot = get("grenade");
    if (pot) {
      if (!foes.length) return null;
      let best = null;
      for (let t = 0; t < MAP.defenceTiles; t++) {
        if (!this.free(lane, t)) continue;
        let value = 0;
        for (let l = Math.max(0, lane - pot.lanes); l <= Math.min(this.lanes - 1, lane + pot.lanes); l++) {
          for (const f of this.m.troops[l][1 - this.side]) {
            if (f.hidden) continue;
            const ahead = this.dist(f) - f.speed * this.m.tune.offence * pot.delay * (f.state === "walk" ? 1 : 0);
            if (Math.abs(ahead - t - 0.5) <= pot.tiles + 0.4) value += Math.min(pot.damage, f.hp) * (f.card.cost / f.maxHp);
          }
        }
        if (value > card.cost * worth && (!best || value > best.value)) best = { tile: t, value, w: 1.1 + value / 200 };
      }
      return best;
    }
    if (get("spikes")) {
      if (mine.some((u) => ability(u.card, "spikes"))) return null;
      const wall = mine.find((u) => isBlocker(u.card));
      const wagon = foes.some((f) => f.card.tags.includes(get("spikes").destroys));
      const t = wall ? wall.tile + 1 : Math.floor(Math.min(8, near - 1));
      if (t < 1 || !this.free(lane, t)) return null;
      return { tile: t, w: wagon ? 6 : wall ? 1.2 : 0.3 };
    }
    const fire = get("ignite");
    if (fire) {
      if (mine.some((u) => ability(u.card, "ignite"))) return null;
      const archers = mine.filter((u) => u.card.attack && fire.ammo.includes(u.card.attack.ammo));
      const power = archers.reduce((n, u) => n + dpsOf(u.card), 0);
      if (power < 25) return null;
      const t = Math.max(...archers.map((u) => u.tile)) + 1;
      for (let k = t; k < Math.min(t + 3, near - 1); k++) if (this.free(lane, k)) return { tile: k, w: power / 22 };
      return null;
    }
    if (card.attack?.shot === "melee") {
      const t = foes.length ? Math.floor(Math.min(near - 1.6, 8)) : 6;
      if (t < 0 || !this.free(lane, t)) return null;
      const big = foes.some((f) => f.hp + f.shield > 700);
      return { tile: t, w: big ? 2 : 0.35 };
    }
    const t = rear();
    return t !== null && t >= 0 ? { tile: t, w: 0.6 } : null;
  }

  fortify(card, lanes) {
    let best = null;
    for (const s of lanes) {
      const spot = this.spotFor(card, s, s.foes.length > 0);
      if (!spot) continue;
      const need = 14 / (6 + s.dps + (isRanger(card) ? 0 : 6)) + (s.foes.length ? 0.4 : 0) + this.rng.next() * 0.2;
      if (!best || spot.w * need > best.score) best = { score: spot.w * need, lane: s.lane, tile: spot.tile };
    }
    return best ? { type: "place", card: card.id, lane: best.lane, tile: best.tile } : null;
  }

  // ---- choosing what to save up for ----
  choosePlan(lanes, minutes) {
    const bare = lanes.filter((s) => s.dps < 8).length;
    let attack = this.guards ? this.style.attack : 1;
    if (this.guards && minutes > 1 && bare > this.lanes / 2) attack -= 0.2;
    if (minutes > 6) attack += Math.min(0.4, (minutes - 6) * 0.03);
    const wantAttack = this.rng.next() < attack;
    const options = [];
    for (const card of this.hand) {
      if (card.category === "economy" || (card.category === "offence") !== wantAttack) continue;
      if (this.m.rechargeLeft(this.side, card.id) > 4) continue;
      let w;
      if (wantAttack) w = Math.max(...lanes.map((s) => this.attackValue(card, s)));
      else w = Math.max(0, ...lanes.map((s) => this.spotFor(card, s, s.foes.length > 0)?.w ?? 0));
      const wait = Math.max(0, card.cost - this.me.wheat) / Math.max(1, this.income());
      if (w > 0) options.push({ card, attack: wantAttack, w: (w * w) / (1 + wait * 0.06), until: this.m.tick + 500 });
    }
    return this.weighted(options);
  }

  // ---- offence ----
  /** How well an attacker suits the enemy's defence in a lane. Around 1 is normal. */
  attackValue(card, s) {
    const foe = this.m.defenders[s.lane][1 - this.side];
    const friends = this.m.troops[s.lane][this.side];
    const get = (t) => ability(card, t);
    let straight = 0;
    let lob = 0;
    let blockers = 0;
    let tall = 0;
    let soft = 0;
    let spikes = 0;
    for (const u of foe) {
      const c = u.card;
      if (isRanger(c)) c.attack.shot === "lob" ? (lob += dpsOf(c)) : (straight += dpsOf(c));
      if (u.wall) continue;
      if (isBlocker(c)) c.tags.includes("tall") ? tall++ : blockers += u.ladder ? 0 : 1;
      else if (ability(c, "spikes")) spikes++;
      else soft++;
    }
    const fire = straight + lob;
    const hp = card.hp + (get("shield")?.hp ?? 0) * (get("shield")?.ignores.length > 1 && lob > straight ? 0.3 : 1);
    // Tiles the troop can be expected to cross under fire, relative to its price.
    const seconds = hp / (fire + 9);
    const reach = Math.min(1.6, (seconds * card.speed) / 9);
    let v = 0.45 + reach;
    if (card.cost > 250) v *= friends.length ? 1.15 : 0.95;
    if (get("vault")) v *= blockers && !tall ? 1.6 : tall ? 0.5 : 0.95;
    if (get("ladder")) v *= blockers ? 1.8 : 0.6;
    if (get("tunnel")) v *= soft + blockers + tall >= 2 ? 1.7 : 0.7;
    if (get("crush")) v *= spikes ? 0.15 : blockers + tall ? 0.8 : soft ? 1.5 : 1;
    if (get("detonate")) v *= soft + blockers + tall >= 2 ? 1.6 : 0.7;
    if (get("aura")) v *= friends.length >= 2 ? 1.9 : friends.length ? 1.2 : 0.5;
    if (get("summon")) v *= 1.2;
    if (card.attack.castle) v *= friends.length ? 1.35 : 0.9;
    if (card.speed > 0.6 && fire < 8 && !blockers && !tall) v *= 1.4;
    if (get("enrage") && lob > straight) v *= 0.7;
    return v;
  }

  attackWith(card, lanes) {
    if (this.pushLeft <= 0) {
      // Pick the weakest lane for the next push, with some surprise.
      const list = lanes.map((s) => {
        const guard = this.m.defenders[s.lane][1 - this.side].reduce((n, u) => n + u.card.cost, 0);
        return { lane: s.lane, w: 1 / (150 + guard) ** 1.6 };
      });
      this.push = this.weighted(list).lane;
      this.pushLeft = 2 + this.rng.int(5);
    }
    this.pushLeft--;
    const list = lanes.map((s) => ({
      lane: s.lane,
      w: this.attackValue(card, s) ** 2 * (s.lane === this.push ? 5 : 0.45) * (s.foes.length ? 1.15 : 1),
    }));
    const lane = this.weighted(list).lane;
    const slow = card.speed <= 0.4;
    const tile = MAP.defenceTiles + (slow ? MAP.offenceTiles - 1 : this.rng.int(MAP.offenceTiles));
    return { type: "place", card: card.id, lane, tile: this.ahead(lanes[lane], tile) };
  }
  /** Without defenders, a troop must not start behind the enemy's back. */
  ahead(s, tile) {
    return this.guards || !s.foes.length ? tile : Math.max(0, Math.min(tile, Math.floor(s.near) - 1));
  }

  /**
   * Without defenders, troops must stop troops. Compares both sides' health times damage in every lane,
   * and answers the nearest attack that would get through. Undefined when all lanes are safe.
   */
  intercept(lanes) {
    const power = (list) => {
      let hp = 0;
      let dps = 0;
      for (const [card, life] of list) (hp += life), (dps += card.attack.damage / card.attack.every);
      return hp * dps;
    };
    const alive = (list) => list.map((u) => [u.card, u.hp + u.shield]);
    const danger = [];
    for (const s of lanes) {
      if (!s.foes.length || s.near > MAP.sideTiles + 2) continue;
      const far = Math.max(...s.foes.map((f) => this.dist(f)));
      const own = alive(this.m.troops[s.lane][this.side].filter((u) => this.dist(u) <= far));
      const foe = power(alive(s.foes));
      if (power(own) < foe) danger.push({ s, own, foe });
    }
    if (!danger.length) return undefined;
    danger.sort((a, b) => a.s.near - b.s.near);
    for (const { s, own, foe } of danger) {
      // a crowd in a lane that is nearly lost: throw a fire pot, or save up for it if that takes only seconds
      const pot = s.near < MAP.defenceTiles && this.hand.find((c) => ability(c, "grenade") && this.ready(c));
      const spot = pot && this.spotFor(pot, s, true, 0.5);
      if (spot && this.can(pot)) return { type: "place", card: pot.id, lane: s.lane, tile: spot.tile };
      if (spot && this.me.wheat + this.income() * 8 >= pot.cost) return null;
      const options = [];
      for (const card of this.hand) {
        if (card.category !== "offence" || !this.can(card)) continue;
        const life = card.hp + (ability(card, "shield")?.hp ?? 0);
        const blast = ability(card, "detonate");
        const wins = blast ? s.hp / Math.max(s.hp - blast.damage, s.hp * 0.2) : power([...own, [card, life]]) / foe;
        options.push({ card, w: (Math.min(1.3, wins) ** 2 / Math.sqrt(card.cost)) ** 2 });
      }
      const best = this.weighted(options);
      if (best) return { type: "place", card: best.card.id, lane: s.lane, tile: this.ahead(s, MAP.sideTiles - 1) };
    }
    return danger[0].s.near < 12 ? null : undefined; // save up for the answer
  }
}
