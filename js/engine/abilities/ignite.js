// Friendly arrows and bolts that pass through burn: more damage, once per shot, and no slow.
export default {
  type: "ignite",
  value: (p) => (p.multiplier - 1) * 119,
  passing(sim, unit, shot, p) {
    if (shot.lit || !p.ammo.includes(shot.ammo)) return;
    shot.lit = true;
    shot.damage *= p.multiplier;
    shot.slow = null;
    sim.emit({ t: "lit", id: shot.id });
  },
};
