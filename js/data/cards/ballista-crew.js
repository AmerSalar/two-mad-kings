export default {
  id: "ballista-crew",
  name: "Ballista Crew",
  category: "defence",
  tags: ["ranger", "bolt", "engine"],
  cost: 275,
  recharge: 29,
  hp: 525,
  attack: { damage: 57, every: 3.2, range: 12, shot: "straight", ammo: "greatbolt" },
  abilities: [
    { type: "pierce" },
  ],
  model: { body: "ballista", head: "kettle", weapon: "none", cloth: "gambeson" },
  sound: { place: "wood", attack: "ballista", pitch: 1 },
  text: "A great bolt that hits every enemy in its path.",
};
