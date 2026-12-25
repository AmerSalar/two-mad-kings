export default {
  id: "sapper",
  name: "Sapper",
  category: "offence",
  tags: ["foot"],
  cost: 180,
  recharge: 9,
  hp: 440,
  speed: 0.6,
  attack: { damage: 40, every: 1, shot: "melee" },
  abilities: [
    { type: "tunnel", distance: 6 },
  ],
  model: { body: "light", head: "miner", weapon: "pick", cloth: "leather", extra: "pack" },
  sound: { place: "dig", attack: "chop", pitch: 1.1 },
  text: "Tunnels up to 6 tiles forward when it meets its first defender. Traps and caltrops still hit it.",
};
