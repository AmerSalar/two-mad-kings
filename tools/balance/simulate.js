// The match simulator.
//   node tools/balance/simulate.js                     1,200 matches, full report
//   --matches 300        fewer matches (split: half random decks, a third ready decks, rest mirrors)
//   --seed 7             other matches; the same seed always gives the same results
//   --part cards|decks|mirror   only one part
//   --part focus         every card in turn: the same deck with and without it (--matches per card)
//   --only a,b           with --part focus: only these cards
//   --cores 4            processor cores to use (default: 70% of them)
//   --patch file.json    try number changes without editing cards: { "archer": { "hp": 280 } }
//   --mode noCooldown    play with a game mode (ids in js/config/matchRules.js); the gate never uses this
//   --double-wheat       play with 2x Wheat on, with any mode; the gate never uses this
//   --json file.json     also save the results
import { readFileSync, writeFileSync } from "node:fs";
import { MODES } from "../../js/config/matchRules.js";
import { CARDS } from "../../js/data/cards.js";
import { CORES, runMatches } from "./pool.js";
import { cardJobs, cardRates, deckJobs, deckRates, lengths, mirrorJobs, score, styleRates, tally } from "./suites.js";

export function args(list = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < list.length; i++) if (list[i].startsWith("--")) out[list[i].slice(2)] = list[i + 1]?.startsWith("--") || list[i + 1] === undefined ? true : list[++i];
  return out;
}

export async function simulate({ matches = 1200, seed = 1, part = null, cores = CORES, patch = {}, mode = null, doubleWheat = false, onProgress } = {}) {
  const want = (p) => !part || part === p;
  const n = part ? { [part]: matches } : { cards: Math.round(matches * 0.5), decks: Math.round(matches * 0.3), mirror: matches - Math.round(matches * 0.5) - Math.round(matches * 0.3) };
  const jobs = {
    cards: want("cards") ? cardJobs(n.cards, seed * 10 + 2) : [],
    decks: want("decks") ? deckJobs(n.decks, seed * 10 + 1) : [],
    mirror: want("mirror") ? mirrorJobs(n.mirror, seed * 10 + 3) : [],
  };
  const all = [...jobs.cards, ...jobs.decks, ...jobs.mirror];
  const results = await runMatches(all, { cores, patch, mode, doubleWheat, onProgress });
  const cut = { cards: results.slice(0, jobs.cards.length), decks: results.slice(jobs.cards.length, jobs.cards.length + jobs.decks.length), mirror: results.slice(jobs.cards.length + jobs.decks.length) };
  const blue = tally();
  cut.mirror.forEach((r) => blue.add("Blue", score(r, 0)));
  return {
    seed, matches: all.length, parts: n,
    length: { all: lengths(results), ...(jobs.cards.length && { random: lengths(cut.cards) }), ...(jobs.decks.length && { ready: lengths(cut.decks) }) },
    blue: blue.rows()[0] ?? null,
    decks: deckRates(jobs.decks, cut.decks),
    styles: styleRates([...jobs.cards, ...jobs.decks], [...cut.cards, ...cut.decks]),
    cards: cardRates(jobs.cards, cut.cards),
  };
}

/** Every card in turn: both sides play the same deck, except that only one of them has the card. */
export async function focus({ ids, matches = 300, seed = 1, cores = CORES, patch = {}, mode = null, doubleWheat = false }) {
  const jobs = ids.flatMap((id) => cardJobs(matches, seed * 10 + 4, { focus: id }));
  const results = await runMatches(jobs, { cores, patch, mode, doubleWheat });
  const t = tally();
  results.forEach((r, k) => t.add(ids[Math.floor(k / matches)], score(r, k % matches % 2 ? 0 : 1)));
  return t.rows().sort((x, y) => y.rate - x.rate);
}

const pct = (r) => `${r.rate.toFixed(1).padStart(5)}% ± ${r.margin.toFixed(1)}  (${r.n})`;
export function print(r) {
  const l = (name, x) => x && console.log(`${name.padEnd(14)} median ${x.median.toFixed(1)} min, 10-90%: ${x.p10.toFixed(1)}-${x.p90.toFixed(1)}, unfinished ${x.unfinished.toFixed(1)}%, draws ${x.draws.toFixed(1)}%`);
  console.log(`${r.matches} matches, seed ${r.seed}`);
  l("All", r.length.all);
  l("Random decks", r.length.random);
  l("Ready decks", r.length.ready);
  if (r.blue) console.log(`\nBlue, same deck on both sides: ${pct(r.blue)}`);
  for (const [name, rows] of [["Ready-made decks", r.decks], ["Styles", r.styles], ["Cards", r.cards]]) {
    if (!rows.length) continue;
    console.log(`\n${name}`);
    for (const x of rows) console.log(`  ${(CARDS[x.key]?.name ?? x.key).padEnd(22)} ${pct(x)}${Math.abs(x.rate - 50) - 5 > 0 ? "  outside 45-55" : ""}`);
  }
}

if (process.argv[1]?.endsWith("simulate.js")) {
  const a = args();
  if (a.mode && !Object.hasOwn(MODES, a.mode)) throw new Error(`No such game mode. Choose from: ${Object.keys(MODES).join(", ")}`);
  const t = Date.now();
  let shown = 0;
  if (a.part === "focus") {
    const ids = a.only ? a.only.split(",") : Object.values(CARDS).filter((c) => c.category !== "economy").map((c) => c.id);
    const patch = a.patch ? JSON.parse(readFileSync(a.patch, "utf8")) : {};
    const rows = await focus({ ids, matches: Number(a.matches) || 300, seed: Number(a.seed) || 1, cores: Number(a.cores) || CORES, patch, mode: a.mode || null, doubleWheat: !!a["double-wheat"] });
    console.log(`The same deck with and without the card, seed ${Number(a.seed) || 1}`);
    for (const x of rows) console.log(`  ${CARDS[x.key].name.padEnd(22)} ${pct(x)}${Math.abs(x.rate - 50) > 5 ? "  outside 45-55" : ""}`);
    if (a.json) writeFileSync(a.json, JSON.stringify(rows, null, 1));
    process.exit(0);
  }
  const r = await simulate({
    matches: Number(a.matches) || 1200, seed: Number(a.seed) || 1, part: a.part || null, cores: Number(a.cores) || CORES, mode: a.mode || null, doubleWheat: !!a["double-wheat"],
    patch: a.patch ? JSON.parse(readFileSync(a.patch, "utf8")) : {},
    onProgress: (d, n) => { if (process.stderr.isTTY && Date.now() - shown > 500) { shown = Date.now(); process.stderr.write(`\r${d}/${n}`); } },
  });
  if (process.stderr.isTTY) process.stderr.write("\r");
  print(r);
  console.log(`\nTook ${((Date.now() - t) / 1000).toFixed(0)} s.`);
  if (a.json) writeFileSync(a.json, JSON.stringify(r, null, 1));
}
