// What one player can see. Fed by messages from the match server (local or remote), and read
// by the renderer, the interface and the sounds. It holds no rules.
import { MAP } from "../config/map.js";
import { STANDARD, tuning } from "../config/matchRules.js";
import { SIM } from "../config/sim.js";
import { CARDS, CARD_LIST } from "../data/cards.js";
import { AMMO, FLAG, STATES, decodeSnapshot } from "./protocol.js";

const num = (n, lo, hi) => typeof n === "number" && n >= lo && n <= hi;

export class ClientView {
  /** rules: what the host chose, already checked with cleanRules. */
  constructor({ side, deck, rules = STANDARD, delayMs = 100, now = () => performance.now() }) {
    this.side = side;
    this.deck = deck;
    this.rules = rules;
    this.tune = tuning(rules);
    this.now = now;
    this.delayTicks = (delayMs / 1000) * SIM.tickRate;
    this.listeners = new Set();
    this.reset();
  }
  reset() {
    this.units = new Map();
    this.shots = new Map();
    this.castles = [this.tune.castleHp, this.tune.castleHp];
    this.wheat = 0;
    this.readyAt = new Map();
    this.tick = 0;
    this.clock = null; // local ms at tick 0
    this.winner = null;
    this.stats = null;
    this.duration = 0;
    this.unknown = 0;
    this.frozenAt = null;
    this.income = 0;
    this.lastSeq = 0;
  }
  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit(e) {
    for (const fn of this.listeners) fn(e);
  }

  // ---- time ----
  heard(tick) {
    if (tick > this.tick) this.tick = tick;
    const start = this.now() - tick * (1000 / SIM.tickRate);
    if (this.clock === null || Math.abs(start - this.clock) > 1500) this.clock = start;
    else this.clock += (start - this.clock) * (start < this.clock ? 0.2 : 0.02); // trust the fastest packets
  }
  freeze(on) {
    if (on && this.frozenAt === null) this.frozenAt = this.now();
    else if (!on && this.frozenAt !== null) {
      if (this.clock !== null) this.clock += this.now() - this.frozenAt;
      this.frozenAt = null;
    }
  }
  /** Best guess of the server's tick right now. */
  serverTick() {
    if (this.clock === null) return 0;
    return Math.max(0, ((this.frozenAt ?? this.now()) - this.clock) / (1000 / SIM.tickRate));
  }
  drawTick() {
    return this.serverTick() - this.delayTicks;
  }
  xAt(u, tick) {
    if (u.t1 <= u.t0) return u.x1;
    const k = Math.min(1.5, Math.max(0, (tick - u.t0) / (u.t1 - u.t0)));
    return u.x0 + (u.x1 - u.x0) * k;
  }
  rechargeLeft(id) {
    return Math.max(0, ((this.readyAt.get(id) ?? 0) - this.serverTick()) / SIM.tickRate);
  }
  get time() {
    return this.serverTick() / SIM.tickRate;
  }

