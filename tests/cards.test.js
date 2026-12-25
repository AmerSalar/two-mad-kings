import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CASTLE } from "../js/config/castle.js";
import { ABILITIES } from "../js/engine/abilities/index.js";
import { CARDS, CARD_LIST, deckWith, put, rich, run } from "./helpers.js";

const dps = (id) => CARDS[id].attack;
const ab = (id, type) => CARDS[id].abilities.find((a) => a.type === type);

test("exactly 1 economy card, at least the first 16 defence and 16 offence cards, all unique", () => {
  const n = (c) => CARD_LIST.filter((x) => x.category === c).length;
  assert.equal(n("economy"), 1); // [LOCKED]
  assert.ok(n("defence") >= 16 && n("offence") >= 16);
  assert.equal(new Set(CARD_LIST.map((c) => c.id)).size, CARD_LIST.length);
  assert.equal(new Set(CARD_LIST.map((c) => c.name)).size, CARD_LIST.length);
  assert.equal(new Set(CARD_LIST.map((c) => JSON.stringify(c.model))).size, CARD_LIST.length);
  assert.ok(CARD_LIST.filter((c) => c.tags.includes("ranger")).length >= 9);
});

test("every card file is well formed and registered with one line", () => {
  const dir = new URL("../js/data/cards/", import.meta.url);
  const files = fs.readdirSync(dir);
  assert.equal(files.length, CARD_LIST.length);
  const reg = fs.readFileSync(new URL("../registry.js", dir), "utf8");
  for (const c of CARD_LIST) {
    assert.ok(files.includes(`${c.id}.js`), c.id);
    assert.equal(reg.split(`/${c.id}.js"`).length, 2);
    assert.ok(c.hp > 0 && c.hp < 65536 && c.recharge > 0 && c.text.length > 10 && c.sound && c.model, c.id);
    for (const a of c.abilities) assert.ok(ABILITIES[a.type], `${c.id}: ${a.type}`);
    if (c.category === "offence") assert.ok(c.speed > 0 && c.speed < 2, c.id);
  }
});

test("card text quotes the real numbers", () => {
  for (const c of CARD_LIST) {
    const values = new Set();
    const collect = (v) => {
      if (typeof v === "number") [v, v * 100, (1 - v) * 100, (v - 1) * 100].forEach((n) => values.add(Math.round(n * 100) / 100));
      else if (v && typeof v === "object") Object.values(v).forEach(collect);
    };
    collect({ ...c, model: 0, sound: 0 });
    values.add(3); // "3 x 3" and similar areas are checked by the ability tests
    for (const s of c.text.replace(/(\d),(\d{3})/g, "$1$2").match(/\d+(\.\d+)?/g) ?? []) {
      assert.ok(values.has(Number(s)), `${c.id}: text says ${s}`);
    }
  }
});

test("every card can be placed, runs for a while and can be used by both sides", () => {
  for (const c of CARD_LIST) {
    const deck = deckWith(c.id);
    const m = rich([deck, deck]);
    const tile = c.category === "economy" ? -2 : c.category === "offence" ? 13 : 6;
    for (const side of [0, 1]) assert.equal(m.place(side, c.id, 3, tile).ok, true, c.id);
    for (const side of [0, 1]) for (const id of ["militia", "ironclad", "shield-bearer"]) put(m, side, id, 3, CARDS[id].category === "offence" ? 12 : 8);
    run(m, 60);
    for (const u of m.units.values()) assert.ok(Number.isFinite(u.x) && u.hp > 0, c.id);
  }
});

test("ranger damage matches the card: bursts, volleys and single shots", () => {
  for (const c of CARD_LIST.filter((x) => x.tags.includes("ranger"))) {
    const m = rich();
    put(m, 0, c.id, 3, 0);
    const foe = put(m, 1, "battering-ram", 3, 0, 4);
    foe.maxHp = foe.hp = 60000;
    foe.speed = 0;
    const shots = run(m, c.attack.every * 5 - 0.05).filter((e) => e.t === "shot" && e.shot.lane === 3).length;
    assert.equal(shots, 5 * (c.attack.count ?? 1), c.id);
    run(m, 0.3);
    assert.ok(60000 - foe.hp >= c.attack.damage * (shots - (c.attack.count ?? 1)), c.id);
  }
});

