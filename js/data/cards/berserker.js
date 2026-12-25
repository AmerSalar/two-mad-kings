export default {
  id: "berserker",
  name: "Berserker",
  category: "offence",
  tags: ["foot"],
  cost: 150,
  recharge: 20,
  hp: 680,
  speed: 0.35,
  attack: { damage: 40, every: 1, shot: "melee" },
  abilities: [
    { type: "shield", hp: 280, ignores: ["lob"] },
    { type: "enrage", speed: 2, rate: 2 },
  ],
  model: { body: "bare", head: "wild", weapon: "beardaxe", shield: "round-old", cloth: "fur" },
  sound: { place: "roar", attack: "chop", pitch: 0.85 },
  text: "When the 280 HP shield breaks, speed and attack rate double.",
};
