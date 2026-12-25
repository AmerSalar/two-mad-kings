export default {
  id: "slinger",
  name: "Slinger",
  category: "defence",
  tags: ["ranger", "stone"],
  cost: 125,
  recharge: 17,
  hp: 300,
  attack: { damage: 33, every: 1.8, range: 9, shot: "lob", ammo: "stone" },
  abilities: [],
  model: { body: "light", head: "coif", weapon: "sling", cloth: "linen", extra: "pouch" },
  sound: { place: "cloth", attack: "sling", pitch: 1 },
  text: "Lobs stones that go over shields.",
};
