// The shot carries on through every enemy in its path.
export default {
  type: "pierce",
  value: (p, card) => (card.attack.damage / card.attack.every) * 9.8, // about 3 enemies hit per shot
  launch(sim, unit, shot) {
    shot.pierced = [];
  },
};
