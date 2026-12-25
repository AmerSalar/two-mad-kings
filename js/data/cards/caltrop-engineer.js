export default {
  id: "caltrop-engineer",
  name: "Caltrop Engineer",
  category: "defence",
  tags: ["ground"],
  cost: 70,
  recharge: 7,
  hp: 300,
  abilities: [
    { type: "spikes", dps: 20, destroys: "wagon" },
  ],
  model: { body: "caltrops", head: "coif", weapon: "none", cloth: "leather" },
  sound: { place: "metal", attack: "metal", pitch: 1.6 },
  text: "Lays caltrops that deal 20 damage per second to enemies on the tile. Troops cannot attack them. Destroys one War Wagon, and is used up.",
};
