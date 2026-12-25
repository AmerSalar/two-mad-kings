import { Match } from "../js/engine/match.js";
import { CARDS, CARD_LIST } from "../js/data/cards.js";
import { READY_DECKS } from "../js/data/decks.js";
import { tileX } from "../js/engine/rules.js";

export const KINGS = READY_DECKS[0].cards;

/** A match where both players have plenty of wheat. */
export function rich(decks = [KINGS, KINGS], seed = 1) {
  const m = new Match({ seed, decks, cards: CARDS });
  m.players.forEach((p) => (p.wheat = 1e6));
  return m;
}
/** Puts a unit on the map directly, whatever the deck. */
export function put(m, side, id, lane, tile, x = null) {
  const card = CARDS[id];
  const troop = card.category === "offence";
  return m.spawn(card, side, lane, troop ? null : tile, x ?? tileX(side, tile));
}
export function run(m, seconds, each) {
  const log = [];
  const n = Math.round(seconds * 20);
  for (let i = 0; i < n && !m.over; i++) {
    m.step();
    log.push(...m.takeEvents());
    if (each?.(m)) break;
  }
  return log;
}
/** Any valid deck that contains the card. */
export function deckWith(id) {
  const want = CARDS[id];
  const pick = (cat, n) => {
    const ids = CARD_LIST.filter((c) => c.category === cat).map((c) => c.id);
    const rest = ids.filter((x) => x !== id);
    return want.category === cat ? [id, ...rest.slice(0, n - 1)] : rest.slice(0, n);
  };
  return [...pick("economy", 1), ...pick("defence", 6), ...pick("offence", 6)];
}
export { CARDS, CARD_LIST, READY_DECKS };
