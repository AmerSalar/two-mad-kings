// The rules a host may change: lanes, wheat columns and game modes.
import test from "node:test";
import assert from "node:assert/strict";
import { CASTLE } from "../js/config/castle.js";
import { MAP } from "../js/config/map.js";
import { DOUBLE_WHEAT, FARM_CHOICES, LANE_CHOICES, MODES, STANDARD, cleanRules, describeRules, isBanned, rechargeOf, tuning, withExtras } from "../js/config/matchRules.js";
import { Match } from "../js/engine/match.js";
import { deckOf } from "../js/data/decks.js";
import { Bot } from "../js/ai/bot.js";
import { shownTiles, zoneError } from "../js/engine/rules.js";
import { CARDS, CARD_LIST, KINGS, deckWith, READY_DECKS, put, run } from "./helpers.js";

const ALL = [null, ...Object.keys(MODES)];
const game = (rules, wheat = 1e6) => {
  const m = new Match({ seed: 2, decks: [KINGS, KINGS], cards: CARDS, rules: cleanRules(rules) });
  if (wheat) m.players.forEach((p) => (p.wheat = wheat));
  return m;
};

test("standard rules are the LOCKED map, and change no number", () => {
  assert.deepEqual([STANDARD.lanes, STANDARD.farmCols, STANDARD.doubleWheat, STANDARD.mode], [MAP.lanes, MAP.farmCols, false, null]);
  assert.deepEqual(tuning(STANDARD), { wheat: 1, offence: 1, recharge: 1, castleHp: CASTLE.hp, offenceFrom: 12, bans: [], extras: {} });
  assert.ok(CARD_LIST.every((c) => !isBanned(c, tuning(STANDARD))));
  assert.deepEqual([LANE_CHOICES, FARM_CHOICES], [[4, 6, 8], [1, 2, 3]]);
});

test("rules from outside are checked", () => {
  for (const bad of [null, undefined, 5, "x", [], {}, { lanes: 5, farmCols: 0, mode: ["noCooldown"] }, { lanes: "4", mode: "constructor" }, { mode: "__proto__" }, { mode: {} }, { modes: ["noCooldown"] }, { doubleWheat: "true" }, { doubleWheat: 1 }, { lanes: 1e9, farmCols: NaN }]) assert.deepEqual(cleanRules(bad), { ...STANDARD });
  assert.deepEqual(cleanRules({ lanes: 4, farmCols: 3, doubleWheat: true, mode: "noCooldown", x: 1 }), { lanes: 4, farmCols: 3, doubleWheat: true, mode: "noCooldown", deck: STANDARD.deck });
  for (const deck of [5, {}, "", "A b", "x".repeat(41), "../x"]) assert.equal(cleanRules({ deck }).deck, STANDARD.deck);
  assert.equal(deckOf(cleanRules({ deck: "royal-guard" })).name, "Royal Guard");
  for (const deck of ["gone", "constructor"]) assert.equal(deckOf(cleanRules({ deck })).id, STANDARD.deck);
});

