// Leans a ladder on the first ordinary blocker. Friendly foot troops then climb over it.
export default {
  type: "ladder",
  value: () => 45,
  blocked(sim, unit, target) {
    if (unit.vars.placed || unit.shield <= 0) return false;
    const tags = target.card.tags;
    if (target.kind !== "defence" || !tags.includes("blocker") || tags.includes("tall")) return false;
    unit.vars.placed = true;
    unit.shield = unit.maxShield = 0;
    target.ladder = true;
    sim.emit({ t: "ladder", id: target.id, by: unit.id });
    return true;
  },
};
