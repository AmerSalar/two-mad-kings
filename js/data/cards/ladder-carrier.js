export default {
  id: "ladder-carrier",
  name: "Ladder Carrier",
  category: "offence",
  tags: ["foot"],
  cost: 175,
  recharge: 7,
  hp: 800,
  speed: 0.45,
  attack: { damage: 40, every: 1, shot: "melee" },
  abilities: [
    { type: "shield", hp: 330, ignores: ["lob"] },
    { type: "ladder" },
  ],
  model: { body: "medium", head: "arming", weapon: "ladder", cloth: "gambeson" },
  sound: { place: "wood", attack: "mace", pitch: 1.1 },
  text: "Leans its ladder on the first Shield Bearer so friendly foot troops can climb over. The ladder also works as a 330 HP shield.",
};
