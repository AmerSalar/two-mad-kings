export default {
  id: "volley-captain",
  name: "Volley Captain",
  category: "defence",
  tags: ["ranger", "arrow"],
  cost: 300,
  recharge: 24,
  hp: 300,
  attack: { damage: 19, every: 0.85, range: 9, shot: "straight", ammo: "arrow", lanes: [-1, 0, 1] },
  abilities: [],
  model: { body: "medium", head: "feather", weapon: "shortbow", cloth: "coat", extra: "cape" },
  sound: { place: "leather", attack: "bow", pitch: 1.1 },
  text: "Fires forward in its own lane and both neighbouring lanes.",
};
