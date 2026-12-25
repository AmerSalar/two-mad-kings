// Shots slow movement and attacks. A new hit refreshes the time and never stacks.
export default {
  type: "slow",
  value: (p) => p.factor * p.duration * 58,
  launch(sim, unit, shot, p) {
    shot.slow = p;
  },
};
