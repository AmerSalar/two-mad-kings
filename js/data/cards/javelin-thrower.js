export default {
  id: "javelin-thrower",
  name: "Javelin Thrower",
  category: "defence",
  tags: ["ranger", "javelin"],
  cost: 75,
  recharge: 12,
  hp: 250,
  attack: { damage: 23, every: 1.35, range: 4, shot: "straight", ammo: "javelin" },
  abilities: [],
  model: { body: "light", head: "cap", weapon: "javelin", cloth: "leather", extra: "quiver-javelin" },
  sound: { place: "cloth", attack: "throw", pitch: 1 },
  text: "Cheap and hard-hitting, but only reaches 4 tiles.",
};
