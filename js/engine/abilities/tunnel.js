// Goes underground at the first defender. Only ground damage reaches it down there.
export default {
  type: "tunnel",
  value: (p) => p.distance * 9.2,
  blocked(sim, unit, target, p) {
    if (unit.vars.tunnelled || target.kind !== "defence") return false;
    unit.vars.tunnelled = true;
    const end = Math.min(sim.progress(unit) + p.distance, sim.castleStop);
    const to = unit.dir > 0 ? end : sim.length - end;
    unit.hidden = true;
    sim.startMotion(unit, "tunnel", to, null);
    return true;
  },
};
