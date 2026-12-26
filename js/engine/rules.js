// Placement and deck rules. Pure functions, used by the host, the interface and the bots.
import { MAP, WALL_TILE, MAX_TILE } from "../config/map.js";
import { DECK } from "../config/economy.js";
import { STANDARD } from "../config/matchRules.js";

export const REASONS = Object.freeze({
  over: "The match is over",
  paused: "The match is paused",
  card: "That card is not in your deck",
  tile: "You cannot place that there",
  farm: "Farmers go on farm tiles",
  defence: "Defenders go on your defence tiles",
  offence: "Attackers go on your front tiles",
  wall: "Rangers only",
  taken: "That tile is taken",
  wheat: "Not enough wheat",
  recharge: "Recharging",
  empty: "Nothing to remove there",
  rate: "Too many commands",
});

export function zoneOf(tile, farmCols = STANDARD.farmCols) {
  if (!Number.isInteger(tile) || tile < WALL_TILE - farmCols || tile > MAX_TILE) return null;
  if (tile < WALL_TILE) return "farm";
  if (tile === WALL_TILE) return "wall";
  return tile < MAP.defenceTiles ? "defence" : "offence";
}

export const isRanger = (card) => card.category === "defence" && card.tags.includes("ranger");
export const isBlocker = (card) => card.tags.includes("blocker");

/** Returns null when the card may go in that zone, or a REASONS key. Ignores occupancy. */
export function zoneError(card, tile, farmCols = STANDARD.farmCols) {
  const zone = zoneOf(tile, farmCols);
  if (!zone) return "tile";
  if (card.category === "economy") return zone === "farm" ? null : "farm";
  if (card.category === "offence") return zone === "offence" ? null : "offence";
  if (zone === "wall") return isRanger(card) ? null : "wall";
  return zone === "defence" ? null : "defence";
}

/** Global x (0..32, Blue's castle at 0) of the centre of an owner-relative tile. */
export const tileX = (side, tile) => (side === 0 ? tile + 0.5 : MAP.laneTiles - tile - 0.5);

/** Returns a list of plain-language problems; an empty list means the deck is valid. */
export function deckProblems(deck, cards) {
  if (!Array.isArray(deck)) return ["The deck is missing"];
  const problems = [];
  const count = { economy: 0, defence: 0, offence: 0 };
  const seen = new Set();
  for (const id of deck.slice(0, 64)) {
    const card = typeof id === "string" && Object.hasOwn(cards, id) ? cards[id] : null;
    if (!card) problems.push("The deck has an unknown card");
    else if (seen.has(id)) problems.push(`${card.name} is in the deck twice`);
    else count[card.category]++;
    seen.add(id);
  }
  for (const [category, need] of Object.entries(DECK)) {
    if (count[category] !== need) problems.push(`${count[category]}/${need} ${category} cards`);
  }
  if (deck.length !== DECK.economy + DECK.defence + DECK.offence) problems.push("A deck needs 13 cards");
  return problems;
}

/** Removes unknown and repeated cards, and always includes the Farmer. */
export function repairDeck(deck, cards) {
  const room = { ...DECK };
  const out = [];
  const farmer = Object.values(cards).find((c) => c.category === "economy");
  for (const id of [farmer.id, ...(Array.isArray(deck) ? deck : [])]) {
    const card = typeof id === "string" && Object.hasOwn(cards, id) ? cards[id] : null;
    if (!card || out.includes(id) || room[card.category] <= 0) continue;
    room[card.category]--;
    out.push(id);
  }
  return out;
}

/**
 * The tiles to show on the map. LOCKED: the grid is invisible unless a card is being placed, and
 * then only the tiles where that card may go are shown. `taken(lane, tile)` hides occupied ones.
 */
export function shownTiles(card, taken = () => false, { lanes, farmCols } = STANDARD) {
  const out = [];
  if (!card) return out;
  for (let lane = 0; lane < lanes; lane++) {
    for (let tile = WALL_TILE - farmCols; tile < MAP.sideTiles; tile++) if (!zoneError(card, tile, farmCols) && !taken(lane, tile)) out.push([lane, tile]);
  }
  return out;
}
