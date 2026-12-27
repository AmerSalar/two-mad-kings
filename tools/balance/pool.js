// Runs many matches at once on several CPU cores. Results do not depend on the core count.
import os from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { CARDS } from "../../js/data/cards.js";
import { playMatch } from "./play.js";

/** Applies number changes to a copy of the cards: { "archer": { hp: 280, "attack.damage": 18 } } */
export function patchCards(patch = {}) {
  const cards = structuredClone(CARDS);
  for (const [id, changes] of Object.entries(patch)) {
    if (id === "$castle") continue; // castle HP is passed to the match instead
    if (changes === null) { delete cards[id]; continue; }
    for (const [path, value] of Object.entries(changes)) {
      const keys = path.split(".");
      const last = keys.pop();
      keys.reduce((o, k) => o[k], cards[id])[last] = value;
    }
  }
  return cards;
}

if (!isMainThread && workerData?.pool === "tmk") {
  const cards = patchCards(workerData.patch);
  parentPort.on("message", ({ from, jobs }) => {
    parentPort.postMessage({ from, results: jobs.map((j) => playMatch({ ...j, cards, castleHp: workerData.patch.$castle, mode: workerData.mode, doubleWheat: workerData.doubleWheat })) });
  });
}

/** Leaves a third of the cores free so the computer stays usable. */
export const CORES = Math.max(1, Math.floor((os.availableParallelism?.() ?? os.cpus().length) * 0.7));

export function runMatches(jobs, { patch = {}, cores = CORES, mode = null, doubleWheat = false, onProgress } = {}) {
  const results = new Array(jobs.length);
  const chunk = Math.max(1, Math.min(8, Math.floor(jobs.length / cores / 4)));
  let next = 0;
  let done = 0;
  return new Promise((resolve, reject) => {
    if (!jobs.length) return resolve(results);
    const workers = Array.from({ length: Math.min(cores, jobs.length) }, () => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { pool: "tmk", patch, mode, doubleWheat } });
      const feed = () => {
        if (next >= jobs.length) return void w.terminate();
        w.postMessage({ from: next, jobs: jobs.slice(next, next + chunk) });
        next += chunk;
      };
      w.on("message", ({ from, results: r }) => {
        r.forEach((x, i) => (results[from + i] = x));
        done += r.length;
        onProgress?.(done, jobs.length);
        feed();
        if (done === jobs.length) resolve(results);
      });
      w.on("error", (e) => {
        workers.forEach((x) => x.terminate());
        reject(e);
      });
      feed();
      return w;
    });
  });
}
