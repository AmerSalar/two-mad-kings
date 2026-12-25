// Lane tests: what happens in one single lane, without bots, at equal wheat cost.
//   node tools/balance/lanes.js
import { CASTLE } from "../../js/config/castle.js";
import { CARDS, CARD_LIST } from "../../js/data/cards.js";
import { READY_DECKS } from "../../js/data/decks.js";
import { Match } from "../../js/engine/match.js";
import { tileX } from "../../js/engine/rules.js";

export const WHEAT = 900;
const LANE = 3;
/** The standard defences, about 900 wheat each: [card, tile] from the castle outwards. */
export const DEFENCES = {
  "Archer line": [["archer", 0], ["archer", 1], ["archer", 2], ["archer", 3], ["archer", 4], ["archer", 5], ["archer", 6], ["archer", 7], ["archer", 8]],
  "Shield wall": [["archer", 0], ["archer", 1], ["slinger", 2], ["longbowman", 3], ["shield-bearer", 7], ["shield-bearer", 8], ["halberdier", 6], ["caltrop-engineer", 9]],
  "Heavy shots": [["repeating-crossbowman", 1], ["slinger", 2], ["tower-guard", 6], ["brazier-keeper", 3], ["shield-bearer", 7]],
  "Traps and slow": [["tar-archer", 1], ["tar-archer", 2], ["powder-trapper", 8], ["powder-trapper", 7], ["caltrop-engineer", 6], ["shield-bearer", 5], ["halberdier", 4], ["archer", 0]],
};
/** The standard attacks, about 900 wheat each. */
export const ATTACKS = {
  "Foot soldiers": ["helmeted-spearman", "militia", "helmeted-spearman", "standard-bearer", "militia", "helmeted-spearman", "ironclad"],
  "Heavy push": ["pavise-bearer", "ironclad", "maul-champion"],
  "Fast raid": ["armoured-knight", "pole-vaulter", "runner", "runner", "armoured-knight"],
  Siege: ["battering-ram", "ladder-carrier", "ironclad", "powder-saboteur"],
};
const cost = (ids) => ids.reduce((n, id) => n + CARDS[id].cost, 0);

export function lane({ defence = [], attack = [], gap = 4, seconds = 240, repeat = 0 }) {
  const m = new Match({ seed: 5, decks: [READY_DECKS[0].cards, READY_DECKS[0].cards], cards: CARDS });
  const own = defence.map(([id, tile]) => m.spawn(CARDS[id], 0, LANE, tile, tileX(0, tile)));
  const foes = [];
  const wave = attack.slice();
  let next = 1;
  let endedAt = null;
  while (m.time < seconds && !m.over) {
    if (wave.length && m.time >= next) {
      const id = wave.shift();
      foes.push(m.spawn(CARDS[id], 1, LANE, null, tileX(1, 12)));
      next = m.time + gap;
      if (repeat && !wave.length) wave.push(...attack), (next = m.time + repeat);
    }
    m.step();
    m.events.length = 0;
    if (!wave.length && foes.every((u) => !u.alive) && ![...m.units.values()].some((u) => u.alive && u.side === 1)) { endedAt = m.time; break; }
  }
  const lost = own.filter((u) => !u.alive && !u.card.tags.includes("trap"));
  return { castle: m.players[0].castle, castleDamage: CASTLE.hp - m.players[0].castle, stopped: endedAt !== null, seconds: endedAt ?? m.time, defenceLost: lost.reduce((n, u) => n + u.card.cost, 0) };
}
const fill = (id, wheat = WHEAT) => Array(Math.max(1, Math.round(wheat / CARDS[id].cost))).fill(id);

/** Every attacker against the four standard defences. Score: castle damage plus defenders destroyed. */
export function attackers() {
  return CARD_LIST.filter((c) => c.category === "offence").map((c) => {
    const results = Object.entries(DEFENCES).map(([name, d]) => {
      const r = lane({ defence: d, attack: fill(c.id), gap: 30 / fill(c.id).length });
      return { name, broke: r.castleDamage > 0, castle: r.castleDamage, lost: r.defenceLost / cost(d.map(([id]) => id)) };
    });
    return { id: c.id, name: c.name, results };
  });
}
/** Every defender, bought for up to 900 wheat and completed with Archers, against the four standard attacks. */
export function defenders() {
  return CARD_LIST.filter((c) => c.category === "defence").map((c) => {
    const n = c.tags.includes("instant") ? 1 : Math.min(6, Math.round((WHEAT * 0.6) / c.cost));
    const set = Array.from({ length: n }, (_, i) => [c.id, (c.tags.includes("ranger") ? 1 : 6) + i]);
    let left = WHEAT - n * c.cost;
    for (const tile of [0, 1, 2, 3, 4, 5, 7, 8, 9]) if (left >= 100 && !set.some(([, t]) => t === tile)) set.push(["archer", tile]), (left -= 100);
    return { id: c.id, name: c.name, results: Object.entries(ATTACKS).map(([name, a]) => ({ name, ...lane({ defence: set, attack: a }) })) };
  });
}

