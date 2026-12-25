// The list of reusable abilities. A new ability needs its file and one line here.
// Hooks an ability may have (all optional):
//   spawn(sim, unit, p)                    the unit has just appeared
//   tick(sim, unit, p)                     every tick while alive
//   blocked(sim, unit, target, p)          an enemy is in the way; return true if handled
//   atCastle(sim, unit, p)                 reached the enemy wall; return true if handled
//   damaged(sim, unit, amount, kind, p)    return the damage that gets through
//   shieldBroken(sim, unit, p)
//   launch(sim, unit, shot, p)             change a shot as it is fired
//   passing(sim, unit, shot, p)            a friendly straight shot crosses this tile
//   value(p, card)                         worth in wheat, for the power budget
//   instead: true                          the ability replaces the weapon (power budget only)
import produce from "./produce.js";
import slow from "./slow.js";
import pierce from "./pierce.js";
import splash from "./splash.js";
import ignite from "./ignite.js";
import mine from "./mine.js";
import grenade from "./grenade.js";
import spikes from "./spikes.js";
import aura from "./aura.js";
import vault from "./vault.js";
import shield from "./shield.js";
import enrage from "./enrage.js";
import summon from "./summon.js";
import crush from "./crush.js";
import tunnel from "./tunnel.js";
import detonate from "./detonate.js";
import ladder from "./ladder.js";

const LIST = [produce, slow, pierce, splash, ignite, mine, grenade, spikes, aura, vault, shield, enrage, summon,
  crush, tunnel, detonate, ladder];

export const ABILITIES = Object.freeze(Object.fromEntries(LIST.map((a) => [a.type, a])));
const HOOKS = ["spawn", "tick", "blocked", "atCastle", "damaged", "shieldBroken", "launch", "passing"];

/** Turns a card's ability list into quick lookup lists, one per hook. */
export function compileHooks(card) {
  const hooks = Object.fromEntries(HOOKS.map((h) => [h, []]));
  for (const params of card.abilities ?? []) {
    const ability = ABILITIES[params.type];
    if (!ability) throw new Error(`${card.id}: unknown ability "${params.type}"`);
    for (const h of HOOKS) if (ability[h]) hooks[h].push({ fn: ability[h], p: params });
  }
  return hooks;
}
