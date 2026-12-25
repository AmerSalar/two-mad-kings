// The shot carries on through every enemy in its path.
export default {
  type: "pierce",
  value: (p, card) => (card.attack.damage / card.attack.every) * 5.2, // about 1.9 enemies hit per shot
  launch(sim, unit, shot) {
    shot.pierced = [];
  },
};