test("every size: cards go on its lanes and farm tiles, and nowhere else", () => {
  for (const lanes of LANE_CHOICES) for (const farmCols of FARM_CHOICES) {
    const m = game({ lanes, farmCols, mode: "noCooldown" });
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
  const m = game({ doubleWheat: true }, 0);
  assert.equal(m.players[0].wheat, CARDS.farmer.cost);
  m.place(0, "farmer", 0, -2);
  const log = run(m, 6.1);
  assert.equal(m.players[0].wheat, 20);
  assert.equal(log.find((e) => e.t === "harvest").amount, 20);
});

test("2x Wheat goes with every game mode, and changes only the harvest", () => {
  for (const mode of ALL) {
    assert.deepEqual(tuning({ mode, doubleWheat: true }), { ...tuning({ mode }), wheat: 2 }, String(mode));
    const text = describeRules(cleanRules({ mode, doubleWheat: true }));
    assert.ok(text.includes(DOUBLE_WHEAT.name) && text.includes(mode ? MODES[mode].name : "No game mode"), text);
    assert.ok(!describeRules(cleanRules({ mode })).includes(DOUBLE_WHEAT.name));
    const m = game({ mode, doubleWheat: true }, 0);
    m.place(0, "farmer", 0, -2);
    assert.equal(run(m, 6.1).find((e) => e.t === "harvest").amount, 20, String(mode));
  }
});

test("1 HP castles fall at the first hit", () => {
  const m = game({ mode: "frailCastles" });
  assert.equal(m.players[0].castle, 1);
  put(m, 0, "militia", 0, 15, 31);
  run(m, 10);
  assert.equal(m.winner, 0);
});

test("faster offence: attackers walk and strike 1.5 times as fast, defenders do not", () => {
  const walk = (mode) => {
    const m = game({ mode });
    const u = put(m, 0, "militia", 0, 12);
    const x = u.x;
    run(m, 4);
    return u.x - x;
  };
  assert.ok(Math.abs(walk("fastOffence") / walk(null) - 1.5) < 0.01);
  const hits = (id, mode) => {
    const m = game({ mode });
    const wall = put(m, 0, "shield-bearer", 0, 5);
    wall.hp = 1e6;
    put(m, 1, id, 0, 0, 6);
    run(m, 60);
    return 1e6 - wall.hp;
  };
  assert.ok(Math.abs(hits("militia", "fastOffence") / hits("militia", null) - 1.5) < 0.1);
});

test("faster offence does not make defenders shoot faster", () => {
  const shots = (mode) => {
    const m = game({ mode });
    put(m, 0, "archer", 0, 2);
    const foe = put(m, 1, "ironclad", 0, 0, 8);
    foe.hp = 1e6;
    foe.speed = 1e-9;
    return run(m, 60).filter((e) => e.t === "shot").length;
  };
  assert.equal(shots("fastOffence"), shots(null));
});

test("no cooldown: a card can be used again at once", () => {
  const m = game({ mode: "noCooldown" });
  for (let t = 0; t < 5; t++) assert.equal(m.place(0, "archer", 0, t).ok, true);
  assert.equal(game({}).place(0, "archer", 0, 0).ok, true);
  const n = game({});
  n.place(0, "archer", 0, 0);
  assert.equal(n.placeError(0, "archer", 0, 1), "recharge");
});

test("Blue and Red stay exact mirrors with every size and every mode", () => {
  for (const mode of ALL) for (const lanes of LANE_CHOICES) for (const farmCols of FARM_CHOICES) {
    const deck = READY_DECKS[1].cards;
    // castles with plenty of HP, so the match goes on
    const m = new Match({ seed: 5, decks: [deck, deck], cards: CARDS, castleHp: 1e6, rules: cleanRules({ lanes, farmCols, mode }) });
    m.players.forEach((p) => (p.wheat = 1e5));
    for (let i = 0; i < 600; i++) {
      const id = m.rng.pick([...m.players[0].deck]);
      const lane = m.rng.int(lanes);
      const tile = m.rng.int(17 + farmCols) - 1 - farmCols;
      assert.equal(m.place(0, id, lane, tile).ok, m.place(1, id, lane, tile).ok);
      m.step();
      assert.ok(Math.abs(m.players[0].castle - m.players[1].castle) < 1e-6, `${mode} ${lanes}x${farmCols}, tick ${i}`);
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

test("one mode at a time: each changes only its own numbers", () => {
  const plain = tuning(STANDARD);
  for (const id of Object.keys(MODES)) {
    const t = tuning({ mode: id });
    for (const k of Object.keys(t)) assert.ok(k in plain, `${id}: tuning knows "${k}"`);
    for (const k of Object.keys(plain)) if (!(k in MODES[id])) assert.deepEqual(t[k], plain[k], `${id} ${k}`);
    assert.ok(describeRules(cleanRules({ mode: id })).includes(MODES[id].name));
  }
});

test("no cooldown bans the fire pots, the kegs and the strongest rangers, whatever the deck", () => {
  const t = tuning({ mode: "noCooldown" });
  const out = CARD_LIST.filter((c) => isBanned(c, t)).map((c) => c.id).sort();
  for (const id of ["fire-pot-grenadier", "powder-trapper", "catapult-crew", "repeating-crossbowman", "ballista-crew", "volley-captain"]) assert.ok(out.includes(id), id);
  for (const id of ["farmer", "archer", "shield-bearer", "tower-guard"]) assert.ok(!out.includes(id), id);
  assert.ok(CARD_LIST.every((c) => c.category !== "offence" || !out.includes(c.id)));
  const decks = [deckWith("fire-pot-grenadier"), KINGS];
  const m = new Match({ seed: 1, decks, cards: CARDS, rules: cleanRules({ mode: "noCooldown" }) });
  m.players[0].wheat = 1e6;
  assert.equal(m.place(0, "fire-pot-grenadier", 0, 5).reason, "banned");
  assert.equal(m.players[0].wheat, 1e6);
  for (const d of READY_DECKS) assert.ok(d.cards.filter((id) => CARDS[id].category === "defence" && !out.includes(id)).length >= 3, d.id);
  for (const d of READY_DECKS) assert.ok(d.cards.some((id) => CARDS[id].tags.includes("ranger") && !out.includes(id)), `${d.id} keeps a ranger`);
});

test("offence only: no defenders, and troops on all 16 tiles", () => {
  for (const mode of ["offenceOnly", "offenceRush"]) {
    const m = game({ mode });
    assert.equal(m.placeError(0, "archer", 0, 3), "banned");
    assert.equal(m.placeError(0, "archer", 0, -1), "banned");
    assert.equal(shownTiles(CARDS.militia, undefined, m).length, 8 * 16);
    assert.equal(m.placeError(0, "militia", 0, -1), "offence");
    assert.equal(m.placeError(0, "farmer", 0, -2), null);
    for (const side of [0, 1]) for (let tile = 0; tile < 16; tile++) {
      m.players[side].readyAt.clear();
      assert.equal(m.place(side, "militia", 7, tile).ok, true, `${mode} ${tile}`);
    }
    m.place(0, "ironclad", 0, 0);
    assert.equal(m.placeError(0, "ironclad", 0, 0), mode === "offenceRush" ? null : "recharge");
    const saboteur = new Match({ seed: 1, decks: [deckWith("powder-saboteur"), KINGS], cards: CARDS, rules: cleanRules({ mode }) });
    assert.equal(saboteur.placeError(0, "powder-saboteur", 0, 0), "banned");
  }
  assert.equal(zoneError(CARDS.militia, 3), "offence", "the standard map keeps its 4 front tiles");
});

test("offence only: a troop placed on an enemy's tile fights it, even at the castle wall", () => {
  for (const side of [0, 1]) for (const at of [31.65, 27.3]) {
    const m = game({ mode: "offenceOnly" });
    const foe = put(m, 1 - side, "militia", 2, 0, side === 0 ? 32 - at : at);
    if (at > 31) run(m, 2);
    const { unit } = m.place(side, "ironclad", 2, Math.floor(32 - at));
    run(m, 1);
    assert.ok(foe.hp < CARDS.militia.hp || unit.hp < CARDS.ironclad.hp || unit.state === "attack", `side ${side}, ${at}`);
    run(m, 15);
    assert.equal(foe.alive, false);
  }
});

test("bots play every mode, and use no banned card", () => {
  for (const mode of ALL) for (const doubleWheat of [false, true]) {
    const rules = cleanRules({ mode, doubleWheat });
    const m = new Match({ seed: 4, decks: [KINGS, READY_DECKS[2].cards], cards: CARDS, rules });
    const bots = [0, 1].map((side) => new Bot({ side, seed: 4, rules }));
    let troops = 0;
    for (let i = 0; i < 20 * 60 * 5 && !m.over; i++) {
      for (const b of bots) for (const c of b.think(m)) {
        assert.ok(!isBanned(CARDS[c.card], m.tune), `${mode} ${c.card}`);
        assert.equal(m.place(b.side, c.card, c.lane, c.tile).ok, true);
        if (CARDS[c.card].category === "offence") troops++;
      }
      m.step();
    }
    assert.ok(troops > 3, `${mode}: ${troops}`);
  }
});

test("bots without defenders put a troop between the enemy and their castle", () => {
  for (const mode of ["offenceOnly", "offenceRush"]) for (const side of [0, 1]) {
    const rules = cleanRules({ mode });
    const m = game({ mode });
    const bot = new Bot({ side, seed: 4, rules });
    const foe = put(m, 1 - side, "militia", 5, 0, side === 0 ? 7.5 : 24.5);
    let first = null;
    run(m, 25, () => {
      for (const c of bot.think(m)) (first ??= c), m.place(side, c.card, c.lane, c.tile);
    });
    assert.equal(first.lane, 5);
    assert.ok(first.tile < 7, `${mode}: tile ${first.tile}`);
    assert.equal(foe.alive, false);
    assert.equal(m.players[side].castle, CASTLE.hp);
  }
});

test("offence only, no cooldown: both players get a fire pot that recharges, whatever their deck", () => {
  const pot = "fire-pot-grenadier";
  const iron = READY_DECKS.find((d) => !d.cards.includes(pot)).cards;
  const make = (mode) => {
    const m = new Match({ seed: 1, decks: [iron, KINGS], cards: CARDS, rules: cleanRules({ mode }) });
    m.players.forEach((p) => (p.wheat = 1e5));
    return m;
  };
  for (const mode of ALL) for (const id of Object.keys(tuning({ mode }).extras)) assert.ok(CARDS[id] && rechargeOf(CARDS[id], tuning({ mode })) >= 60, `${mode} ${id}`);
  assert.equal(make("offenceOnly").placeError(1, pot, 0, 3), "banned");
  assert.equal(make(null).placeError(0, pot, 0, 3), "card");
  const m = make("offenceRush");
  const wait = rechargeOf(CARDS[pot], m.tune);
  assert.equal(withExtras(KINGS, m.tune).length, 13, "not twice in a deck that already has it");
  for (const side of [0, 1]) {
    assert.equal(m.placeError(side, pot, 0, 12), "defence", "only on the 12 defence tiles");
    assert.equal(m.placeError(side, pot, 0, -1), "wall");
    const lane = 2 + side * 3;
    const crowd = [0, 1, 2].map(() => put(m, 1 - side, "militia", lane, 0, side === 0 ? 0.35 : 31.65)); // at the castle wall
    assert.equal(m.place(side, pot, lane, 0).ok, true);
    assert.equal(m.placeError(side, pot, lane, 1), "recharge");
    run(m, 1.2);
    assert.ok(crowd.every((u) => !u.alive));
  }
  run(m, wait - 5);
  assert.equal(m.placeError(1, pot, 5, 1), "recharge");
  run(m, 5);
  assert.equal(m.placeError(0, pot, 2, 1), null);
});

test("a bot without defenders throws its fire pot at a crowd near its castle", () => {
  const rules = cleanRules({ mode: "offenceRush" });
  for (const side of [0, 1]) {
    const m = game({ mode: "offenceRush" }, 600);
    const bot = new Bot({ side, seed: 4, rules });
    const crowd = [0, 1, 2, 3].map((i) => put(m, 1 - side, "helmeted-spearman", 5, 0, side === 0 ? 5 + i * 0.2 : 27 - i * 0.2));
    let thrown = false;
    run(m, 4, () => {
      for (const c of bot.think(m)) thrown ||= m.place(side, c.card, c.lane, c.tile).ok && c.card === "fire-pot-grenadier";
    });
    assert.ok(thrown, `side ${side}`);
    assert.ok(crowd.every((u) => !u.alive));
  }
});
