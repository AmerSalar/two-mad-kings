// Part of the damage also lands on enemies around the target, neighbouring lanes included.
export default {
  type: "splash",
  value: (p, card) => (card.attack.damage / card.attack.every) * p.fraction * p.radius * 3.4,
  launch(sim, unit, shot, p) {
    shot.splash = p;
  },
};
