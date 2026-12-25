// Calls more troops into its own lane, up to a limit per summoner.
export default {
  type: "summon",
  value: (p) => (p.count * 75 * 15) / p.every + p.max * 10,
  tick(sim, unit, p) {
    unit.vars.call = (unit.vars.call ?? 0) + sim.dt * sim.rateOf(unit);
    if (unit.vars.call < p.every) return;
    unit.vars.call = 0;
    const group = (unit.vars.group ?? []).filter((u) => u.alive);
    const n = Math.min(p.count, p.max - group.length);
    for (let i = 0; i < n; i++) group.push(sim.summon(p.card, unit, -0.35 * i));
    unit.vars.group = group;
    if (n > 0) sim.emit({ t: "summon", id: unit.id });
  },
};
