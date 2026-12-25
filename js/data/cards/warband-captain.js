export default {
  id: "warband-captain",
  name: "Warband Captain",
  category: "offence",
  tags: ["foot"],
  cost: 325,
  recharge: 14,
  hp: 790,
  speed: 0.35,
  attack: { damage: 40, every: 1, shot: "melee" },
  abilities: [
    { type: "summon", card: "militia", count: 2, every: 25, max: 4 },
  ],
  model: { body: "heavy", head: "aventail", weapon: "sword", cloth: "chain", extra: "cape-horn" },
  sound: { place: "horn", attack: "sword", pitch: 0.8 },
  text: "Calls 2 Militia into its lane every 25 seconds. At most 4 alive per Captain.",
};
