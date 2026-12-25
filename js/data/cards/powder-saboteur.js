export default {
  id: "powder-saboteur",
  name: "Powder Saboteur",
  category: "offence",
  tags: ["foot"],
  cost: 175,
  recharge: 9,
  hp: 1200,
  speed: 0.5,
  attack: { damage: 40, every: 1, shot: "melee" },
  abilities: [
    { type: "detonate", damage: 1800, radius: 2, castle: 800 },
  ],
  model: { body: "light", head: "hood", weapon: "torch", cloth: "tarred", extra: "keg-back" },
  sound: { place: "fuse", attack: "explosion", pitch: 1 },
  text: "Explodes at the first defender or troop it meets, dealing 1,800 within 2 tiles, or 800 to the castle.",
};
