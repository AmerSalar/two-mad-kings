// One test or more for every [LOCKED] rule that lives in the engine.
import { shownTiles } from "../js/engine/rules.js";
import { Layout, VISIBLE_TILES } from "../js/render/layout.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { MAP } from "../js/config/map.js";
import { CASTLE } from "../js/config/castle.js";
import { TITLE } from "../js/config/title.js";
import { Match } from "../js/engine/match.js";
import { deckProblems, zoneError, zoneOf } from "../js/engine/rules.js";
import { CARDS, CARD_LIST, KINGS, READY_DECKS, put, rich, run } from "./helpers.js";

const root = new URL("../", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
const walk = (dir) =>
  fs.readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}${e.name}/`) : [`${dir}${e.name}`]);

test("LOCKED name: the game is called Two Mad Kings, stored in one place", () => {
  assert.equal(TITLE, "Two Mad Kings");
  const copies = walk("js/").filter((f) => f !== "js/config/title.js" && /["'`]Two Mad Kings["'`]/.test(read(f)));
  assert.deepEqual(copies, [], "code must import TITLE instead of repeating it");
});

test("LOCKED map: 8 lanes, 32 tiles, 12 defence and 4 offence tiles, one wall tile, farm behind", () => {
  assert.equal(MAP.lanes, 8);
  assert.equal(MAP.laneTiles, 32);
  assert.equal(MAP.defenceTiles, 12);
  assert.equal(MAP.offenceTiles, 4);
  assert.equal(MAP.defenceTiles + MAP.offenceTiles, MAP.sideTiles);
  const zones = {};
  for (let t = -10; t < 40; t++) zones[zoneOf(t)] = (zones[zoneOf(t)] ?? 0) + 1;
  assert.deepEqual([zones.farm, zones.wall, zones.defence, zones.offence], [2, 1, 12, 4]);
});

test("LOCKED economy: start with exactly one Farmer's cost, and nothing else is that cheap", () => {
  const m = new Match({ decks: [KINGS, KINGS], cards: CARDS });
  for (const p of m.players) assert.equal(p.wheat, CARDS.farmer.cost);
  for (const c of CARD_LIST) if (c.category !== "economy") assert.ok(c.cost > CARDS.farmer.cost, c.id);
  assert.equal(m.place(0, "farmer", 0, -2).ok, true);
  assert.equal(m.players[0].wheat, 0);
});

test("LOCKED economy: farmers go on farm tiles only, one per tile, never move, and pay by themselves", () => {
  const m = rich();
  assert.equal(m.place(0, "farmer", 0, 3).reason, "farm");
  assert.equal(m.place(0, "farmer", 0, -1).reason, "farm");
  const { unit } = m.place(0, "farmer", 0, -2);
  assert.equal(m.placeError(0, "farmer", 0, -2), "taken");
  const x = unit.x;
  const before = m.players[0].wheat;
  run(m, 18.1);
  assert.equal(m.players[0].wheat - before, 30);
  assert.equal(unit.x, x);
});

test("no farmers, no wheat: nothing falls from the sky", () => {
  const m = new Match({ decks: [KINGS, KINGS], cards: CARDS });
  run(m, 60);
  assert.equal(m.players[0].wheat, CARDS.farmer.cost);
});

test("LOCKED zones: offence on the 4 front tiles, defence on the 12, only rangers on the wall", () => {
  for (const c of CARD_LIST) {
    for (let t = -3; t < 16; t++) {
      const ok = zoneError(c, t) === null;
      const ranger = c.tags.includes("ranger");
      const want = c.category === "economy" ? t < -1 : c.category === "offence" ? t >= 12
        : (t >= 0 && t < 12) || (t === -1 && ranger);
      assert.equal(ok, want, `${c.id} on tile ${t}`);
    }
  }
});

test("LOCKED defence: defenders do not move and hold one tile each", () => {
  const m = rich();
  const { unit } = m.place(0, "archer", 2, 5);
  assert.equal(m.placeError(0, "shield-bearer", 2, 5), "taken");
  const x = unit.x;
  put(m, 1, "militia", 2, 13);
  run(m, 20);
  assert.equal(unit.x, x);
});

test("LOCKED rangers shoot forward along their lane only", () => {
  const m = rich();
  put(m, 0, "archer", 3, 6);
  put(m, 1, "ironclad", 3, 0, 3); // behind the archer
  put(m, 1, "ironclad", 4, 0, 10); // next lane
  assert.equal(run(m, 5).filter((e) => e.t === "shot").length, 0);
  put(m, 1, "ironclad", 3, 0, 12);
  assert.ok(run(m, 3).some((e) => e.t === "shot"));
});

