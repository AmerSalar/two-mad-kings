// The balance gate.
//   node tools/balance/check.js --card <id>   before adding a card: full check of that card (about 10 minutes)
//   node tools/balance/check.js               short check of the whole game (about a minute); runs on GitHub too
//   node tools/balance/check.js --card <id> --quick   a first impression only, not the real gate
//   node tools/balance/check.js --save        measures a new baseline. Only the owner decides this: see AGENTS.md
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { CARDS, CARD_LIST, CARD_VERSION } from "../../js/data/cards.js";
import { counters, emptyCastle, twoArchers } from "./lanes.js";
import { CORES, runMatches } from "./pool.js";
import { LIMIT, report } from "./power.js";
import { args, simulate } from "./simulate.js";
import { cardJobs, cardRates, lengths, score } from "./suites.js";

export const GOALS = { card: [45, 55], deck: [45, 55], blue: [48, 52], median: [8, 15], unfinished: 5, shift: 3, counters: 2 };
const FILE = new URL("./baseline.json", import.meta.url);
const FULL = 8000; // enough matches to measure a 3-point shift of any card reliably
const SEED = 77;

const a = args();
const cores = Number(a.cores) || CORES;
const lines = [];
let failed = 0;
const say = (ok, text) => {
  if (!ok) failed++;
  lines.push(ok);
  console.log(`${ok ? "ok  " : "FAIL"}  ${text}`);
};
const out = (v, [lo, hi], margin = 0) => v + margin < lo || v - margin > hi;
const load = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : null);

function rules(ids) {
  for (const r of report().filter((x) => ids.includes(x.id))) say(Math.abs(r.off) <= LIMIT, `${r.name}: costs ${r.cost}, the power budget expects ${r.expected.toFixed(0)} (${r.off.toFixed(0)}%)`);
  const c = counters();
  for (const id of ids) if (c[id]) say(c[id].length >= GOALS.counters, `${CARDS[id].name}: ${c[id].length} useful counters`);
}

async function save() {
  console.log(`Playing ${FULL} matches for a new baseline...`);
  const jobs = cardJobs(FULL, SEED);
  const results = await runMatches(jobs, { cores });
  const rows = cardRates(jobs, results).sort((x, y) => x.key.localeCompare(y.key));
  writeFileSync(FILE, `${JSON.stringify({ cards: CARD_VERSION, matches: FULL, seed: SEED, lengths: lengths(results), rates: Object.fromEntries(rows.map((r) => [r.key, Number(r.rate.toFixed(2))])) }, null, 1)}\n`);
  console.log("Saved tools/balance/baseline.json");
}

async function oneCard(id) {
  if (!CARDS[id] || CARDS[id].category === "economy") throw new Error(`There is no defence or offence card called "${id}".`);
  const base = load();
  if (!base) throw new Error("There is no baseline yet. Run check.js --save first.");
  const quick = !!a.quick;
  rules([id]);
  const focus = cardJobs(quick ? 300 : 3000, SEED + 1, { focus: id });
  const played = await runMatches(focus, { cores });
  // the card is in side 1's deck in even matches and in side 0's deck in odd ones
  const p = played.reduce((n, r, k) => n + score(r, k % 2 ? 0 : 1), 0) / played.length;
  const margin = 196 * Math.sqrt((p * (1 - p)) / played.length);
  say(!out(p * 100, GOALS.card, quick ? margin : 0), `${CARDS[id].name}: decks with it win ${(p * 100).toFixed(1)}% ± ${margin.toFixed(1)} against the same decks without it (goal 45-55%)`);
  const jobs = cardJobs(quick ? 400 : base.matches, base.seed);
  const rates = cardRates(jobs, await runMatches(jobs, { cores }));
  for (const r of rates) {
    if (r.key === id || !(r.key in base.rates)) continue;
    const shift = r.rate - base.rates[r.key];
    const bad = Math.abs(shift) - (quick ? r.margin * 1.6 : 0) > GOALS.shift;
    if (bad) say(false, `${CARDS[r.key].name} moved ${shift.toFixed(1)} points (${base.rates[r.key].toFixed(1)}% to ${r.rate.toFixed(1)}%). The limit is ${GOALS.shift}`);
  }
  const worst = Math.max(...rates.filter((r) => r.key !== id && r.key in base.rates).map((r) => Math.abs(r.rate - base.rates[r.key])));
  console.log(`      Largest move of an existing card: ${worst.toFixed(1)} points${quick ? " (short run: mostly chance)" : ""}`);
}

async function short() {
  const base = load();
  const known = base?.rates ?? {};
  const fresh = CARD_LIST.filter((c) => c.category !== "economy" && !(c.id in known)).map((c) => c.id);
  if (fresh.length) console.log(`Not in the baseline yet: ${fresh.join(", ")}. Run check.js --card <id> for each of them.\n`);
  if (base && base.cards !== CARD_VERSION) console.log("Note: card numbers differ from the saved baseline.\n");
  rules(CARD_LIST.filter((c) => c.category !== "economy").map((c) => c.id));
  const guard = twoArchers();
  say(guard.castleDamage > 0, "Two unattended Archers do not hold a lane forever");
  const cheap = emptyCastle("militia");
  say(cheap.seconds > 240, `One Militia needs ${(cheap.seconds / 60).toFixed(1)} minutes to bring down an undefended castle`);
  // A short run cannot prove the goals, so it only fails when a result is outside them beyond doubt.
  const r = await simulate({ matches: 700, seed: SEED, cores });
  const doubt = 1.7; // the 95% margins below are widened, because about 40 values are checked at once
  if (r.blue) say(!out(r.blue.rate, GOALS.blue, r.blue.margin * doubt), `Blue wins ${r.blue.rate.toFixed(1)}% ± ${r.blue.margin.toFixed(1)} with equal decks`);
  for (const d of r.decks) say(!out(d.rate, GOALS.deck, d.margin * doubt), `${d.key} wins ${d.rate.toFixed(1)}% ± ${d.margin.toFixed(1)}`);
  const odd = r.cards.filter((x) => out(x.rate, GOALS.card, x.margin * doubt));
  say(!odd.length, odd.length ? `Cards outside 45-55% beyond doubt: ${odd.map((x) => `${CARDS[x.key].name} ${x.rate.toFixed(0)}%`).join(", ")}` : "No card is outside 45-55% beyond doubt");
  const m = r.length.all;
  say(m.median > 7 && m.median < 15, `Median match: ${m.median.toFixed(1)} minutes`);
  say(m.unfinished < 9, `Unfinished after 30 minutes: ${m.unfinished.toFixed(1)}% (a short run allows some luck, the goal is under 5%)`);
}

try {
  if (a.save) await save();
  else if (a.card) await oneCard(a.card);
  else await short();
} catch (e) {
  console.error(e.message);
  failed++;
}
if (!a.save) console.log(failed ? `\n${failed} check(s) failed. AGENTS.md explains what to do.` : "\nEverything passed.");
process.exitCode = failed ? 1 : 0;
