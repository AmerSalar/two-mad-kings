export default {
  id: "farmer",
  name: "Farmer",
  category: "economy",
  tags: ["farmer"],
  cost: 50,
  recharge: 5,
  hp: 100,
  abilities: [
    { type: "produce", amount: 10, every: 6 },
  ],
  model: { body: "light", head: "strawhat", weapon: "scythe", cloth: "linen" },
  sound: { place: "cloth", attack: "scythe", pitch: 1 },
  text: "Harvests 10 wheat every 6 seconds. Works on farm tiles behind your castle, out of reach of the enemy.",
};
