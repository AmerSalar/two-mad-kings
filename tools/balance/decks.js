// Every deck against itself, the way people play it: is Blue equal to Red, and does the match end?
//   node tools/balance/decks.js                      all decks, standard rules and every game mode
//   --mode noCooldown    one mode only ("standard" for none)      --matches 40    matches per deck
//   --double-wheat       with 2x Wheat on
import { MODES } from "../../js/config/matchRules.js";
import { READY_DECKS } from "../../js/data/decks.js";
import { STYLES } from "../../js/ai/bot.js";
import { CORES, runMatches } from "./pool.js";
import { args } from "./simulate.js";
import { lengths, score } from "./suites.js";

const a = args();
const n = Number(a.matches) || 40;
const styles = Object.keys(STYLES);
for (const mode of a.mode ? [a.mode] : ["standard", ...Object.keys(MODES)]) {
  const jobs = READY_DECKS.flatMap((d, i) => Array.from({ length: n }, (_, k) => ({ seed: 9000 + i * 1000 + k, decks: [d.cards, d.cards], styles: [styles[k % 4], styles[k % 4]] })));
  const results = await runMatches(jobs, { cores: Number(a.cores) || CORES, mode: mode === "standard" ? null : mode, doubleWheat: !!a["double-wheat"] });
  const blue = (results.reduce((sum, r) => sum + score(r, 0), 0) / results.length) * 100;
  const all = lengths(results);
  console.log(`\n${mode}: Blue wins ${blue.toFixed(1)}% (${results.length} matches), median ${all.median.toFixed(1)} min, unfinished ${all.unfinished.toFixed(1)}%`);
  READY_DECKS.forEach((d, i) => {
    const l = lengths(results.slice(i * n, (i + 1) * n));
    console.log(`  ${d.name.padEnd(20)} median ${l.median.toFixed(1).padStart(4)} min, unfinished ${l.unfinished.toFixed(0).padStart(3)}%`);
  });
}
