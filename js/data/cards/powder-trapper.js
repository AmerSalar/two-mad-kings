export default {
  id: "powder-trapper",
  name: "Powder Trapper",
  category: "defence",
  tags: ["trap"],
  cost: 85,
  recharge: 31,
  hp: 200,
  abilities: [
    { type: "mine", arm: 12, damage: 1200 },
  ],
  model: { body: "light", head: "coif", weapon: "shovel", cloth: "leather", extra: "keg" },
  sound: { place: "dig", attack: "explosion", pitch: 1.1 },
  text: "Buries a keg that arms after 12 seconds, then deals 1,200 to enemies on its tile. Single use.",
};
