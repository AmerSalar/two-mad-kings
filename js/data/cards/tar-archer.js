export default {
  id: "tar-archer",
  name: "Tar Archer",
  category: "defence",
  tags: ["ranger", "arrow", "tar"],
  cost: 175,
  recharge: 17,
  hp: 300,
  attack: { damage: 19, every: 1.35, range: 10, shot: "straight", ammo: "arrow" },
  abilities: [
    { type: "slow", factor: 0.4, duration: 3 },
  ],
  model: { body: "light", head: "mask", weapon: "shortbow", cloth: "tarred", extra: "tarpot" },
  sound: { place: "cloth", attack: "bow", pitch: 0.9 },
  text: "Tarred arrows slow movement and attacks by 40% for 3 seconds. The slow does not stack.",
};
