export default {
  id: "fire-pot-grenadier",
  name: "Fire-Pot Grenadier",
  category: "defence",
  tags: ["instant"],
  cost: 365,
  recharge: 103,
  hp: 450,
  abilities: [
    { type: "grenade", delay: 1, damage: 1800, lanes: 1, tiles: 1 },
  ],
  model: { body: "light", head: "mask", weapon: "firepot", cloth: "tarred" },
  sound: { place: "fuse", attack: "explosion", pitch: 0.9 },
  text: "After 1 second, deals 1,800 to every enemy in a 3 x 3 area. Single use.",
};
