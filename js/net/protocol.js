// The format of everything that crosses the wire, and the checks on it.
// Both directions are treated as untrusted: wrong types, sizes and ranges are dropped.
import { MAP } from "../config/map.js";
import { NETWORK } from "../config/network.js";
import { CARDS } from "../data/cards.js";

export const AMMO = ["arrow", "bolt", "javelin", "stone", "greatbolt", "boulder"];
export const STATES = ["idle", "walk", "attack", "castle", "vault", "tunnel"];
export const FLAG = { slowed: 16, buffed: 32, enraged: 64, armed: 128, hidden: 256, ladder: 512 };
export const EMOTES = ["For the crown!", "Well fought.", "Ha! Madness!", "My poor walls...", "Is that all?", "Mercy!"];

const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const isText = (s, max) => typeof s === "string" && s.length <= max;

/** Parses a raw text message. Returns an object with a string `k`, or null. */
export function parse(raw, maxBytes = NETWORK.maxMessageBytes) {
  if (typeof raw !== "string" || raw.length > maxBytes) return null;
  try {
    const m = JSON.parse(raw);
    return m && typeof m === "object" && !Array.isArray(m) && isText(m.k, 16) ? m : null;
  } catch {
    return null;
  }
}

/** Checks a command. Returns a clean copy with only the known fields, or null. */
export function cleanCommand(c) {
  if (!c || typeof c !== "object" || c.v !== NETWORK.protocol || !isInt(c.seq, 1, 1e9)) return null;
  if (!isInt(c.lane, 0, MAP.lanes - 1) || !isInt(c.tile, -8, MAP.sideTiles - 1)) return null;
  if (c.type === "shovel") return { seq: c.seq, type: "shovel", lane: c.lane, tile: c.tile };
  if (c.type !== "place" || !isText(c.card, 40) || !Object.hasOwn(CARDS, c.card)) return null;
  return { seq: c.seq, type: "place", card: c.card, lane: c.lane, tile: c.tile };
}

export function cleanDeck(deck) {
  return Array.isArray(deck) && deck.length === 13 && deck.every((id) => isText(id, 40)) ? deck.slice() : null;
}

export function cleanName(name) {
  const text = typeof name === "string" ? name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim() : "";
  return text.slice(0, 18) || "A Mad King";
}

export const cleanCode = (text) =>
  String(text ?? "").toUpperCase().split("").filter((c) => NETWORK.codeAlphabet.includes(c)).join("").slice(0, NETWORK.codeLength);

/** Allows short bursts but limits the steady rate. Time comes from the caller. */
export class RateLimit {
  constructor(perSecond, burst) {
    Object.assign(this, { perSecond, burst, tokens: burst, last: 0 });
  }
  take(now) {
    this.tokens = Math.min(this.burst, this.tokens + Math.max(0, now - this.last) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

// ---- snapshots: 8 byte header, then 10 bytes per unit ----
const HEAD = 8;
const SIZE = 10;
const X_MIN = -4;
const X_SPAN = MAP.laneTiles + 8;

export function encodeSnapshot(tick, lane, rows) {
  const view = new DataView(new ArrayBuffer(HEAD + rows.length * SIZE));
  view.setUint8(0, 1);
  view.setUint8(1, lane);
  view.setUint16(2, rows.length);
  view.setUint32(4, tick);
  rows.forEach((r, i) => {
    const o = HEAD + i * SIZE;
    view.setUint16(o, r.id & 0xffff);
    view.setUint16(o + 2, Math.round(((r.x - X_MIN) / X_SPAN) * 65535));
    view.setUint16(o + 4, Math.min(65535, Math.ceil(r.hp)));
    view.setUint16(o + 6, Math.min(65535, Math.ceil(r.shield)));
    view.setUint16(o + 8, r.flags);
  });
  return view.buffer;
}

export function decodeSnapshot(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < HEAD || buffer.byteLength > 65536) return null;
  const view = new DataView(buffer);
  const count = view.getUint16(2);
  const lane = view.getUint8(1);
  if (view.getUint8(0) !== 1 || lane >= MAP.lanes || buffer.byteLength !== HEAD + count * SIZE) return null;
  const rows = [];
  for (let i = 0; i < count; i++) {
    const o = HEAD + i * SIZE;
    rows.push({
      id: view.getUint16(o),
      x: (view.getUint16(o + 2) / 65535) * X_SPAN + X_MIN,
      hp: view.getUint16(o + 4),
      shield: view.getUint16(o + 6),
      flags: view.getUint16(o + 8),
    });
  }
  return { tick: view.getUint32(4), lane, rows };
}

export const unitFlags = (match, u) => {
  let f = Math.max(0, STATES.indexOf(u.state));
  if (match.slowed(u)) f |= FLAG.slowed;
  if (match.buffed(u)) f |= FLAG.buffed;
  if (u.enraged) f |= FLAG.enraged;
  if (u.armed) f |= FLAG.armed;
  if (u.hidden) f |= FLAG.hidden;
  if (u.ladder) f |= FLAG.ladder;
  return f;
};
