export default {
  id: "halberdier",
  name: "Halberdier",
  category: "defence",
  tags: ["melee"],
  cost: 160,
  recharge: 13,
  hp: 750,
  attack: { damage: 2250, every: 25, range: 1, shot: "melee" },
  abilities: [],
  model: { body: "heavy", head: "barbute", weapon: "halberd", cloth: "brigandine" },
  sound: { place: "plate", attack: "cleave", pitch: 0.9 },
  text: "Strikes one enemy within 1 tile for 2,250, then needs 25 seconds to recover.",
};
