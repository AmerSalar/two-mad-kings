export default {
  id: "pole-vaulter",
  name: "Pole Vaulter",
  category: "offence",
  tags: ["foot"],
  cost: 150,
  recharge: 20,
  hp: 690,
  speed: 0.7,
  attack: { damage: 40, every: 1, shot: "melee" },
  abilities: [
    { type: "vault", speedAfter: 0.4 },
  ],
  model: { body: "light", head: "arming", weapon: "pole", cloth: "leather", gait: "run" },
  sound: { place: "shout", attack: "stab", pitch: 1.15 },
  text: "Runs in and vaults the first defender it meets, except a Tower Guard. Then slows down.",
};