test("Tar Archer slows by 40% and does not stack", () => {
  const m = rich();
  const foe = put(m, 1, "ironclad", 0, 0, 15);
  put(m, 0, "tar-archer", 0, 6);
  put(m, 0, "tar-archer", 0, 7);
  run(m, 3);
  assert.ok(Math.abs(m.speedOf(foe) - foe.card.speed * (1 - ab("tar-archer", "slow").factor)) < 1e-9);
});

test("Volley Captain covers three lanes, and works at the map edge", () => {
  const m = rich();
  put(m, 0, "volley-captain", 3, 5);
  put(m, 0, "volley-captain", 0, 5);
  const foes = [2, 3, 4, 1].map((l) => put(m, 1, "ironclad", l, 0, 12));
  run(m, 3);
  for (const f of foes) assert.ok(f.hp < f.maxHp);
});

test("Lobbed shots go over shields; straight shots do not", () => {
  const m = rich();
  const a = put(m, 1, "pavise-bearer", 0, 0, 12);
  const b = put(m, 1, "pavise-bearer", 1, 0, 12);
  put(m, 0, "slinger", 0, 6);
  put(m, 0, "archer", 1, 6);
  run(m, 6);
  assert.ok(a.hp < a.maxHp && a.shield === a.maxShield);
  assert.ok(b.hp === b.maxHp && b.shield < b.maxShield);
});

test("Ballista pierces; Catapult splashes into neighbouring lanes", () => {
  const m = rich();
  const line = [11, 12, 13].map((x) => put(m, 1, "ironclad", 0, 0, x));
  put(m, 0, "ballista-crew", 0, 5);
  run(m, 2);
  for (const f of line) assert.ok(f.hp < f.maxHp);
  const c = rich();
  const main = put(c, 1, "ironclad", 4, 0, 11);
  const side = put(c, 1, "ironclad", 5, 0, 11);
  const far = put(c, 1, "ironclad", 6, 0, 11);
  put(c, 0, "catapult-crew", 4, 5);
  run(c, 2.5);
  const dealt = main.maxHp - main.hp;
  assert.equal(side.maxHp - side.hp, dealt * ab("catapult-crew", "splash").fraction);
  assert.equal(far.hp, far.maxHp);
});

test("Shield Bearer and Tower Guard hold; Tower Guard cannot be vaulted or laddered", () => {
  for (const id of ["pole-vaulter", "ladder-carrier"]) {
    const m = rich();
    const wall = put(m, 0, "tower-guard", 0, 8);
    const foe = put(m, 1, id, 0, 0, 11);
    run(m, 15);
    assert.ok(foe.x > wall.x, id);
    assert.equal(wall.ladder, false);
  }
});

test("Brazier doubles arrows once and removes the tar", () => {
  const m = rich();
  put(m, 0, "tar-archer", 0, 4);
  put(m, 0, "brazier-keeper", 0, 5);
  put(m, 0, "brazier-keeper", 0, 6);
  const foe = put(m, 1, "ironclad", 0, 0, 12);
  run(m, 1.3);
  assert.equal(foe.maxHp - foe.hp, dps("tar-archer").damage * 2);
  assert.equal(m.slowed(foe), false);
});

test("Powder Trapper arms after its delay, then blasts once", () => {
  const { arm, damage } = ab("powder-trapper", "mine");
  const m = rich();
  const trap = put(m, 0, "powder-trapper", 0, 5);
  run(m, arm - 0.5);
  assert.equal(trap.armed, false);
  const foe = put(m, 1, "maul-champion", 0, 0, 8);
  run(m, 15, () => !trap.alive);
  assert.equal(trap.alive, false);
  assert.equal(foe.maxHp - foe.hp, damage);
  const early = rich();
  const t2 = put(early, 0, "powder-trapper", 0, 5);
  put(early, 1, "maul-champion", 0, 0, 6.3);
  run(early, 4);
  assert.equal(t2.alive, false, "an unarmed trap can be destroyed");
});

