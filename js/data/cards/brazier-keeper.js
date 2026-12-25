export default {
  id: "brazier-keeper",
  name: "Brazier Keeper",
  category: "defence",
  tags: ["support"],
  cost: 215,
  recharge: 17,
  hp: 450,
  abilities: [
    { type: "ignite", multiplier: 2, ammo: ["arrow", "bolt", "greatbolt"] },
  ],
  model: { body: "light", head: "bald", weapon: "poker", cloth: "leather", extra: "brazier" },
  sound: { place: "fire", attack: "fire", pitch: 1 },
  text: "Friendly arrows and bolts passing through deal double damage, once per shot. Burning tar arrows lose their slow.",
};
