export default {
  id: "halberdier",
  name: "Halberdier",
  category: "defence",
  tags: ["melee"],
  cost: 160,
  recharge: 13,
  hp: 500,
  attack: { damage: 1500, every: 25, range: 1, shot: "melee" },
  abilities: [],
  model: { body: "heavy", head: "barbute", weapon: "halberd", cloth: "brigandine" },
  sound: { place: "plate", attack: "cleave", pitch: 0.9 },
  text: "Strikes one enemy within 1 tile for 1,500, then needs 25 seconds to recover.",
};