test("rangers respect their range", () => {
  const m = rich();
  put(m, 0, "javelin-thrower", 0, 0);
  const foe = put(m, 1, "ironclad", 0, 0, 8);
  const log = run(m, 30, () => foe.hp < foe.maxHp);
  assert.ok(log.some((e) => e.t === "shot"));
  assert.ok(foe.x < 0.5 + 4.6 && foe.x > 0.5 + 3.5, `first hit at ${foe.x}`);
});

test("LOCKED blockers hold troops, who destroy what is in their way", () => {
  const m = rich();
  const wall = put(m, 0, "shield-bearer", 1, 8);
  const foe = put(m, 1, "militia", 1, 0, 12);
  run(m, 30);
  assert.ok(foe.x > wall.x && foe.x - wall.x < 1);
  assert.ok(wall.hp < wall.maxHp);
  run(m, 60);
  assert.equal(wall.alive, false);
  assert.ok(foe.x < 8);
});

test("LOCKED wall rangers cannot be killed or reached, and can be shovelled", () => {
  const m = rich();
  const { unit } = m.place(0, "archer", 0, -1);
  assert.equal(m.place(0, "shield-bearer", 0, -1).reason, "wall");
  put(m, 1, "maul-champion", 0, 0, 1);
  put(m, 1, "powder-saboteur", 0, 0, 1.5);
  run(m, 8);
  assert.equal(unit.hp, unit.maxHp);
  assert.ok(m.players[0].castle < CASTLE.hp);
  m.hit(unit, 9999, "blast");
  m.step();
  assert.equal(unit.alive, true);
  assert.equal(m.shovel(0, 0, -1).ok, true);
  assert.equal(m.unitAt(0, 0, -1), null);
});

test("LOCKED shovel: removes your own defenders only, with no refund", () => {
  const m = rich();
  m.place(0, "archer", 0, 4);
  m.place(0, "farmer", 0, -2);
  m.place(0, "militia", 0, 13);
  const wheat = m.players[0].wheat;
  assert.equal(m.shovel(1, 0, 4).reason, "empty");
  assert.equal(m.shovel(0, 0, -2).reason, "empty");
  assert.equal(m.shovel(0, 0, 13).reason, "empty");
  assert.equal(m.shovel(0, 0, 4).ok, true);
  assert.equal(m.players[0].wheat, wheat);
});

test("LOCKED offence: all attackers are melee and start walking at once", () => {
  for (const c of CARD_LIST.filter((x) => x.category === "offence")) {
    assert.equal(c.attack.shot, "melee", c.id);
    const m = rich();
    const u = put(m, 0, c.id, 0, 12);
    run(m, 0.5);
    assert.ok(u.x > 12.5, c.id);
  }
});

test("LOCKED opposing melee troops fight when they meet", () => {
  const m = rich();
  const a = put(m, 0, "militia", 5, 0, 14);
  const b = put(m, 1, "militia", 5, 0, 18);
  run(m, 8);
  assert.ok(a.hp < a.maxHp && b.hp < b.maxHp);
  assert.equal(a.hp, b.hp);
  run(m, 20);
  assert.equal(a.alive || b.alive, false, "equal troops trade evenly");
});

test("LOCKED a troop at the castle damages it without ending the match", () => {
  const m = rich();
  const foe = put(m, 1, "militia", 6, 0, 2);
  run(m, 20);
  assert.ok(m.players[0].castle < CASTLE.hp);
  assert.equal(m.over, false);
  assert.equal(foe.alive, true);
});

test("LOCKED a castle at 0 HP loses; both on one tick is a draw", () => {
  const m = rich();
  m.hitCastle(1, CASTLE.hp);
  m.step();
  assert.equal(m.winner, 0);
  assert.equal(m.place(0, "militia", 0, 12).reason, "over");
  const d = rich();
  d.hitCastle(0, CASTLE.hp + 9);
  d.hitCastle(1, CASTLE.hp + 9);
  d.step();
  assert.equal(d.winner, "draw");
});

