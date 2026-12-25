export default {
  id: "catapult-crew",
  name: "Catapult Crew",
  category: "defence",
  tags: ["ranger", "stone", "engine"],
  cost: 370,
  recharge: 36,
  hp: 525,
  attack: { damage: 114, every: 2.6, range: 11, shot: "lob", ammo: "boulder" },
  abilities: [
    { type: "splash", radius: 1, fraction: 0.5 },
  ],
  model: { body: "catapult", head: "arming", weapon: "none", cloth: "leather" },
  sound: { place: "wood", attack: "catapult", pitch: 1 },
  text: "Lobs boulders. Enemies within 1 tile, even in neighbouring lanes, take half damage.",
};
