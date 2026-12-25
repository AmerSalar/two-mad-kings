// Extra health in front of the troop. Damage kinds listed in `ignores` go straight past it.
export default {
  type: "shield",
  value: (p) => p.hp * (p.ignores.length > 1 ? 0.062 : 0.06),
  spawn(sim, unit, p) {
    unit.shield = unit.maxShield = p.hp;
  },
  damaged(sim, unit, amount, kind, p) {
    if (unit.shield <= 0 || p.ignores.includes(kind)) return amount;
    const soaked = Math.min(unit.shield, amount);
    unit.shield -= soaked;
    if (unit.shield <= 0) sim.breakShield(unit);
    return amount - soaked;
  },
};