test("LOCKED decks: 1 Farmer, 6 defence, 6 offence, no duplicates", () => {
  for (const d of READY_DECKS) assert.deepEqual(deckProblems(d.cards, CARDS), [], d.name);
  assert.equal(new Set(READY_DECKS.map((d) => d.id)).size, READY_DECKS.length);
  assert.equal(new Set(READY_DECKS.map((d) => d.cards.slice().sort().join())).size, READY_DECKS.length, "all different");
  assert.deepEqual(CARD_LIST.filter((c) => !READY_DECKS.some((d) => d.cards.includes(c.id))).map((c) => c.id), [], "every card is in a deck");
  const bad = [
    KINGS.slice(0, 12), [...KINGS, "runner"], KINGS.map((c) => (c === "militia" ? "ironclad" : c)),
    KINGS.map((c) => (c === "farmer" ? "runner" : c)), KINGS.map((c) => (c === "archer" ? "__proto__" : c)), null, "x", [],
  ];
  for (const d of bad) {
    assert.ok(deckProblems(d, CARDS).length > 0);
    assert.throws(() => new Match({ decks: [KINGS, d], cards: CARDS }));
  }
});

test("cards outside the deck, unaffordable cards and recharging cards are refused", () => {
  const m = new Match({ decks: [KINGS, KINGS], cards: CARDS });
  assert.equal(m.place(0, "runner", 0, 12).reason, "card");
  assert.equal(m.place(0, "militia", 0, 12).reason, "wheat");
  assert.equal(m.place(0, "militia", 9, 12).reason, "tile");
  assert.equal(m.place(0, "militia", 0, 1.5).reason, "tile");
  m.players[0].wheat = 1000;
  assert.equal(m.place(0, "militia", 0, 12).ok, true);
  assert.equal(m.place(0, "militia", 1, 12).reason, "recharge");
  run(m, CARDS.militia.recharge + 0.05);
  assert.equal(m.place(0, "militia", 1, 12).ok, true);
});

test("the engine is deterministic", () => {
  const play = () => {
    const m = rich([READY_DECKS[2].cards, READY_DECKS[3].cards], 99);
    for (let i = 0; i < 1500; i++) {
      const side = m.rng.int(2);
      const id = m.rng.pick([...m.players[side].deck]);
      m.place(side, id, m.rng.int(8), m.rng.int(19) - 3);
      m.step();
    }
    return JSON.stringify([m.players.map((p) => [p.castle, p.wheat, p.stats]), [...m.units.values()].map((u) => [u.id, u.x, u.hp])]);
  };
  assert.equal(play(), play());
});

test("Blue and Red are exact mirrors", () => {
  const m = rich([READY_DECKS[1].cards, READY_DECKS[1].cards], 5);
  for (let i = 0; i < 6000 && !m.over; i++) {
    const id = m.rng.pick([...m.players[0].deck]);
    const lane = m.rng.int(8);
    const tile = m.rng.int(19) - 3;
    assert.equal(m.place(0, id, lane, tile).ok, m.place(1, id, lane, tile).ok);
    m.step();
    assert.ok(Math.abs(m.players[0].castle - m.players[1].castle) < 1e-6, `tick ${i}`);
  }
});

test("the engine stays pure and has no card-specific code", () => {
  const ids = CARD_LIST.map((c) => c.id).filter((id) => id.includes("-") || ["archer", "militia", "sapper"].includes(id));
  for (const f of walk("js/engine/")) {
    const code = read(f);
    assert.ok(!/\b(document|window|Math\.random|Date\.now|performance|three)\b/.test(code.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")), f);
    for (const id of ids) assert.ok(!code.includes(`"${id}"`), `${f} mentions ${id}`);
  }
});

test("LOCKED grid: invisible, except the tiles where the card in hand may go", () => {
  assert.deepEqual(shownTiles(null), []);
  const n = (id) => shownTiles(CARDS[id]).length;
  assert.equal(n("militia"), 8 * 4);
  assert.equal(n("shield-bearer"), 8 * 12);
  assert.equal(n("archer"), 8 * 13); // plus the wall
  assert.equal(n("farmer"), 8 * 2);
  assert.ok(!shownTiles(CARDS.archer, (l, t) => l === 2 && t === 5).some(([l, t]) => l === 2 && t === 5));
});

test("LOCKED view: the map is wider than the screen, and each player's own castle is on the left", () => {
  assert.ok(VISIBLE_TILES < MAP.laneTiles);
  for (const side of [0, 1]) {
    const view = new Layout(side);
    assert.ok(view.tile(side, 0, 0).x < 0 && view.tile(1 - side, 0, 0).x > 0);
    assert.equal(view.facing(side), 1);
  }
  // Red's view is Blue's turned by 180 degrees, not mirrored: the lanes swap order too
  assert.equal(new Layout(0).z(0), new Layout(1).z(7));
});
