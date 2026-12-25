export default {
  id: "repeating-crossbowman",
  name: "Repeating Crossbowman",
  category: "defence",
  tags: ["ranger", "bolt"],
  cost: 350,
  recharge: 36,
  hp: 300,
  attack: { damage: 17, every: 1.3, range: 9, shot: "straight", ammo: "bolt", count: 4 },
  abilities: [],
  model: { body: "medium", head: "sallet", weapon: "repeater", cloth: "chain" },
  sound: { place: "chain", attack: "crossbow", pitch: 1.2 },
  text: "Fires a burst of four bolts.",
};
