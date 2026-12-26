// The authoritative match. Runs in the host's worker, in practice and in tests.
// Each player is told only what they may know: never the other's deck, wheat or recharges.
import { STANDARD } from "../config/matchRules.js";
import { NETWORK } from "../config/network.js";
import { SIM } from "../config/sim.js";
import { Match } from "../engine/match.js";
import { CARDS, CARD_INDEX } from "../data/cards.js";
import { Bot } from "../ai/bot.js";
import { AMMO, RateLimit, cleanCommand, encodeSnapshot, unitFlags } from "./protocol.js";

const r3 = (n) => Math.round(n * 1000) / 1000;

export class MatchServer {
  /**
   * send(side, message) and sendSnapshot(side, buffer) deliver to one player.
   * bot: { side, level, style } adds a computer player; a list adds several.
   */
  constructor({ seed, decks, send, sendSnapshot, rules = STANDARD, bot = null, snapshotHz = [20, NETWORK.snapshotHz] }) {
    this.match = new Match({ seed, decks, cards: CARDS, rules });
    this.send = send;
    this.sendSnapshot = sendSnapshot;
    this.bots = (Array.isArray(bot) ? bot : bot ? [bot] : []).map((b) => new Bot({ ...b, seed, rules }));
    this.queue = [];
    this.delay = [0, 0]; // extra ticks before a player's commands run
    this.lastSeq = [0, 0];
    this.limits = [0, 1].map(() => new RateLimit(NETWORK.commandsPerSecond, NETWORK.commandBurst));
    this.every = snapshotHz.map((hz) => Math.max(1, Math.round(SIM.tickRate / hz)));
    this.sent = new Map();
    this.paused = false;
    this.ended = false;
    this.wallTime = 0;
    this.answers = [[], []];
    this.seen = [null, null];
  }

  /** A command from a player, exactly as it arrived. Bad or repeated ones change nothing. */
  receive(side, raw) {
    const cmd = cleanCommand(raw);
    if (!cmd || cmd.seq <= this.lastSeq[side]) return;
    this.lastSeq[side] = cmd.seq;
    if (!this.limits[side].take(this.wallTime)) return void this.refuse(side, cmd.seq, "rate");
    if (this.paused) return void this.refuse(side, cmd.seq, "paused");
    if (this.queue.length < 256) this.queue.push({ side, cmd, at: this.match.tick + this.delay[side] });
  }
  refuse(side, seq, reason) {
    this.send(side, { k: "ev", t: this.match.tick, e: [["no", seq, reason]] });
  }
  setDelay(side, ticks) {
    this.delay[side] = Math.max(0, Math.min(5, Math.round(ticks) || 0));
  }
  pause(on) {
    this.paused = !!on;
  }

  step() {
    this.wallTime += 1 / SIM.tickRate;
    if (this.paused || this.ended) return;
    const m = this.match;
    const later = [];
    for (const q of this.queue) (q.at <= m.tick ? this.run(q.side, q.cmd) : later.push(q));
    this.queue = later;
    for (const b of this.bots) for (const c of b.think(m)) m.place(b.side, c.card, c.lane, c.tile);
    m.step();
    this.flush();
    for (const side of [0, 1]) if (m.tick % this.every[side] === 0) this.snapshot(side);
    if (m.over) this.ended = true;
  }

  run(side, cmd) {
    const m = this.match;
    const r = cmd.type === "place" ? m.place(side, cmd.card, cmd.lane, cmd.tile) : m.shovel(side, cmd.lane, cmd.tile);
    this.answers[side].push(r.ok ? ["ok", cmd.seq, r.unit.id & 0xffff] : ["no", cmd.seq, r.reason]);
  }

