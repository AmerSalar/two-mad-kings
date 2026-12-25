export default {
  id: "war-wagon",
  name: "War Wagon",
  category: "offence",
  tags: ["wagon"],
  cost: 300,
  recharge: 11,
  hp: 1640,
  speed: 0.35,
  attack: { damage: 200, every: 1, shot: "melee" },
  abilities: [
    { type: "crush" },
  ],
  model: { body: "wagon", head: "kettle", weapon: "none", cloth: "leather" },
  sound: { place: "wood", attack: "crush", pitch: 0.8 },
  text: "Instantly crushes any defender that is not a blocker. Destroyed by caltrops.",
};
