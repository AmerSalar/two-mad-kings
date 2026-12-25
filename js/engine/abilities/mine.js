// Arms after a delay, then blasts whatever steps on the tile. Works on tunnelling troops too.
export default {
  type: "mine",
  value: (p) => p.damage * 0.0447 - p.arm * 1.5,
  tick(sim, unit, p) {
    if (!unit.armed) {
      if (sim.time - unit.born < p.arm) return;
      unit.armed = true;
      unit.untargetable = true;
      sim.emit({ t: "armed", id: unit.id });
    }
    const near = sim.enemies(unit.side, unit.lane).some((e) => e.alive && Math.abs(e.x - unit.x) <= 0.5);
    if (!near) return;
    for (const e of sim.enemies(unit.side, unit.lane)) {
      if (Math.abs(e.x - unit.x) <= 0.6) sim.hit(e, p.damage, "ground", unit);
    }
    sim.emit({ t: "blast", kind: "mine", x: unit.x, lane: unit.lane, radius: 0.6 });
    sim.kill(unit, "used");
  },
};
