// The power budget: what each card should cost according to its numbers.
//   node tools/balance/power.js            all cards
//   node tools/balance/power.js --card id  one card, with the sum written out
//
// points = base + body + attack + abilities.
// expected cost = points, times a premium for packing much power into one tile (a lane only has room
// for so many troops, so 200 points in one card are worth more than twice 100 points), times a
// factor for the recharge time (a card that is ready sooner is worth a little more).
// Three reference cards fix the scale: Archer, Shield Bearer and Militia. For these the formula
// must come out at (almost) their real cost, whatever their numbers are, because the three weights
// below are solved from them. Every ability gives its own worth in wheat through `value(p, card)`.
import { CARDS, CARD_LIST } from "../../js/data/cards.js";
import { ABILITIES } from "../../js/engine/abilities/index.js";
import { args } from "./simulate.js";

export const LIMIT = 10; // percent
const BASE = 18; // a body on the field, whatever it does
const LONG = 10; // reference range in tiles
const PACE = 0.4; // reference speed in tiles per second

// The numbers below, and the worth of every ability, are fitted to prices that the match simulator
// found fair: in thousands of bot matches every card won 45-55%. See BALANCE.md. So for the first
// 33 cards this check only guards against accidental changes; its real use is pricing new ones.
const DENSITY = 0.328;
const HASTE = 0.03;
const NEAR = 0.45; // share of a ranger's worth that does not depend on its range
const SPEED = 0.665; // share of a troop's body that depends on its speed
const KNEE = 2200; // beyond this many HP, extra HP counts less: one execution stops a giant anyway
const TAPER = 0.455;
const OVERKILL = 1280; // damage per hit beyond this is mostly wasted
const CLOSE = 0.37; // a melee defender against a ranger of the same damage
const ARMS = 0.646; // troops spend most of their time walking, so more damage pays off less
const SIEGE = 0.4; // wheat per point of castle damage per second
const SWING = 18; // of a Militia's cost, this is its weapon

/** Damage per second against troops, counting all shots and lanes. */
const dps = (c) => (c.attack ? (Math.min(c.attack.damage, OVERKILL) * (c.attack.count ?? 1) * (c.attack.lanes ? 1 + (c.attack.lanes.length - 1) * 0.55 : 1)) / c.attack.every : 0);
const reach = (c) => NEAR + ((1 - NEAR) * Math.min(12, c.attack?.range ?? 0)) / LONG;
const pace = (c) => 1 - SPEED + (SPEED * c.speed) / PACE;

const { archer, "shield-bearer": bearer, militia } = CARDS;
// Solved from the reference cards.
const WALL_HP = (bearer.cost - BASE) / bearer.hp; // wheat per HP of a defender that only blocks
const BODY_HP = 20 / archer.hp; // a ranger's own body is worth 20 wheat
const SHOT = (archer.cost - BASE - archer.hp * BODY_HP) / (dps(archer) * reach(archer));
const STEEL = SWING / dps(militia); // a Militia pays for its weapon...
const MARCH_HP = (militia.cost - BASE - SWING) / militia.hp; // ...and the rest is the HP it carries forward

export function expected(card) {
  const parts = { base: BASE };
  if (card.category === "economy") return { cost: abilities(card), parts: { abilities: abilities(card) } };
  if (card.category === "defence") {
    parts.body = card.hp * (card.tags.includes("blocker") ? WALL_HP : BODY_HP);
    if (card.tags.includes("instant") || card.tags.includes("ground") || card.tags.includes("trap")) parts.body = 0; // it is gone or out of reach
    if (card.attack) parts.attack = card.attack.shot === "melee" ? dps(card) * SHOT * CLOSE : dps(card) * SHOT * reach(card) * (card.attack.shot === "lob" ? 1.08 : 1);
  } else {
    const bulk = card.hp <= KNEE ? card.hp : KNEE * Math.pow(card.hp / KNEE, TAPER);
    parts.body = bulk * MARCH_HP * pace(card);
    // a troop whose ability is its attack never swings its weapon
    if (!card.abilities.some((a) => ABILITIES[a.type].instead)) parts.attack = Math.min(5, Math.pow(dps(card) / dps(militia), ARMS)) * dps(militia) * STEEL;
    if (card.attack.castle) parts.siege = (card.attack.castle / (card.attack.castleEvery ?? card.attack.every)) * SIEGE;
  }
  parts.abilities = abilities(card);
  if (card.tags.includes("tall")) parts.tall = 9; // cannot be vaulted or climbed
  const points = Object.values(parts).reduce((a, b) => a + b, 0);
  const ref = card.category === "offence" ? militia : card.tags.includes("ranger") ? archer : bearer;
  const premium = Math.max(0.8, points / ref.cost) ** DENSITY;
  const haste = (ref.recharge / card.recharge) ** HASTE;
  return { cost: points * premium * haste, parts: { ...parts, premium: points * (premium - 1), recharge: points * premium * (haste - 1) } };
}
const abilities = (card) => card.abilities.reduce((n, a) => n + ABILITIES[a.type].value(a, card), 0);

export function report(list = CARD_LIST) {
  return list.map((c) => {
    const e = expected(c);
    return { id: c.id, name: c.name, cost: c.cost, expected: e.cost, off: (c.cost / e.cost - 1) * 100, parts: e.parts };
  });
}

if (process.argv[1]?.endsWith("power.js")) {
  const only = args().card;
  const rows = report(only ? [CARDS[only]] : CARD_LIST);
  for (const r of rows) console.log(`${r.name.padEnd(22)} costs ${String(r.cost).padStart(3)}, expected ${r.expected.toFixed(0).padStart(3)}  ${(r.off > 0 ? "+" : "") + r.off.toFixed(0)}%${Math.abs(r.off) > LIMIT ? "  CHECK" : ""}${only ? `\n  ${Object.entries(r.parts).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(", ")}` : ""}`);
}
