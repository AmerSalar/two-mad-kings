export default {
  id: "archer",
  name: "Archer",
  category: "defence",
  tags: ["ranger", "arrow"],
  cost: 100,
  recharge: 12,
  hp: 300,
  attack: { damage: 19, every: 1.35, range: 10, shot: "straight", ammo: "arrow" },
  abilities: [],
  model: { body: "light", head: "hood", weapon: "shortbow", cloth: "linen" },
  sound: { place: "cloth", attack: "bow", pitch: 1 },
  text: "Shoots arrows forward along its lane.",
};
