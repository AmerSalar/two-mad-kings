// Blows up at the first thing in its way. Harmless if it is killed first.
const boom = (sim, unit, p) => {
  sim.emit({ t: "blast", kind: "keg", x: unit.x, lane: unit.lane, radius: p.radius });
  sim.killLater(unit, "used");
};
export default {
  type: "detonate",
  value: (p) => p.damage * 0.085 + p.castle * 0.06,
  blocked(sim, unit, target, p) {
    const reach = Math.ceil(p.radius);
    for (let lane = unit.lane - reach; lane <= unit.lane + reach; lane++) {
      const dl = lane - unit.lane;
      for (const list of [sim.enemies(unit.side, lane), sim.enemyDefenders(unit.side, lane)]) {
        for (const e of list) {
          if (Math.hypot(e.x - unit.x, dl) <= p.radius) sim.hit(e, p.damage * sim.damageMul(unit), "blast", unit);
        }
      }
    }
    boom(sim, unit, p);
    return true;
  },
  atCastle(sim, unit, p) {
    sim.hitCastle(1 - unit.side, p.castle);
    boom(sim, unit, p);
    return true;
  },
};
