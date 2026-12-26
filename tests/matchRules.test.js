// The rules a host may change: lanes, wheat columns and game modes.
import test from "node:test";
import assert from "node:assert/strict";
import { CASTLE } from "../js/config/castle.js";
import { MAP } from "../js/config/map.js";
import { FARM_CHOICES, LANE_CHOICES, MODES, STANDARD, cleanRules, tuning } from "../js/config/matchRules.js";
import { Match } from "../js/engine/match.js";
import { Bot } from "../js/ai/bot.js";
import { shownTiles } from "../js/engine/rules.js";
import { CARDS, KINGS, READY_DECKS, put, run } from "./helpers.js";

const ALL = Object.keys(MODES);
const game = (rules, wheat = 1e6) => {
  const m = new Match({ seed: 2, decks: [KINGS, KINGS], cards: CARDS, rules: cleanRules(rules) });
  if (wheat) m.players.forEach((p) => (p.wheat = wheat));
  return m;
};

test("standard rules are the LOCKED map, and change no number", () => {
  assert.deepEqual([STANDARD.lanes, STANDARD.farmCols, STANDARD.modes.length], [MAP.lanes, MAP.farmCols, 0]);
  assert.deepEqual(tuning(STANDARD), { wheat: 1, offence: 1, recharge: 1, castleHp: CASTLE.hp });
  assert.deepEqual([LANE_CHOICES, FARM_CHOICES], [[4, 6, 8], [1, 2, 3]]);
});

test("rules from outside are checked", () => {
  const standard = { ...STANDARD, modes: [] };
  for (const bad of [null, undefined, 5, "x", [], {}, { lanes: 5, farmCols: 0, modes: "noCooldown" }, { lanes: "4", modes: [{}, "__proto__", "constructor"] }, { lanes: 1e9, farmCols: NaN }]) assert.deepEqual(cleanRules(bad), standard);
  assert.deepEqual(cleanRules({ lanes: 4, farmCols: 3, modes: ["noCooldown", "doubleWheat", "noCooldown"], x: 1 }), { lanes: 4, farmCols: 3, modes: ["doubleWheat", "noCooldown"] });
});

test("every size: cards go on its lanes and farm tiles, and nowhere else", () => {
  for (const lanes of LANE_CHOICES) for (const farmCols of FARM_CHOICES) {
    const m = game({ lanes, farmCols, modes: ["noCooldown"] });
    assert.equal(shownTiles(CARDS.farmer, undefined, m).length, lanes * farmCols);
    assert.equal(shownTiles(CARDS.archer, undefined, m).length, lanes * 13);
    for (const side of [0, 1]) for (let lane = -1; lane < 10; lane++) for (let tile = -6; tile < 18; tile++) {
      const farm = tile < -1 && tile >= -1 - farmCols;
      assert.equal(m.place(side, "farmer", lane, tile).ok, lane >= 0 && lane < lanes && farm, `${lanes}x${farmCols} ${lane},${tile}`);
    }
    assert.equal(m.farmers[0].length, lanes * farmCols);
    put(m, 0, "fire-pot-grenadier", lanes - 1, 5); // a blast over the edge of the map
    run(m, 5);
  }
});

test("2x Wheat doubles the harvest, not the start", () => {
  const m = game({ modes: ["doubleWheat"] }, 0);
  assert.equal(m.players[0].wheat, CARDS.farmer.cost);
  m.place(0, "farmer", 0, -2);
  const log = run(m, 6.1);
  assert.equal(m.players[0].wheat, 20);
  assert.equal(log.find((e) => e.t === "harvest").amount, 20);
});

test("1 HP castles fall at the first hit", () => {
  const m = game({ modes: ["frailCastles"] });
  assert.equal(m.players[0].castle, 1);
  put(m, 0, "militia", 0, 15, 31);
  run(m, 10);
  assert.equal(m.winner, 0);
});

test("faster offence: attackers walk and strike 1.5 times as fast, defenders do not", () => {
  const walk = (modes) => {
    const m = game({ modes });
    const u = put(m, 0, "militia", 0, 12);
    const x = u.x;
    run(m, 4);
    return u.x - x;
  };
  assert.ok(Math.abs(walk(["fastOffence"]) / walk([]) - 1.5) < 0.01);
  const hits = (id, modes) => {
    const m = game({ modes });
    const wall = put(m, 0, "shield-bearer", 0, 5);
    wall.hp = 1e6;
    put(m, 1, id, 0, 0, 6);
    run(m, 60);
    return 1e6 - wall.hp;
  };
  assert.ok(Math.abs(hits("militia", ["fastOffence"]) / hits("militia", []) - 1.5) < 0.1);
});

test("faster offence does not make defenders shoot faster", () => {
  const shots = (modes) => {
    const m = game({ modes });
    put(m, 0, "archer", 0, 2);
    const foe = put(m, 1, "ironclad", 0, 0, 8);
    foe.hp = 1e6;
    foe.speed = 1e-9;
    return run(m, 60).filter((e) => e.t === "shot").length;
  };
  assert.equal(shots(["fastOffence"]), shots([]));
});

test("no cooldown: a card can be used again at once", () => {
  const m = game({ modes: ["noCooldown"] });
  for (let t = 0; t < 5; t++) assert.equal(m.place(0, "archer", 0, t).ok, true);
  assert.equal(game({}).place(0, "archer", 0, 0).ok, true);
  const n = game({});
  n.place(0, "archer", 0, 0);
  assert.equal(n.placeError(0, "archer", 0, 1), "recharge");
});

test("Blue and Red stay exact mirrors with every size and all modes on", () => {
  for (const lanes of LANE_CHOICES) for (const farmCols of FARM_CHOICES) {
    const deck = READY_DECKS[1].cards;
    // castles with plenty of HP, so the match goes on
    const m = new Match({ seed: 5, decks: [deck, deck], cards: CARDS, castleHp: 1e6, rules: cleanRules({ lanes, farmCols, modes: ALL }) });
    m.players.forEach((p) => (p.wheat = 1e5));
    for (let i = 0; i < 1200; i++) {
      const id = m.rng.pick([...m.players[0].deck]);
      const lane = m.rng.int(lanes);
      const tile = m.rng.int(17 + farmCols) - 1 - farmCols;
      assert.equal(m.place(0, id, lane, tile).ok, m.place(1, id, lane, tile).ok);
      m.step();
      assert.ok(Math.abs(m.players[0].castle - m.players[1].castle) < 1e-6, `tick ${i}`);
    }
  }
});

test("bots play every size: they farm, defend and attack", () => {
  for (const level of ["easy", "hard"]) for (const lanes of LANE_CHOICES) for (const farmCols of FARM_CHOICES) {
    const rules = cleanRules({ lanes, farmCols });
    const m = new Match({ seed: 9, decks: [KINGS, KINGS], cards: CARDS, rules });
    const bots = [0, 1].map((side) => new Bot({ side, level, seed: 9, rules }));
    const placed = { economy: 0, defence: 0, offence: 0 };
    for (let i = 0; i < 20 * 60 * 6 && !m.over; i++) {
      for (const b of bots) for (const c of b.think(m)) if (m.place(b.side, c.card, c.lane, c.tile).ok) placed[CARDS[c.card].category]++;
      m.step();
    }
    assert.ok(placed.economy >= 2 && placed.defence > 3 && placed.offence > 3, `${level} ${lanes}x${farmCols}: ${JSON.stringify(placed)}`);
  }
});
