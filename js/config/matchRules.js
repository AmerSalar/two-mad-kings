// What the host may change before a match. Everything else about the map stays as in map.js.
// A new game mode is one entry in MODES: its numbers are multiplied into the match (see tuning).
import { MAP } from "./map.js";
import { CASTLE } from "./castle.js";

export const LANE_CHOICES = Object.freeze([4, 6, 8]);
export const FARM_CHOICES = Object.freeze([1, 2, 3]);
export const MAX_FARM_COLS = Math.max(...FARM_CHOICES);

/** Any number of these can be on at the same time. */
export const MODES = Object.freeze({
  doubleWheat: { name: "2x Wheat", text: "Farmers harvest twice as much", wheat: 2 },
  frailCastles: { name: "1 HP castles", text: "The first hit on a castle wins", castleHp: 1 },
  fastOffence: { name: "Faster offence", text: "Attackers walk and strike 1.5 times as fast", offence: 1.5 },
  noCooldown: { name: "No cooldown", text: "Cards need no time to recharge", recharge: 0 },
});

/** The normal game, which the cards are balanced for. */
export const STANDARD = Object.freeze({ lanes: MAP.lanes, farmCols: MAP.farmCols, modes: Object.freeze([]) });

/** Checks rules from storage or from the other player. Whatever is not allowed becomes standard. */
export function cleanRules(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const modes = Array.isArray(r.modes) ? r.modes.slice(0, 32) : [];
  return {
    lanes: LANE_CHOICES.includes(r.lanes) ? r.lanes : STANDARD.lanes,
    farmCols: FARM_CHOICES.includes(r.farmCols) ? r.farmCols : STANDARD.farmCols,
    modes: Object.keys(MODES).filter((id) => modes.includes(id)),
  };
}

/** The numbers that the chosen modes change. */
export function tuning(rules) {
  const t = { wheat: 1, offence: 1, recharge: 1, castleHp: CASTLE.hp };
  for (const id of rules.modes) {
    const m = MODES[id];
    for (const k of ["wheat", "offence", "recharge"]) t[k] *= m[k] ?? 1;
    t.castleHp = m.castleHp ?? t.castleHp;
  }
  return t;
}

/** One line of plain text, such as "6 lanes, 3 wheat columns, 2x Wheat". */
export const describeRules = (rules) =>
  [`${rules.lanes} lanes`, `${rules.farmCols} wheat ${rules.farmCols === 1 ? "column" : "columns"}`, ...rules.modes.map((id) => MODES[id].name)].join(", ");
