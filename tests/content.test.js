// Sounds, the balance guard rails, and the page itself.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import { SOUNDS } from "../js/audio/audio.js";
import { CARD_LIST } from "../js/data/cards.js";
import { counters, emptyCastle, twoArchers } from "../tools/balance/lanes.js";
import { LIMIT, report } from "../tools/balance/power.js";

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? walk(`${dir}/${f}`) : [`${dir}/${f}`]));

test("every sound is clean: no broken samples, not silent, not far too loud", () => {
  for (const [name, build] of Object.entries(SOUNDS)) {
    const s = build();
    let peak = 0;
    for (const v of s) {
      assert.ok(Number.isFinite(v), name);
      peak = Math.max(peak, Math.abs(v));
    }
    assert.ok(peak > 0.08 && peak < 4, `${name} peaks at ${peak.toFixed(2)}`);
  }
});
test("every sound that a card names exists", () => {
  for (const c of CARD_LIST) for (const key of ["place", "attack"]) if (c.sound[key]) assert.ok(SOUNDS[c.sound[key]], `${c.id}: ${c.sound[key]}`);
});
test("every card costs what the power budget expects, within 10%", () => {
  for (const r of report()) assert.ok(Math.abs(r.off) <= LIMIT, `${r.id} costs ${r.cost}, expected ${r.expected.toFixed(0)}`);
});
test("every card has at least two useful counters", () => {
  for (const [id, list] of Object.entries(counters())) if (id !== "farmer") assert.ok(list.length >= 2, `${id}: ${list.join()}`);
});
test("two unattended Archers fall in the end; one Militia needs minutes for a castle", () => {
  assert.ok(twoArchers().castleDamage > 0);
  assert.ok(emptyCastle("militia").seconds > 240);
});
test("static page: relative paths, pinned libraries, no asset files", () => {
  const html = readFileSync("index.html", "utf8");
  for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (path.startsWith("data:")) continue;
    assert.ok(!path.startsWith("/") && !/^https?:/.test(path), path);
    assert.ok(existsSync(path), path);
  }
  const code = [html, ...walk("js").map((f) => readFileSync(f, "utf8"))].join("\n");
  for (const url of code.match(/https:\/\/[^"'`\s]+/g) ?? []) assert.match(url, /^https:\/\/cdn\.jsdelivr\.net\/npm\/(three@\d+\.\d+\.\d+|peerjs@\d+\.\d+\.\d+)\//);
  for (const f of [...walk("js"), ...walk("css")]) assert.match(f, /\.(js|css)$/, `${f}: the game has no asset files`);
});
test("every imported file exists", () => {
  for (const f of walk("js")) {
    for (const [, path] of readFileSync(f, "utf8").matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)) assert.ok(existsSync(new URL(path, `file://${process.cwd()}/${f}`)), `${f} imports ${path}`);
  }
});
