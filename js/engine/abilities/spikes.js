// Ground spikes: troops walk over them and are hurt. One heavy vehicle breaks them.
const EVERY = 0.5;
export default {
  type: "spikes",
  value: (p) => p.dps * 1.2 + 24,
  spawn(sim, unit) {
    unit.untargetable = true;
  },
  tick(sim, unit, p) {
    const pulse = (sim.tick - unit.bornTick) % Math.round(EVERY / sim.dt) === 0;
    for (const e of sim.enemies(unit.side, unit.lane)) {
      if (!e.alive || Math.abs(e.x - unit.x) > 0.5) continue;
      if (e.card.tags.includes(p.destroys)) {
        sim.kill(e, "wrecked");
        sim.kill(unit, "used");
        return;
      }
      if (pulse) sim.hit(e, p.dps * EVERY, "ground", unit);
    }
  },
};