  // ---- messages ----
  /** Applies one message. Anything malformed is skipped. Returns false when it was not usable. */
  apply(msg) {
    if (!msg || !num(msg.t, 0, 1e9)) return false;
    this.heard(msg.t);
    if (msg.k === "sync") return this.applySync(msg);
    if (msg.k !== "ev" || !Array.isArray(msg.e)) return false;
    for (const row of msg.e) if (Array.isArray(row)) this.applyRow(row, msg.t);
    return true;
  }
  applySync(msg) {
    if (!Array.isArray(msg.units) || !Array.isArray(msg.castles)) return false;
    this.units.clear();
    this.shots.clear();
    this.unknown = 0;
    if (num(msg.seq, 0, 1e9)) this.lastSeq = msg.seq; // after a reload, commands count on from here
    this.emit({ t: "reset" });
    for (const row of msg.units) if (Array.isArray(row)) this.addUnit(row, msg.t, true);
    msg.castles.forEach((hp, side) => { if (side < 2 && num(hp, 0, 1e7)) this.castles[side] = hp; });
    if (Array.isArray(msg.purse)) this.applyRow(msg.purse, msg.t);
    this.emit({ t: "castle", side: 0, hp: this.castles[0], quiet: true });
    this.emit({ t: "castle", side: 1, hp: this.castles[1], quiet: true });
    return true;
  }
  addUnit(r, tick, quiet = false) {
    const [, id, side, cardNo, lane, tile, x, hp, shield, flags, parent, age] = r;
    const card = CARD_LIST[cardNo];
    if (!card || !num(id, 0, 65535) || (side !== 0 && side !== 1) || !num(x, -4, MAP.laneTiles + 4)) return;
    if (!Number.isInteger(lane) || !num(lane, 0, this.rules.lanes - 1) || !num(hp, 0, 65535) || !num(shield, 0, 65535)) return;
    const unit = {
      id, side, card, kind: card.category, lane, tile: tile === 99 ? null : tile, wall: tile === -1,
      x0: x, x1: x, t0: tick, t1: tick, hp, maxHp: card.hp, shield, maxShield: 0,
      flags: 0, state: "idle", bornTick: tick - (num(age, 0, 1e6) ? age * SIM.tickRate : 0), parent,
    };
    for (const a of card.abilities) if (a.type === "shield") unit.maxShield = a.hp;
    this.setFlags(unit, num(flags, 0, 65535) ? flags : 0);
    this.units.set(id, unit);
    this.emit({ t: "spawn", unit, quiet });
  }
  setFlags(u, flags) {
    u.flags = flags;
    u.state = STATES[flags & 15] ?? "idle";
  }
  applyRow(r, tick) {
    const u = this.units.get(r[1]);
    switch (r[0]) {
      case "s": return this.addUnit(r, tick);
      case "d":
        if (!u) return;
        this.units.delete(u.id);
        return this.emit({ t: "die", unit: u, cause: String(r[2]) });
      case "p": {
        const [, id, side, ammo, fromLane, lane, x, aim, left, by] = r;
        if (!AMMO[ammo] || !num(x, -4, 36) || !num(left, 0, 60) || !num(lane, 0, this.rules.lanes - 1) || !num(fromLane, 0, this.rules.lanes - 1)) return;
        const shot = { id, side, ammo: AMMO[ammo], fromLane, lane, x, aim: num(aim, -4, 36) ? aim : null, left, by, tick, lit: false };
        this.shots.set(id, shot);
        return this.emit({ t: "shot", shot, unit: this.units.get(by) });
      }
      case "q": {
        const shot = this.shots.get(r[1]);
        if (!shot || !num(r[2], -4, 36)) return;
        this.shots.delete(r[1]);
        return this.emit({ t: "shotEnd", shot, x: r[2], hit: !!r[4], splash: !!r[5], tick });
      }
      case "l": {
        const shot = this.shots.get(r[1]);
        if (shot) (shot.lit = true), this.emit({ t: "lit", shot });
        return;
      }
      case "B":
        if (num(r[2], -4, 36) && num(r[3], 0, this.rules.lanes - 1) && num(r[4], 0, 10)) this.emit({ t: "blast", kind: String(r[1]), x: r[2], lane: r[3], radius: r[4] });
        return;
      case "c":
        if ((r[1] === 0 || r[1] === 1) && num(r[2], 0, 1e7)) {
          this.castles[r[1]] = r[2];
          this.emit({ t: "castle", side: r[1], hp: r[2] });
        }
        return;
      case "m": return void (u && this.emit({ t: "motion", unit: u, kind: String(r[2]) }));
      case "u":
        if (!u) return;
        if (r[2] === "shieldBreak") u.shield = 0;
        return this.emit({ t: String(r[2]), unit: u });
      case "h": return void (u && this.emit({ t: "harvest", unit: u, amount: Number(r[2]) || 0 }));
      case "w":
        if (!num(r[1], 0, 1e9) || !Array.isArray(r[2])) return;
        this.wheat = r[1];
        this.readyAt.clear();
        for (const p of r[2]) if (Array.isArray(p) && CARD_LIST[p[0]] && num(p[1], 0, 1e9)) this.readyAt.set(CARD_LIST[p[0]].id, p[1]);
        return this.emit({ t: "purse" });
      case "ok": return this.emit({ t: "accepted", seq: r[1], id: r[2] });
      case "no": return this.emit({ t: "refused", seq: r[1], reason: String(r[2]) });
      case "E":
        this.winner = r[1] === 0 || r[1] === 1 ? r[1] : "draw";
        this.stats = Array.isArray(r[2]) ? r[2] : null;
        this.duration = Number(r[3]) || 0;
        return this.emit({ t: "end", winner: this.winner });
    }
  }
  applySnapshot(buffer) {
    const s = decodeSnapshot(buffer);
    if (!s) return false;
    this.heard(s.tick);
    for (const r of s.rows) {
      const u = this.units.get(r.id);
      if (!u) {
        this.unknown++;
        continue;
      }
      if (s.tick <= u.t1 && u.t1 > u.t0) continue; // late packet
      u.x0 = u.x1;
      u.t0 = u.t1;
      u.x1 = r.x;
      u.t1 = s.tick;
      u.hp = r.hp;
      u.shield = r.shield;
      this.setFlags(u, r.flags);
    }
    return true;
  }
  get hidden() {
    return FLAG.hidden;
  }
}
export { CARDS };