  // ---- telling the players ----
  spawnRow(u, parent = 0) {
    return ["s", u.id & 0xffff, u.side, CARD_INDEX.get(u.card.id), u.lane, u.tile ?? 99, r3(u.x), Math.ceil(u.hp),
      u.shield, unitFlags(this.match, u), parent & 0xffff, r3(this.match.time - u.born)];
  }
  encode(e) {
    switch (e.t) {
      case "spawn": return this.spawnRow(e.unit, e.parent);
      case "die": return ["d", e.id & 0xffff, e.cause];
      case "shot": {
        const s = e.shot;
        return ["p", s.id, s.side, AMMO.indexOf(s.ammo), e.fromLane, s.lane, r3(s.x), s.lob ? r3(s.aim) : null,
          r3(s.lob ? s.flight : s.left), e.by & 0xffff];
      }
      case "shotEnd": return ["q", e.id, r3(e.x), e.lane, e.hit ? 1 : 0, e.splash ? 1 : 0];
      case "blast": return ["B", e.kind, r3(e.x), e.lane, e.radius];
      case "castle": return ["c", e.side, Math.ceil(e.hp)];
      case "motion": return ["m", e.id & 0xffff, e.kind];
      case "lit": return ["l", e.id];
      case "armed": case "enraged": case "shieldBreak": case "ladder": case "summon": case "crush": case "strike":
        return ["u", e.id & 0xffff, e.t];
      default: return null;
    }
  }
  purse(side) {
    const p = this.match.players[side];
    const ready = [...p.readyAt].filter(([, at]) => at > this.match.tick).map(([id, at]) => [CARD_INDEX.get(id), at]);
    return ["w", Math.floor(p.wheat), ready];
  }
  flush() {
    const m = this.match;
    const all = [];
    const own = [[], []];
    for (const e of m.takeEvents()) {
      if (e.t === "harvest") own[e.side].push(["h", e.id & 0xffff, e.amount]);
      else if (e.t === "end") all.push(["E", e.winner, m.players.map((p) => p.stats), r3(m.time)]);
      else {
        const row = this.encode(e);
        if (row) all.push(row);
      }
    }
    for (const side of [0, 1]) {
      const e = [...all, ...this.answers[side], ...own[side]];
      this.answers[side] = [];
      const purse = this.purse(side);
      const key = JSON.stringify(purse);
      if (key !== this.seen[side]) {
        this.seen[side] = key;
        e.push(purse);
      }
      if (e.length) this.send(side, { k: "ev", t: m.tick, e });
    }
  }
  /** The whole visible state, for joining, reconnecting and repairs. */
  sync(side) {
    const m = this.match;
    const units = [...m.units.values()].map((u) => this.spawnRow(u));
    this.send(side, {
      k: "sync",
      t: m.tick,
      side,
      deck: [...m.players[side].deck],
      castles: m.players.map((p) => Math.ceil(p.castle)),
      units,
      purse: this.purse(side),
      seq: this.lastSeq[side],
    });
  }
  snapshot(side) {
    const m = this.match;
    const refresh = Math.floor(m.tick / this.every[side]) % 10;
    for (let lane = 0; lane < m.lanes; lane++) {
      const rows = [];
      for (const s of [0, 1]) {
        for (const u of m.troops[lane][s]) rows.push({ id: u.id, x: u.x, hp: u.hp, shield: u.shield, flags: unitFlags(m, u) });
        for (const u of m.defenders[lane][s]) {
          const flags = unitFlags(m, u);
          const key = u.hp * 1024 + flags;
          const id = u.id * 2 + side;
          if (this.sent.get(id) === key && u.id % 10 !== refresh) continue;
          this.sent.set(id, key);
          rows.push({ id: u.id, x: u.x, hp: u.hp, shield: u.shield, flags });
        }
      }
      for (let i = 0; i < rows.length; i += NETWORK.unitsPerPacket) {
        this.sendSnapshot(side, encodeSnapshot(m.tick, lane, rows.slice(i, i + NETWORK.unitsPerPacket)));
      }
    }
    if (this.sent.size > 4000) this.sent.clear();
  }
}
