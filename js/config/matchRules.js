// What the host may change before a match. Everything else about the map stays as in map.js.
// A new game mode is one entry in MODES: its numbers replace the standard ones (see tuning).
import { MAP } from "./map.js";
import { CASTLE } from "./castle.js";

export const LANE_CHOICES = Object.freeze([4, 6, 8]);
export const FARM_CHOICES = Object.freeze([1, 2, 3]);
export const MAX_FARM_COLS = Math.max(...FARM_CHOICES);

/** A switch of its own: it goes with every game mode, and with none. */
export const DOUBLE_WHEAT = Object.freeze({ name: "2x Wheat", text: "Farmers harvest twice as much", wheat: 2 });

/*
 * MODES: one of these at a time, or none. `bans` lists the cards that a mode does not allow: a card is out
 * when it fits every condition of one entry (category, tag, ability, or at least this recharge).
 * `extras` gives cards to both players on top of their decks: { card id: its recharge in this mode }.
 */
const POWDER_AND_POTS = [{ tag: "instant" }, { tag: "trap" }]; // they kill whole groups at once
const ONLY_TROOPS = [{ category: "defence" }, { ability: "detonate" }]; // a troop that blows up is the same thing
export const MODES = Object.freeze({
  frailCastles: { name: "1 HP castles", text: "The first hit on a castle wins", castleHp: 1 },
  fastOffence: { name: "Faster offence", text: "Attackers walk and strike 1.5 times as fast", offence: 1.5 },
  noCooldown: {
    name: "No cooldown", text: "Cards need no time to recharge. Fire pots, powder kegs and the strongest rangers are banned",
    recharge: 0, bans: [...POWDER_AND_POTS, { tag: "ranger", recharge: 24 }],
  },
  offenceOnly: {
    name: "Offence only", text: "No defenders, and no troops that blow up. Attackers may start on all 16 tiles in front of your castle, and must guard it too",
    offenceFrom: 0, bans: ONLY_TROOPS,
  },
  offenceRush: {
    name: "Offence only, no cooldown", text: "Attackers only, on all 16 tiles in front of your castle, and they need no time to recharge. For a lane you are losing, both players also get the Fire-Pot Grenadier, who does recharge",
    offenceFrom: 0, recharge: 0, bans: ONLY_TROOPS, extras: { "fire-pot-grenadier": 120 },
  },
});

/** The normal game, which the cards are balanced for. */
export const STANDARD = Object.freeze({ lanes: MAP.lanes, farmCols: MAP.farmCols, doubleWheat: false, mode: null, deck: "rain-of-arrows" });

/** Checks rules from storage or from the other player. Whatever is not allowed becomes standard.
 *  deck: only its form is checked here, and `deckOf` in data/decks.js finds the deck. */
export function cleanRules(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    lanes: LANE_CHOICES.includes(r.lanes) ? r.lanes : STANDARD.lanes,
    farmCols: FARM_CHOICES.includes(r.farmCols) ? r.farmCols : STANDARD.farmCols,
    doubleWheat: r.doubleWheat === true,
    mode: typeof r.mode === "string" && Object.hasOwn(MODES, r.mode) ? r.mode : null,
    deck: typeof r.deck === "string" && /^[a-z0-9-]{1,40}$/.test(r.deck) ? r.deck : STANDARD.deck,
  };
}

/** The numbers of a match: the standard ones, with those of 2x Wheat and of the chosen mode instead. */
export function tuning({ doubleWheat, mode }) {
  const standard = { wheat: doubleWheat ? DOUBLE_WHEAT.wheat : 1, offence: 1, recharge: 1, castleHp: CASTLE.hp, offenceFrom: MAP.defenceTiles, bans: [], extras: {} };
  const { name, text, ...changes } = MODES[mode] ?? {};
  return { ...standard, ...changes };
}

/** True when the mode does not allow this card. tune: what `tuning` returned. */
export const isBanned = (card, tune) =>
  !Object.hasOwn(tune.extras, card.id) && tune.bans.some((b) =>
    (!b.category || card.category === b.category) &&
    (!b.tag || card.tags.includes(b.tag)) &&
    (!b.ability || card.abilities.some((a) => a.type === b.ability)) &&
    card.recharge >= (b.recharge ?? 0));

/** Seconds this card needs to recharge in a match with these numbers. */
export const rechargeOf = (card, tune) => tune.extras[card.id] ?? card.recharge * tune.recharge;

/** The cards a player has in the match: the deck, and what the mode adds to it. */
export const withExtras = (deck, tune) => [...new Set([...deck, ...Object.keys(tune.extras)])];

/** One line of plain text, such as "6 lanes, 3 wheat columns. 2x Wheat: Farmers harvest twice as much. No game mode.". */
export const describeRules = ({ lanes, farmCols, doubleWheat, mode }) =>
  `${lanes} lanes, ${farmCols} wheat ${farmCols === 1 ? "column" : "columns"}. ${doubleWheat ? `${DOUBLE_WHEAT.name}: ${DOUBLE_WHEAT.text}. ` : ""}${mode ? `${MODES[mode].name}: ${MODES[mode].text}` : "No game mode"}.`;
