// Ready-made decks. Every deck is checked by tests/rules.test.js.
export const READY_DECKS = Object.freeze([
  {
    id: "kings-levy",
    name: "King's Levy",
    text: "A bit of everything. The best deck to learn with.",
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
]);
