// The decks of the game. The host chooses one, and both players play it. Checked by tests/rules.test.js.
// New decks go at the end: the balance gate measures the first four against each other.
import { STANDARD } from "../config/matchRules.js";
import { CARD_VERSION, hash } from "./cards.js";

export const READY_DECKS = Object.freeze([
  {
    id: "kings-levy",
    name: "King's Levy",
    text: "A bit of everything, behind strong walls. Matches take long.",
    cards: ["farmer", "archer", "longbowman", "catapult-crew", "shield-bearer", "tower-guard", "fire-pot-grenadier",
      "militia", "helmeted-spearman", "ironclad", "standard-bearer", "armoured-knight", "battering-ram"],
  },
  {
    id: "dawn-raiders",
    name: "Dawn Raiders",
    text: "Cheap, fast troops that never stop coming.",
    cards: ["farmer", "archer", "javelin-thrower", "tar-archer", "shield-bearer", "fire-pot-grenadier", "powder-trapper",
      "militia", "runner", "pole-vaulter", "sapper", "standard-bearer", "armoured-knight"],
  },
  {
    id: "iron-wall",
    name: "Iron Wall",
    text: "Hold with fire and steel, then send in the giants.",
    cards: ["farmer", "archer", "repeating-crossbowman", "brazier-keeper", "tower-guard", "shield-bearer", "caltrop-engineer",
      "militia", "ironclad", "pavise-bearer", "warband-captain", "maul-champion", "battering-ram"],
  },
  {
    id: "siege-works",
    name: "Siege Works",
    text: "Engines, tunnels and ladders to break any line.",
    cards: ["farmer", "javelin-thrower", "slinger", "powder-trapper", "ballista-crew", "shield-bearer", "caltrop-engineer",
      "helmeted-spearman", "runner", "ladder-carrier", "sapper", "war-wagon", "armoured-knight"],
  },
  {
    id: "rain-of-arrows",
    name: "Rain of Arrows",
    text: "Archers in every row, and a brazier to set their arrows alight.",
    cards: ["farmer", "archer", "longbowman", "tar-archer", "volley-captain", "brazier-keeper", "shield-bearer",
      "militia", "runner", "berserker", "standard-bearer", "pavise-bearer", "ironclad"],
  },
  {
    id: "stone-and-timber",
    name: "Stone and Timber",
    text: "Stones over every shield, ladders and rams for every wall.",
    cards: ["farmer", "javelin-thrower", "slinger", "catapult-crew", "tower-guard", "halberdier", "caltrop-engineer",
      "militia", "helmeted-spearman", "ladder-carrier", "pavise-bearer", "battering-ram", "maul-champion"],
  },
  {
    id: "powder-night",
    name: "Powder Night",
    text: "Kegs, fire pots and tunnels. Nobody sleeps.",
    cards: ["farmer", "archer", "javelin-thrower", "shield-bearer", "halberdier", "powder-trapper", "fire-pot-grenadier",
      "militia", "runner", "helmeted-spearman", "powder-saboteur", "sapper", "war-wagon"],
  },
  {
    id: "wild-charge",
    name: "Wild Charge",
    text: "Horses, wagons and madmen. Speed is everything.",
    cards: ["farmer", "javelin-thrower", "archer", "slinger", "shield-bearer", "caltrop-engineer", "fire-pot-grenadier",
      "runner", "standard-bearer", "berserker", "pole-vaulter", "armoured-knight", "war-wagon"],
  },
  {
    id: "slow-and-certain",
    name: "Slow and Certain",
    text: "Tar, tall shields and heavy armour. Late, but unstoppable.",
    cards: ["farmer", "longbowman", "tar-archer", "slinger", "shield-bearer", "tower-guard", "halberdier",
      "standard-bearer", "pavise-bearer", "ironclad", "warband-captain", "battering-ram", "maul-champion"],
  },
  {
    id: "over-the-wall",
    name: "Over the Wall",
    text: "Vault it, climb it or dig under it.",
    cards: ["farmer", "archer", "slinger", "repeating-crossbowman", "tower-guard", "brazier-keeper", "powder-trapper",
      "runner", "helmeted-spearman", "pole-vaulter", "ladder-carrier", "sapper", "ironclad"],
  },
  {
    id: "captains-call",
    name: "Captain's Call",
    text: "Banners and captains: every troop fights better in company.",
    cards: ["farmer", "archer", "longbowman", "volley-captain", "shield-bearer", "halberdier", "fire-pot-grenadier",
      "militia", "helmeted-spearman", "standard-bearer", "berserker", "armoured-knight", "warband-captain"],
  },
  {
    id: "bolts-and-barrels",
    name: "Bolts and Barrels",
    text: "Great bolts through whole columns, and barrels for the rest.",
    cards: ["farmer", "javelin-thrower", "archer", "ballista-crew", "tower-guard", "brazier-keeper", "powder-trapper",
      "militia", "sapper", "pavise-bearer", "powder-saboteur", "war-wagon", "ironclad"],
  },
  {
    id: "peasants-revolt",
    name: "Peasants' Revolt",
    text: "No card costs more than 150. There are always more of them.",
    cards: ["farmer", "javelin-thrower", "archer", "slinger", "shield-bearer", "caltrop-engineer", "powder-trapper",
      "militia", "runner", "helmeted-spearman", "standard-bearer", "berserker", "pole-vaulter"],
  },
  {
    id: "royal-guard",
    name: "Royal Guard",
    text: "Only the best, and the bill to match.",
    cards: ["farmer", "longbowman", "slinger", "repeating-crossbowman", "shield-bearer", "tower-guard", "halberdier",
      "pavise-bearer", "ironclad", "armoured-knight", "warband-captain", "battering-ram", "maul-champion"],
  },
]);

/** The deck both players use: the host's choice, or the usual one if there is no such deck. */
export const deckOf = (rules) => READY_DECKS.find((d) => d.id === rules.deck) ?? READY_DECKS.find((d) => d.id === STANDARD.deck);

/** Changes with any card or deck. Both players must have the same. */
export const DATA_VERSION = hash(CARD_VERSION + JSON.stringify(READY_DECKS.map((d) => [d.id, d.cards])));
