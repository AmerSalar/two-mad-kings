// Fixed simulation settings shared by every match, test and balance run.
export const SIM = Object.freeze({
  tickRate: 20,
  contact: 0.75, // tiles between a melee troop and what it is hitting
  wallContact: 0.35, // tiles between a melee troop and the castle wall
  projectileSpeed: 11, // tiles per second for straight shots
  lobSpeed: 7, // tiles per second along the ground for lobbed shots
});
