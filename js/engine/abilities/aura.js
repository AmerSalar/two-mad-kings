// Other friends in the lane move and hit harder while close. Several auras do not stack.
export default {
  type: "aura",
  value: (p) => ((p.speed - 1) + (p.damage - 1)) * p.range * 25.5,
  tick(sim, unit, p) {
    for (const f of sim.friends(unit.side, unit.lane)) {
      if (f === unit || Math.abs(f.x - unit.x) > p.range) continue;
      f.auraTick = sim.tick;
      f.auraSpeed = p.speed;
      f.auraDamage = p.damage;
    }
  },
};
