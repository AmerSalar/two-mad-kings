export default {
  id: "pavise-bearer",
  name: "Pavise Bearer",
  category: "offence",
  tags: ["foot"],
  cost: 175,
  recharge: 5,
  hp: 460,
  speed: 0.35,
  attack: { damage: 40, every: 1, shot: "melee" },
  abilities: [
    { type: "shield", hp: 1100, ignores: ["lob", "blast", "ground"] },
  ],
  model: { body: "medium", head: "sallet", weapon: "mace", shield: "pavise", cloth: "chain" },
  sound: { place: "chain", attack: "mace", pitch: 0.9 },
  text: "A 1,100 HP shield stops straight shots and blades. Lobbed shots and blasts ignore it.",
};