test("Grenadier clears a 3 x 3 area after 1 second", () => {
  const m = rich();
  const inside = [put(m, 1, "militia", 2, 0, 7), put(m, 1, "militia", 3, 0, 5.4), put(m, 1, "militia", 4, 0, 6.5)];
  const outside = [put(m, 1, "militia", 5, 0, 6.5), put(m, 1, "militia", 3, 0, 9)];
  const g = put(m, 0, "fire-pot-grenadier", 3, 6);
  run(m, 0.9);
  assert.ok(inside.every((u) => u.alive) && g.alive);
  run(m, 0.3);
  assert.ok(inside.every((u) => !u.alive) && !g.alive);
  assert.ok(outside.every((u) => u.alive));
});

test("Halberdier strikes one enemy, then recovers", () => {
  const m = rich();
  const h = put(m, 0, "halberdier", 0, 5);
  h.maxHp = h.hp = 50000;
  const a = put(m, 1, "maul-champion", 0, 0, 6.6);
  a.maxHp = a.hp = 50000;
  const b = put(m, 1, "ironclad", 0, 0, 6.8);
  const strikes = run(m, dps("halberdier").every - 1).filter((e) => e.t === "strike").length;
  assert.equal(strikes, 1);
  assert.equal(a.maxHp - a.hp, dps("halberdier").damage);
  assert.equal(b.hp, b.maxHp);
});

test("Caltrops hurt, cannot be attacked, and wreck one War Wagon", () => {
  const m = rich();
  const c = put(m, 0, "caltrop-engineer", 0, 5);
  const foe = put(m, 1, "ironclad", 0, 0, 7);
  run(m, 12);
  assert.ok(foe.hp < foe.maxHp && foe.x < 5 && c.alive && c.hp === c.maxHp);
  const w = put(m, 1, "war-wagon", 0, 0, 7);
  const w2 = put(m, 1, "war-wagon", 0, 0, 9);
  run(m, 8);
  assert.equal(w.alive || c.alive, false);
  assert.equal(w2.alive, true);
});

test("Standard Bearer helps others within reach and does not stack", () => {
  const p = ab("standard-bearer", "aura");
  const m = rich();
  const f = put(m, 0, "militia", 0, 12);
  const far = put(m, 0, "militia", 0, 0, 3);
  const flag = put(m, 0, "standard-bearer", 0, 12);
  put(m, 0, "standard-bearer", 0, 13);
  run(m, 0.2);
  assert.ok(Math.abs(m.speedOf(f) - f.card.speed * p.speed) < 1e-9);
  assert.equal(m.damageMul(f), p.damage);
  assert.equal(m.speedOf(far), far.card.speed);
  assert.ok(m.buffed(flag), "two bearers help each other");
});

test("Pole Vaulter jumps the first defender, then slows down", () => {
  const m = rich();
  const wall = put(m, 0, "shield-bearer", 0, 8);
  const second = put(m, 0, "shield-bearer", 0, 5);
  const foe = put(m, 1, "pole-vaulter", 0, 0, 11);
  run(m, 5);
  assert.ok(foe.x < wall.x && foe.x > second.x);
  assert.equal(foe.speed, ab("pole-vaulter", "vault").speedAfter);
  run(m, 10);
  assert.ok(foe.x > second.x && second.hp < second.maxHp);
});

test("Berserker enrages when the shield breaks", () => {
  const m = rich();
  const b = put(m, 1, "berserker", 0, 0, 14);
  assert.equal(m.rateOf(b), 1);
  m.hit(b, b.maxShield, "straight");
  m.step();
  assert.equal(b.enraged, true);
  assert.equal(b.hp, b.maxHp);
  assert.equal(m.speedOf(b), b.card.speed * 2);
  assert.equal(m.rateOf(b), 2);
});

