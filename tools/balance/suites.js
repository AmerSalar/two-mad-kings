// The match line-ups and the sums used by simulate.js and check.js.
import { CARDS, CARD_LIST } from "../../js/data/cards.js";
import { READY_DECKS } from "../../js/data/decks.js";
import { STYLES } from "../../js/ai/bot.js";
import { createRng } from "../../js/engine/rng.js";
import { DECK } from "../../js/config/economy.js";

const GATE = READY_DECKS.slice(0, 4); // the decks the gate has always measured, so its results can be compared
const STYLE_IDS = Object.keys(STYLES);

export function randomDeck(rng, list = CARD_LIST) {
  const pick = (category, n) => {
    const pool = list.filter((c) => c.category === category).map((c) => c.id);
    const out = [];
    while (out.length < n) out.push(pool.splice(rng.int(pool.length), 1)[0]);
    return out;
  };
  return [...pick("economy", DECK.economy), ...pick("defence", DECK.defence), ...pick("offence", DECK.offence)];
}

/** Each of the first four decks against every other, both ways round. */
export function deckJobs(count, seed = 1) {
  const rng = createRng(seed);
  const pairs = [];
  for (let i = 0; i < GATE.length; i++) for (let j = 0; j < GATE.length; j++) if (i !== j) pairs.push([i, j]);
  return Array.from({ length: count }, (_, k) => {
    const [i, j] = pairs[k % pairs.length];
    return {
      seed: seed * 100000 + k,
      ids: [i, j],
      decks: [GATE[i].cards, GATE[j].cards],
      styles: [rng.pick(STYLE_IDS), rng.pick(STYLE_IDS)],
    };
  });
}

/** Random decks. With `focus`, one side always has that card and the other never does. */
export function cardJobs(count, seed = 2, { list = CARD_LIST, focus = null } = {}) {
  const rng = createRng(seed);
  return Array.from({ length: count }, (_, k) => {
    let decks = [randomDeck(rng, list), randomDeck(rng, list)];
    if (focus) {
      // The same deck on both sides, except that one has the card and the other a random stand-in.
      const card = CARDS[focus];
      const others = list.filter((c) => c.id !== focus);
      const base = randomDeck(rng, others);
      const at = base.findIndex((id) => CARDS[id].category === card.category);
      const swapped = base.slice();
      swapped[at] = focus;
      decks = k % 2 ? [swapped, base] : [base, swapped];
    }
    const style = rng.pick(STYLE_IDS);
    return { seed: seed * 100000 + k, decks, styles: focus ? [style, style] : [style, rng.pick(STYLE_IDS)] };
  });
}

/** The same deck, style and seed on both sides: only the side differs. */
export function mirrorJobs(count, seed = 3) {
  const rng = createRng(seed);
  return Array.from({ length: count }, (_, k) => {
    const deck = k % 2 ? randomDeck(rng) : GATE[(k / 2) % GATE.length].cards;
    const style = rng.pick(STYLE_IDS);
    return { seed: seed * 100000 + k, decks: [deck, deck], styles: [style, style] };
  });
}

/** Points for a side: win 1, draw or unfinished 0.5. */
export const score = (r, side) => (r.winner === side ? 1 : r.winner === 0 || r.winner === 1 ? 0 : 0.5);

export function tally() {
  const map = new Map();
  return {
    add(key, points) {
      const t = map.get(key) ?? { n: 0, points: 0 };
      t.n++;
      t.points += points;
      map.set(key, t);
    },
    /** Win rate in percent with its 95% margin. */
    rows: () =>
      [...map].map(([key, t]) => {
        const p = t.points / t.n;
        return { key, n: t.n, rate: p * 100, margin: 196 * Math.sqrt(Math.max(0.0001, p * (1 - p)) / t.n) };
      }),
  };
}

export function lengths(results) {
  const m = results.map((r) => r.minutes).sort((a, b) => a - b);
  const at = (q) => m[Math.min(m.length - 1, Math.floor(q * m.length))];
  return {
    median: at(0.5),
    p10: at(0.1),
    p90: at(0.9),
    unfinished: (results.filter((r) => r.winner === null).length / results.length) * 100,
    draws: (results.filter((r) => r.winner === "draw").length / results.length) * 100,
  };
}

/** Win rate of every card over random-deck matches. */
export function cardRates(jobs, results) {
  const t = tally();
  jobs.forEach((j, k) => {
    for (const side of [0, 1]) for (const id of j.decks[side]) if (CARDS[id]?.category !== "economy") t.add(id, score(results[k], side));
  });
  return t.rows().sort((a, b) => b.rate - a.rate);
}
export function deckRates(jobs, results) {
  const t = tally();
  jobs.forEach((j, k) => { for (const side of [0, 1]) t.add(GATE[j.ids[side]].name, score(results[k], side)); });
  return t.rows();
}
export function styleRates(jobs, results) {
  const t = tally();
  jobs.forEach((j, k) => { if (j.styles[0] !== j.styles[1]) for (const side of [0, 1]) t.add(j.styles[side], score(results[k], side)); });
  return t.rows();
}
