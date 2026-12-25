// Builds the card table from the registry. Nothing here knows about single cards.
import * as registry from "./registry.js";

const GROUP = { economy: 0, defence: 1, offence: 2 };
const role = (c) => (c.tags.includes("ranger") ? 0 : c.tags.includes("blocker") ? 1 : 2);

export const CARD_LIST = Object.freeze(
  Object.values(registry).sort(
    (a, b) =>
      GROUP[a.category] - GROUP[b.category] ||
      (a.category === "defence" ? role(a) - role(b) : 0) ||
      a.cost - b.cost ||
      (a.id < b.id ? -1 : 1),
  ),
);
export const CARDS = Object.freeze(Object.fromEntries(CARD_LIST.map((c) => [c.id, c])));

/** Numbers used on the wire. Both players must have the same card version. */
export const CARD_INDEX = new Map(CARD_LIST.map((c, i) => [c.id, i]));

/** Changes whenever any card's rules change, so mismatched players get a clear message. */
export const CARD_VERSION = (() => {
  const rules = CARD_LIST.map(({ model, sound, text, name, ...rest }) => rest);
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(rules)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
})();