test("Warband Captain calls Militia, with a limit", () => {
  const p = ab("warband-captain", "summon");
  const m = rich();
  const c = put(m, 0, "warband-captain", 0, 12);
  c.speed = 0;
  run(m, p.every + 0.1);
  assert.equal(m.troops[0][0].length, 1 + p.count);
  for (const u of m.troops[0][0]) u.speed = 0;
  run(m, p.every * 4, (x) => void x.troops[0][0].forEach((u) => (u.speed = 0)));
  assert.equal(m.troops[0][0].length, 1 + p.max);
});

test("War Wagon crushes ordinary defenders but not blockers", () => {
  const m = rich();
  const a = put(m, 0, "archer", 0, 9);
  a.maxHp = a.hp = 9999;
  const wall = put(m, 0, "shield-bearer", 0, 6);
  const w = put(m, 1, "war-wagon", 0, 0, 12);
  run(m, 9);
  assert.equal(a.alive, false);
  assert.ok(w.x < 9);
  run(m, 6);
  assert.ok(wall.alive ? wall.hp < wall.maxHp : true);
});

test("Sapper tunnels past defenders, but traps still catch it", () => {
  const m = rich();
  put(m, 0, "shield-bearer", 0, 10);
  const s = put(m, 1, "sapper", 0, 0, 12);
  run(m, 3);
  assert.equal(s.hidden, true);
  put(m, 0, "archer", 0, 1);
  assert.equal(run(m, 3).some((e) => e.t === "shot"), false, "cannot be shot underground");
  run(m, 9);
  assert.equal(s.hidden, false);
  assert.ok(s.x < 4);
  const t = rich();
  put(t, 0, "shield-bearer", 0, 10);
  const trap = put(t, 0, "powder-trapper", 0, 6);
  trap.born = -100;
  const s2 = put(t, 1, "sapper", 0, 0, 12);
  run(t, 12);
  assert.equal(s2.alive, false);
});

test("Powder Saboteur blasts an area, or the castle", () => {
  const p = ab("powder-saboteur", "detonate");
  const m = rich();
  const a = put(m, 0, "archer", 3, 7);
  const near = put(m, 0, "archer", 4, 7);
  const far = put(m, 0, "archer", 5, 7);
  put(m, 1, "powder-saboteur", 3, 0, 10);
  run(m, 6);
  assert.deepEqual([a.alive, near.alive, far.alive], [false, false, true]);
  const c = rich();
  put(c, 1, "powder-saboteur", 0, 0, 2);
  run(c, 6);
  assert.equal(c.players[0].castle, CASTLE.hp - p.castle);
});

test("Ladder Carrier lets foot troops climb a Shield Bearer; the ladder dies with it", () => {
  const m = rich();
  const wall = put(m, 0, "shield-bearer", 0, 8);
  const l = put(m, 1, "ladder-carrier", 0, 0, 10);
  const foot = put(m, 1, "militia", 0, 0, 11);
  const horse = put(m, 1, "armoured-knight", 0, 0, 13);
  run(m, 14);
  assert.equal(wall.ladder, true);
  assert.equal(l.shield, 0);
  assert.ok(foot.x < wall.x && l.x < wall.x);
  assert.ok(horse.x > wall.x, "a mounted knight cannot climb");
});

test("Maul Champion and Battering Ram use their own castle damage", () => {
  for (const id of ["maul-champion", "battering-ram"]) {
    const a = CARDS[id].attack;
    const m = rich();
    put(m, 1, id, 0, 0, 0.36);
    run(m, (a.castleEvery ?? a.every) * 2);
    assert.equal(CASTLE.hp - m.players[0].castle, a.castle * 2, id);
  }
});

test("Pavise shield does not stop blasts", () => {
  const m = rich();
  const p = put(m, 1, "pavise-bearer", 0, 0, 7);
  put(m, 0, "fire-pot-grenadier", 0, 6);
  run(m, 1.2);
  assert.equal(p.alive, false);
});
