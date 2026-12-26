// Adds wheat to the owner automatically.
export default {
  type: "produce",
  value: (p) => (p.amount / p.every) * 30, // one wheat per second is worth 30 wheat
  tick(sim, unit, p) {
    unit.vars.harvest = (unit.vars.harvest ?? 0) + sim.dt;
    if (unit.vars.harvest + 1e-9 < p.every) return;
    unit.vars.harvest -= p.every;
    const amount = p.amount * sim.tune.wheat;
    sim.addWheat(unit.side, amount);
    sim.emit({ t: "harvest", id: unit.id, side: unit.side, amount });
  },
};
