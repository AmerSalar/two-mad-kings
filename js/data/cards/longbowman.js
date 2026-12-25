export default {
  id: "longbowman",
  name: "Longbowman",
  category: "defence",
  tags: ["ranger", "arrow"],
  cost: 165,
  recharge: 17,
  hp: 450,
  attack: { damage: 21, every: 1.4, range: 12, shot: "straight", ammo: "arrow", count: 2 },
  abilities: [],
  model: { body: "medium", head: "kettle", weapon: "longbow", cloth: "gambeson" },
  sound: { place: "leather", attack: "bow", pitch: 0.8 },
  text: "Fires two arrows at a time and reaches 12 tiles.",
};