/**
 * Useful counters. A defender counts as a counter when, for no more wheat than the attacker costs
 * (at least one card, at most three), it helps two Archers to stop an attacker that they and
 * the same wheat in more Archers either fail to stop or stop with more losses.
 * An attacker counts as a counter to a defender when equal wheat of it gets past.
 */
export function counters() {
  const out = {};
  const base = [["archer", 0], ["archer", 1]];
  const D = CARD_LIST.filter((c) => c.category === "defence");
  const O = CARD_LIST.filter((c) => c.category === "offence");
  const copies = (d, o) => Math.max(1, Math.min(3, Math.floor((o.cost * 1.1) / d.cost)));
  for (const c of [...O, ...D]) out[c.id] = [];
  for (const o of O) {
    const troops = [o.id];
    const plain = lane({ defence: base, attack: troops });
    for (const d of D) {
      const tile = d.tags.includes("ranger") ? 2 : 6;
      const set = [...base, ...Array.from({ length: copies(d, o) }, (_, i) => [d.id, tile + i])];
      const r = lane({ defence: set, attack: troops });
      if (r.stopped && r.castleDamage === 0 && r.defenceLost <= o.cost && (!plain.stopped || plain.castleDamage > 0 || r.seconds < plain.seconds - 0.5)) out[o.id].push(d.id);
    }
  }
  for (const d of D) {
    const n = Math.max(1, Math.round(300 / d.cost));
    const set = [...base, ...Array.from({ length: n }, (_, i) => [d.id, (d.tags.includes("ranger") ? 2 : 6) + i])];
    for (const o of O) {
      const r = lane({ defence: set, attack: fill(o.id, cost(set.map(([id]) => id))), gap: 2.5 });
      if (r.castleDamage > 0) out[d.id].push(o.id);
    }
  }
  return out;
}

/** The two guard rails from the design. */
export const twoArchers = () => lane({ defence: [["archer", 0], ["archer", 1]], attack: ["militia"], repeat: CARDS.militia.recharge, seconds: 600 });
export const emptyCastle = (id) => lane({ attack: [id], seconds: 1200 });

if (process.argv[1]?.endsWith("lanes.js")) {
  const names = Object.keys(DEFENCES);
  console.log(`Attackers, ${WHEAT} wheat of one card in one lane. Castle damage / share of the defence destroyed\n${"".padEnd(20)}${names.map((n) => n.padStart(18)).join("")}`);
  for (const a of attackers()) console.log(a.name.padEnd(20) + a.results.map((r) => `${r.castle} / ${Math.round(r.lost * 100)}%`.padStart(18)).join(""));
  console.log(`\nDefenders, ${WHEAT} wheat with Archers behind. Castle damage in 4 minutes\n${"".padEnd(22)}${Object.keys(ATTACKS).map((n) => n.padStart(16)).join("")}`);
  for (const d of defenders()) console.log(d.name.padEnd(22) + d.results.map((r) => (r.castleDamage ? String(r.castleDamage) : "held").padStart(16)).join(""));
  console.log("\nUseful counters");
  for (const [id, list] of Object.entries(counters())) console.log(`${CARDS[id].name.padEnd(22)} ${String(list.length).padStart(2)}  ${list.map((x) => CARDS[x].name).join(", ")}${list.length < 2 ? "  TOO FEW" : ""}`);
  const t = twoArchers();
  console.log(`\nTwo Archers alone against one Militia after another: ${t.castleDamage > 0 ? "they break in the end" : "THEY HOLD FOREVER"} (${t.castleDamage} castle damage in 10 minutes)`);
  for (const id of ["militia", "runner"]) {
    const r = emptyCastle(id);
    console.log(`One ${CARDS[id].name} against an undefended castle needs ${r.castle <= 0 ? `${(r.seconds / 60).toFixed(1)} minutes` : "more than 20 minutes"}`);
  }
}
