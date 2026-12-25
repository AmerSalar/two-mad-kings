// Rolls over any defender that is not a blocker.
export default {
  type: "crush",
  value: () => 105,
  blocked(sim, unit, target) {
    if (target.kind !== "defence" || target.card.tags.includes("blocker")) return false;
    sim.emit({ t: "crush", id: unit.id });
    sim.killLater(target, "crushed");
    return true;
  },
};
