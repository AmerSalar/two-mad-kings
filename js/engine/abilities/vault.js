// Jumps over the first defender it meets, once. Tall defenders cannot be vaulted.
export default {
  type: "vault",
  value: () => 45,
  blocked(sim, unit, target, p) {
    if (unit.vars.vaulted || target.kind !== "defence") return false;
    unit.vars.vaulted = true;
    unit.speed = p.speedAfter;
    if (target.card.tags.includes("tall")) return false;
    sim.startMotion(unit, "vault", target.x + unit.dir * 0.8, 0.7);
    return true;
  },
};
