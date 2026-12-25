// Moves and attacks faster for good once the shield is broken.
export default {
  type: "enrage",
  value: (p) => (p.speed + p.rate - 2) * 21,
  shieldBroken(sim, unit, p) {
    unit.enraged = true;
    unit.rageSpeed = p.speed;
    unit.rageRate = p.rate;
    sim.emit({ t: "enraged", id: unit.id });
  },
};
