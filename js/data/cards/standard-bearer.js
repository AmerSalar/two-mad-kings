export default {
  id: "standard-bearer",
  name: "Standard Bearer",
  category: "offence",
  tags: ["foot"],
  cost: 125,
  recharge: 26,
  hp: 380,
  speed: 0.4,
  attack: { damage: 30, every: 1, shot: "melee" },
  abilities: [
    { type: "aura", range: 4, speed: 1.25, damage: 1.25 },
  ],
  model: { body: "medium", head: "feather", weapon: "banner", cloth: "coat" },
  sound: { place: "horn", attack: "sword", pitch: 1.1 },
  text: "Other friends in the lane within 4 tiles get +25% speed and damage. Does not stack.",
};
