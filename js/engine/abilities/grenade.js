// A short fuse, then a square blast. The thrower cannot be stopped and is used up.
export default {
  type: "grenade",
  value: (p) => p.damage * 0.1187 * (p.lanes * 2 + 1) * 0.36,
  spawn(sim, unit) {
    unit.untargetable = true;
    unit.invulnerable = true;
  },
  tick(sim, unit, p) {
    if (sim.time - unit.born < p.delay) return;
    for (let lane = unit.lane - p.lanes; lane <= unit.lane + p.lanes; lane++) {
      for (const e of sim.enemies(unit.side, lane)) {
        if (Math.abs(e.x - unit.x) <= p.tiles + 0.5) sim.hit(e, p.damage, "blast", unit);
      }
    }
    sim.emit({ t: "blast", kind: "firepot", x: unit.x, lane: unit.lane, radius: p.tiles + 0.5 });
    sim.kill(unit, "used");
  },
};
