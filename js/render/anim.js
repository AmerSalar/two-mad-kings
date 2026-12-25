// Skeletons and hand-written animation. Every clip is worked out once at start-up and stored as
// bone matrices in one texture, so the graphics card can animate hundreds of troops by itself.
//
// Poses are written the way a person moves: where the feet stand, how the back leans, and where the
// weapon is. The arms and legs then follow by themselves (see `limb`), so both hands really hold a
// two-handed weapon and planted feet stay planted.
import * as THREE from "three";

const PI = Math.PI;
export const CLIPS = Object.freeze({ idle: 12, move: 18, attack: 26, hit: 6, death: 14, special: 14 });

// Bone numbers of a human. A second human in a crew starts at a later number.
export const H = Object.freeze({
  hips: 0, torso: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6,
  legL: 7, shinL: 8, legR: 9, shinR: 10, hand: 11, off: 12, back: 13, footL: 14, footR: 15,
  prop: 16, // what the right hand holds; can vanish without the hand
  string: 17, // the middle of a bowstring
});
export const HUMAN = 18;
// Lengths in metres, for a man of 1.80 m.
export const SIZE = Object.freeze({ hip: 0.95, upperArm: 0.29, foreArm: 0.3, thigh: 0.44, shin: 0.42, ankle: 0.09, shoulder: 0.19, brace: 0.16 });
const HUMAN_BONES = [
  [-1, 0, SIZE.hip, 0], [0, 0, 0.06, 0], [1, 0, 0.545, 0.012], [1, SIZE.shoulder, 0.43, -0.005], [3, 0, -SIZE.upperArm, 0], [1, -SIZE.shoulder, 0.43, -0.005], [5, 0, -SIZE.upperArm, 0],
  [0, 0.095, 0, 0], [7, 0, -SIZE.thigh, 0], [0, -0.095, 0, 0], [9, 0, -SIZE.thigh, 0], [6, 0, -SIZE.foreArm, 0], [4, 0, -SIZE.foreArm, 0], [1, 0, 0.4, -0.13],
  [8, 0, -SIZE.shin, 0], [10, 0, -SIZE.shin, 0], [11, 0, 0, 0], [12, 0, 0, -SIZE.brace],
];
const h = HUMAN;
export const HORSE = Object.freeze({ body: h, neck: h + 1, fl: h + 2, fl2: h + 3, fr: h + 4, fr2: h + 5, bl: h + 6, bl2: h + 7, br: h + 8, br2: h + 9, tail: h + 10 });
const HORSE_BONES = [
  [-1, 0, 1.18, 0], [h, 0, 0.16, 0.6], [h, 0.15, -0.16, 0.5], [h + 2, 0, -0.5, 0], [h, -0.15, -0.16, 0.5], [h + 4, 0, -0.5, 0],
  [h, 0.16, -0.1, -0.56], [h + 6, 0, -0.55, -0.06], [h, -0.16, -0.1, -0.56], [h + 8, 0, -0.55, -0.06], [h, 0, 0.14, -0.78],
];

/** humans: how many people; machine: [[parent, x, y, z], ...] extra moving parts (absolute parents). */
export function makeRig({ humans = 1, horse = false, machine = [], stand = [] }) {
  const bones = [];
  for (let n = 0; n < humans; n++) {
    for (const [p, x, y, z] of HUMAN_BONES) {
      const at = p < 0 ? stand[n] ?? [0, 0, 0] : [0, 0, 0];
      bones.push([p < 0 ? -1 : p + n * HUMAN, x + at[0], y + at[1], z + at[2]]);
    }
  }
  if (horse) {
    bones.push(...HORSE_BONES);
    bones[0] = [HORSE.body, 0, 0.36, -0.02];
  }
  const first = bones.length;
  for (const [p, x, y, z] of machine) bones.push([p < 0 ? -1 : p + first, x, y, z]);
  return { bones, machine: first, humans };
}

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const euler = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

/** The pose of one frame: a turn, a shift and a size for each bone. */
class Pose {
  constructor(bones) {
    this.bones = bones;
    this.q = bones.map(Q);
    this.t = bones.map(V);
    this.s = bones.map(() => 1);
    this.spin = Q();
  }
  clear() {
    for (const q of this.q) q.identity();
    for (const t of this.t) t.set(0, 0, 0);
    this.s.fill(1);
  }
  set(b, rx = 0, ry = 0, rz = 0) {
    this.q[b].setFromEuler(euler.set(rx, ry, rz));
    return this;
  }
  add(b, rx = 0, ry = 0, rz = 0) {
    this.q[b].multiply(this.spin.setFromEuler(euler.set(rx, ry, rz)));
    return this;
  }
  /** Moves a joint part of the way to another turn. */
  relax(b, k, rx = 0, ry = 0, rz = 0) {
    this.q[b].slerp(this.spin.setFromEuler(euler.set(rx, ry, rz)), k);
    return this;
  }
  move(b, x = 0, y = 0, z = 0) {
    this.t[b].add(new THREE.Vector3(x, y, z));
    return this;
  }
  size(b, s) {
    this.s[b] = s;
    return this;
  }
  /** World turn and place of a bone, following its parents. */
  world(b, q = Q(), at = V()) {
    q.identity();
    at.set(0, 0, 0);
    for (let i = b; i >= 0; i = this.bones[i][0]) {
      const [, x, y, z] = this.bones[i];
      at.applyQuaternion(this.q[i]).add(this.t[i]).add(new THREE.Vector3(x, y, z));
      q.premultiply(this.q[i]);
    }
    return { q, at };
  }
  /** Where this person stands: the crew of a machine stands behind it, a rider sits high. */
  ground(o) {
    const at = V();
    for (let i = o; i >= 0; i = this.bones[i][0]) at.add(new THREE.Vector3(...this.bones[i].slice(1)));
    at.y -= SIZE.hip;
    return at;
  }
}

// ---- small timing helpers ----
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
/** Key frames: [[time, value], ...] with smooth steps between them. */
const keys = (t, list) => {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) {
    if (t <= list[i][0]) return lerp(list[i - 1][1], list[i][1], ease((t - list[i - 1][0]) / (list[i][0] - list[i - 1][0])));
  }
  return list.at(-1)[1];
};
/** Key poses: [[time, { name: number }], ...]. Names a pose leaves out keep the value of `base`. */
const track = (t, base, list) => {
  const out = { ...base };
  const names = new Set(list.flatMap(([, v]) => Object.keys(v)));
  for (const n of names) out[n] = keys(t, list.map(([at, v]) => [at, v[n] ?? base[n] ?? 0]));
  return out;
};

// ---- limbs that reach for a point ----
/**
 * Bends a two-part limb so that its end lands on `goal`. `hint` says where the elbow or knee points.
 * `side` is -1 for arms, whose elbows bend backwards, and 1 for knees.
 */
function limb(p, up, low, a, b, goal, hint, side) {
  const parent = p.world(p.bones[up][0]);
  const root = new THREE.Vector3(...p.bones[up].slice(1)).applyQuaternion(parent.q).add(parent.at);
  const dir = goal.clone().sub(root);
  const d = Math.min(a + b - 0.002, Math.max(Math.abs(a - b) + 0.06, dir.length()));
  dir.normalize();
  const bend = hint.clone().addScaledVector(dir, -hint.dot(dir));
  if (bend.lengthSq() < 1e-6) bend.set(0, 0, side).addScaledVector(dir, -side * dir.z);
  bend.normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const joint = dir.clone().multiplyScalar(a * cos).addScaledVector(bend, a * Math.sqrt(Math.max(0, 1 - cos * cos)));
  const end = dir.clone().multiplyScalar(d).sub(joint);
  const hinge = side < 0 ? dir.clone().cross(bend).normalize() : bend.clone().cross(dir).normalize();
  const turn = (along) => {
    const y = along.clone().normalize().negate();
    const m = new THREE.Matrix4().makeBasis(hinge, y, hinge.clone().cross(y));
    return Q().setFromRotationMatrix(m);
  };
  const upper = turn(joint);
  const lower = turn(end);
  p.q[up].copy(parent.q.clone().invert().multiply(upper));
  p.q[low].copy(upper.clone().invert().multiply(lower));
  return lower;
}
/** Puts a hand somewhere (metres, from where the person stands). `hold` is the turn of the thing in it. */
function hand(p, o, left, x, y, z, hold = null, elbow = null) {
  const s = left ? 1 : -1;
  const goal = p.ground(o).add(new THREE.Vector3(x, y, z));
  const fore = limb(p, o + (left ? H.armL : H.armR), o + (left ? H.foreL : H.foreR), SIZE.upperArm, SIZE.foreArm, goal, elbow ?? new THREE.Vector3(s * 0.28, -0.7, -0.9), -1);
  if (hold) p.q[o + (left ? H.off : H.hand)].copy(fore.invert().multiply(hold));
}
/** x, z: where the ankle is; up: how high the heel is; tip: toes down (+) or up (-); out: toes outward. */
function foot(p, o, left, { x = 0.12, z = 0, up = 0, tip = 0, out = 0.18 } = {}) {
  const s = left ? 1 : -1;
  const goal = p.ground(o).add(new THREE.Vector3(s * x, SIZE.ankle + up, z));
  const low = limb(p, o + (left ? H.legL : H.legR), o + (left ? H.shinL : H.shinR), SIZE.thigh, SIZE.shin, goal, new THREE.Vector3(s * out * 0.8, 0.1, 1), 1);
  p.q[o + (left ? H.footL : H.footR)].copy(low.invert().multiply(Q().setFromEuler(euler.set(tip, s * out, 0, "YXZ"))));
  euler.order = "XYZ";
}
/** Turn of a weapon: pitch 0 points up, PI/2 forward; yaw swings it to the left (+) or right (-). */
const heading = (pitch, yaw = 0, roll = 0) =>
  Q().setFromAxisAngle(Y, yaw).multiply(Q().setFromAxisAngle(X, pitch)).multiply(Q().setFromAxisAngle(Y, roll));

/**
 * The whole upper body from a handful of numbers:
 *   lean, twist, side   the back        look, nod   the head       low, fwd  hips down and forward
 *   x, y, z             the right hand  pitch, yaw, roll           what it holds
 *   two                 the left hand holds the same thing, this far along it (0: it does not)
 *   lx, ly, lz          the left hand otherwise; lp, lyaw, lr: the turn of what it holds
 */
function hold(p, o, v) {
  p.move(o + H.hips, 0, -(v.low ?? 0.015), v.fwd ?? 0);
  p.set(o + H.torso, v.lean ?? 0.03, v.twist ?? 0, v.side ?? 0);
  p.set(o + H.head, (v.nod ?? 0) - (v.lean ?? 0.03) * 0.7, -(v.twist ?? 0) * 0.8 + (v.look ?? 0), -(v.side ?? 0));
  const held = heading(v.pitch ?? 0, v.yaw ?? 0, v.roll ?? 0);
  hand(p, o, false, v.x ?? -0.26, v.y ?? 0.88, v.z ?? 0.05, held, v.wing ? new THREE.Vector3(-1, -0.2 + v.wing * 0.2, -0.5) : null);
  if (v.two) {
    // measured from where the right hand really is, in case the arm was too short
    const at = p.world(o + H.hand).at.sub(p.ground(o)).add(new THREE.Vector3(0, v.two, 0).applyQuaternion(held));
    hand(p, o, true, at.x, at.y, at.z, held);
  } else hand(p, o, true, v.lx ?? 0.26, v.ly ?? 0.88, v.lz ?? 0.05, heading(v.lp ?? 0, v.lyaw ?? 0, v.lr ?? 0));
}
const stance = (p, o, k = 0.12, wide = 0.12) => {
  foot(p, o, true, { x: wide, z: k, out: 0.12 });
  foot(p, o, false, { x: wide, z: -k, out: 0.45 });
};

// ---- how each weapon is carried and used. t runs 0..1, and the blow or shot lands at t = 0 ----
/** Where the left hand is when it has its own job. */
const offhand = (m) => {
  if (!m.shield) return { lx: 0.26, ly: 0.89, lz: 0.08, lp: 0.3 };
  const big = BIG.has(m.shield);
  return big ? { lx: 0.15, ly: 1.02, lz: 0.4, lyaw: -0.1 } : { lx: 0.2, ly: 1.14, lz: 0.36, lyaw: 0.15 };
};
const BIG = new Set(["kite-large", "tower", "pavise"]);

const CARRY = {
  slash: (m) => ({ x: -0.29, y: 1.0, z: 0.22, pitch: 0.55, yaw: 0.1, ...offhand(m) }),
  spear: (m) => ({ x: -0.32, y: 1.12, z: 0.16, pitch: 0.16, ...offhand(m) }),
  polearm: () => ({ x: -0.29, y: 0.98, z: 0.24, pitch: 0.05, yaw: 0, two: 0.32 }),
  maul: () => ({ x: -0.2, y: 1.18, z: 0.2, pitch: -0.75, yaw: 0.25, two: -0.27 }),
  bow: () => ({ x: -0.26, y: 0.88, z: 0.05, lx: 0.24, ly: 1.0, lz: 0.26, lp: 0.45, lyaw: 0.2 }),
  crossbow: () => ({ x: -0.15, y: 1.08, z: 0.16, pitch: 1.15, yaw: 0.35, two: 0.34 }),
  javelin: () => ({ x: -0.33, y: 1.12, z: 0.2, pitch: 0.12, lx: 0.28, ly: 0.93, lz: 0.14 }),
  pot: () => ({ x: -0.2, y: 1.12, z: 0.3, pitch: 0, lx: 0.1, ly: 1.08, lz: 0.32 }),
  sling: () => ({ x: -0.28, y: 0.98, z: 0.12, pitch: PI, lx: 0.2, ly: 1.02, lz: 0.24 }),
  banner: () => ({ x: -0.22, y: 1.0, z: 0.28, pitch: 0.06, two: 0.34 }),
  pole: () => ({ x: -0.26, y: 1.0, z: -0.12, pitch: 1.38, yaw: 0.05, two: 0.55 }),
  ladder: () => ({ x: -0.27, y: 1.44, z: 0.36, pitch: 1.4, lx: 0.27, ly: 0.92, lz: 0.1 }),
  guard: (m) => ({ x: -0.08, y: 1.12, z: 0.33, pitch: 0.2, ...offhand(m), low: 0.05, lean: 0.12 }),
  push: () => ({ x: -0.2, y: 0.95, z: 0.44, pitch: 1.5, yaw: 1.5, lx: 0.2, ly: 0.95, lz: 0.44, lp: 1.5, lyaw: -1.5, lean: 0.42, low: 0.08 }),
  scythe: () => ({ x: -0.1, y: 0.98, z: 0.3, pitch: 2.36, yaw: 0, two: -0.42, lean: 0.18 }),
  shovel: () => ({ x: -0.12, y: 0.86, z: 0.34, pitch: 2.7, two: -0.42, lean: 0.25 }),
  poker: () => ({ x: -0.25, y: 1.02, z: 0.3, pitch: 1.75, yaw: 0.35, lx: 0.25, ly: 0.95, lz: 0.16 }),
  none: () => ({}),
};

const STRIKE = {
  // cut from over the shoulder down across the body
  slash(p, o, m, t) {
    const raised = { x: -0.32, y: 1.7, z: -0.04, pitch: -0.75, yaw: 0.35, twist: -0.45, lean: -0.08, wing: 1, fwd: -0.04 };
    const v = track(t, { ...CARRY.slash(m), wing: 0, fwd: 0, lean: 0.05, twist: 0 }, [
      [0, { x: -0.06, y: 1.22, z: 0.56, pitch: 1.55, yaw: 0.15, twist: 0.4, lean: 0.24, fwd: 0.1 }],
      [0.14, { x: 0.1, y: 0.92, z: 0.44, pitch: 2.3, yaw: 0.7, twist: 0.55, lean: 0.3, fwd: 0.1 }],
      [0.42, {}], [0.74, raised], [0.86, raised], [1, { x: -0.06, y: 1.22, z: 0.56, pitch: 1.55, yaw: 0.15, twist: 0.4, lean: 0.24, fwd: 0.1 }],
    ]);
    step(p, o, v);
  },
  spear(p, o, m, t) {
    const back = { x: -0.34, y: 1.14, z: -0.2, pitch: 1.5, twist: -0.5, lean: 0.04, wing: 1, fwd: -0.05 };
    const wide = BIG.has(m.shield); // past the edge of a big shield, not through it
    const out = { x: wide ? -0.33 : -0.15, y: 1.24, z: wide ? 0.42 : 0.56, pitch: 1.6, twist: wide ? 0.15 : 0.42, lean: 0.22, fwd: 0.12 };
    step(p, o, track(t, { ...CARRY.spear(m), wing: 0, fwd: 0, lean: 0.08 }, [[0, out], [0.1, out], [0.5, back], [0.84, back], [1, out]]));
  },
  // both hands: shoulder the shaft back, then drop the axe blade
  polearm(p, o, m, t) {
    const up = { x: -0.22, y: 1.38, z: 0.06, pitch: -0.5, yaw: 0.1, two: 0.34, twist: -0.3, lean: -0.12, fwd: -0.05 };
    const hit = { x: -0.16, y: 0.98, z: 0.26, pitch: 1.5, yaw: 0.08, two: 0.4, twist: 0.3, lean: 0.34, fwd: 0.12 };
    step(p, o, track(t, { ...CARRY.polearm(), fwd: 0, lean: 0.05 }, [[0, hit], [0.22, { ...hit, pitch: 1.75 }], [0.55, {}], [0.8, up], [0.9, up], [1, hit]]));
  },
  maul(p, o, m, t) {
    const up = { x: -0.12, y: 1.72, z: -0.02, pitch: -1.0, yaw: 0, two: -0.26, twist: -0.2, lean: -0.22, fwd: -0.06 };
    const hit = { x: -0.05, y: 0.86, z: 0.56, pitch: 1.95, yaw: 0, two: -0.28, twist: 0.1, lean: 0.5, fwd: 0.12, low: 0.12 };
    step(p, o, track(t, { ...CARRY.maul(), fwd: 0, lean: 0.03, low: 0.015 }, [[0, hit], [0.2, hit], [0.55, {}], [0.78, up], [0.9, up], [1, hit]]));
  },
  // side-on: loose, take an arrow from the quiver, nock it, draw to the jaw
  bow(p, o, m, t) {
    const long = m.weapon === "longbow";
    const aim = { lx: 0.1, ly: 1.47, lz: 0.6, lp: long ? 0.1 : 0.16, lyaw: 0, lr: long ? 0.05 : -0.15 };
    const rest = { lx: 0.16, ly: 1.2, lz: 0.48, lp: 0.5, lyaw: 0.1, lr: 0 };
    const anchor = { x: -0.02, y: 1.53, z: 0.03, pitch: PI / 2, yaw: 0.1 };
    const v = track(t, {}, [
      [0, { ...aim, ...anchor }], [0.05, { ...aim, ...anchor, x: -0.14, z: -0.1 }], [0.18, { ...aim, ...anchor, x: -0.2, y: 1.42, z: 0 }],
      [0.32, { ...rest, x: -0.24, y: 1.72, z: -0.1, pitch: -0.5, yaw: 0 }], [0.55, { ...rest, x: 0.1, y: 1.26, z: 0.34, pitch: PI / 2 - 0.25, yaw: 0.1 }],
      [0.66, { ...aim, x: 0.08, y: 1.48, z: 0.42, pitch: PI / 2, yaw: 0.05 }], [0.92, { ...aim, ...anchor }], [1, { ...aim, ...anchor }],
    ]);
    hold(p, o, { ...v, twist: -1.05, lean: 0.02, look: 0.05, low: 0.03, wing: t > 0.6 || t < 0.2 ? 1 : 0 });
    p.size(o + H.prop, t > 0.02 && t < 0.33 ? 0.001 : 1);
    foot(p, o, true, { x: 0.05, z: 0.2, out: 0.2 });
    foot(p, o, false, { x: 0.1, z: -0.2, out: 1.35 });
    if (t > 0.6) nock(p, o);
  },
  crossbow(p, o, m, t) {
    // the lever under the stock spans the bow and drops the next bolt: a short, quick pumping
    const kick = keys(t, [[0, 1], [0.12, 0]]);
    const pump = keys(t, [[0.4, 0], [0.55, 1], [0.7, 0], [0.82, 1], [0.95, 0]]);
    hold(p, o, { x: -0.13, y: 1.3 - pump * 0.1, z: 0.14 - kick * 0.05, pitch: PI / 2 - 0.02 + pump * 0.25 - kick * 0.1, two: 0.36 - pump * 0.08, twist: -0.35, lean: 0.06 + pump * 0.08, nod: 0.1, wing: 1 });
    stance(p, o, 0.17);
  },
  javelin(p, o, m, t) {
    const back = { x: -0.34, y: 1.62, z: -0.34, pitch: 1.35, twist: -0.75, lean: -0.14, lx: 0.2, ly: 1.5, lz: 0.48, wing: 1, fwd: -0.08 };
    const out = { x: -0.14, y: 1.6, z: 0.52, pitch: 1.6, twist: 0.55, lean: 0.28, lx: 0.3, ly: 1.0, lz: -0.05, fwd: 0.14 };
    const v = track(t, { ...CARRY.javelin(), wing: 0, fwd: 0, lean: 0.03 }, [[0, out], [0.14, { ...out, y: 1.15, z: 0.45 }], [0.34, { x: -0.18, y: 1.55, z: -0.12, pitch: 0.2 }], [0.55, {}], [0.8, back], [0.92, back], [1, out]]);
    step(p, o, v);
    p.size(o + H.prop, t > 0.01 && t < 0.36 ? 0.001 : 1);
  },
  pot(p, o, m, t) {
    STRIKE.javelin(p, o, m, t);
  },
  sling(p, o, m, t) {
    // two turns overhead, then let go
    const load = { x: -0.02, y: 1.12, z: 0.32, pitch: 2.4, lx: 0.1, ly: 1.02, lz: 0.4, twist: 0.1 };
    const over = { x: -0.24, y: 1.86, z: 0.06, pitch: PI / 2, twist: -0.3, lean: -0.05, lx: 0.22, ly: 1.35, lz: 0.42 };
    const out = { x: -0.12, y: 1.5, z: 0.55, pitch: 1.7, twist: 0.5, lean: 0.25, fwd: 0.1, lx: 0.3, ly: 1.05, lz: 0 };
    const v = track(t, { ...CARRY.sling(), fwd: 0, lean: 0.03 }, [[0, out], [0.12, { ...out, y: 1.1, pitch: 2.6 }], [0.28, load], [0.4, load], [0.5, over], [0.95, over], [1, out]]);
    if (t > 0.45 && t < 0.99) v.yaw = ((t - 0.99) / 0.54) * PI * 4;
    step(p, o, v);
  },
  banner(p, o, m, t) {
    const k = keys(t, [[0, 1], [0.35, 0], [0.8, -0.4], [1, 1]]);
    step(p, o, { ...CARRY.banner(), pitch: 0.07 + 0.4 * Math.max(0, k), lean: 0.08 + 0.14 * k, twist: 0.2 * k, fwd: 0.1 * k });
  },
  pole(p, o, m, t) {
    const k = keys(t, [[0, 1], [0.12, 1], [0.55, 0], [0.84, 0], [1, 1]]);
    step(p, o, { ...CARRY.pole(), y: 1.05, z: lerp(-0.3, 0.12, k), pitch: 1.52, twist: lerp(-0.55, 0.2, k), lean: 0.05 + 0.18 * k, fwd: 0.12 * k });
  },
  ladder(p, o, m, t) {
    const k = keys(t, [[0, 1], [0.5, 0], [0.8, 0], [1, 1]]);
    step(p, o, { ...CARRY.ladder(), lx: 0.12, ly: 1.2, lz: lerp(0.25, 0.58, k), lp: 1.5, twist: lerp(0.15, -0.35, k), lean: 0.04 + 0.1 * k, fwd: 0.08 * k });
  },
  guard(p, o, m, t) {
    const k = keys(t, [[0, 0], [0.18, 1], [1, 0]]);
    const v = CARRY.guard(m);
    hold(p, o, { ...v, lz: v.lz - 0.1 * k, z: v.z - 0.1 * k, lean: 0.12 - 0.16 * k, low: 0.05 + 0.05 * k, fwd: -0.05 * k });
    stance(p, o, 0.2, 0.14);
  },
  push(p, o, m, t) {
    const k = keys(t, [[0, 1], [0.5, 0], [1, 1]]);
    hold(p, o, { ...CARRY.push(), lean: 0.42 + 0.1 * k, fwd: 0.05 * k, low: 0.1 });
    foot(p, o, true, { x: 0.1, z: 0.02 });
    foot(p, o, false, { x: 0.12, z: -0.42, up: 0.07, tip: 0.5 });
  },
  scythe(p, o, m, t) {
    // the mower turns from the hips; the blade runs from right to left, just above the ground
    const s = keys(t, [[0, 0.9], [0.1, 0.9], [0.55, -0.8], [0.68, -0.8], [1, 0.9]]);
    hold(p, o, { ...CARRY.scythe(), x: -0.1 + 0.16 * s, z: 0.33 - 0.04 * Math.abs(s), yaw: s * 0.7, twist: s * 0.55, lean: 0.2, nod: 0.25, low: 0.05 });
    foot(p, o, true, { x: 0.18, z: 0.12, out: 0.25 });
    foot(p, o, false, { x: 0.18, z: -0.1, out: 0.35 });
  },
  shovel(p, o, m, t) {
    const v = track(t, { ...CARRY.shovel(), twist: 0, nod: 0.2, low: 0.06 }, [
      [0, { y: 0.7, z: 0.36, pitch: 2.75, lean: 0.55, low: 0.12 }], [0.2, { y: 0.68, z: 0.38, pitch: 2.7, lean: 0.55, low: 0.12 }],
      [0.45, { y: 0.92, z: 0.38, pitch: 2.0, lean: 0.25 }], [0.62, { x: -0.02, y: 1.0, z: 0.36, pitch: 1.75, yaw: -0.8, twist: -0.6, lean: 0.12 }],
      [0.8, {}], [1, { y: 0.7, z: 0.36, pitch: 2.75, lean: 0.55, low: 0.12 }],
    ]);
    hold(p, o, v);
    stance(p, o, 0.16, 0.13);
  },
  poker(p, o, m, t) {
    const k = Math.sin(t * PI * 2);
    hold(p, o, { ...CARRY.poker(), z: 0.3 + 0.06 * k, yaw: 0.35 + 0.15 * k, lean: 0.12, nod: 0.2 });
    stance(p, o);
  },
  none(p, o) {
    hold(p, o, {});
    stance(p, o, 0.05);
  },
};
/** An upper body with the feet of a fighter: the front foot steps in with the blow. */
function step(p, o, v) {
  const k = Math.max(0, Math.min(1, (v.fwd ?? 0) / 0.12));
  hold(p, o, { ...v, low: (v.low ?? 0.02) + 0.03 + 0.05 * k });
  foot(p, o, true, { x: 0.11, z: 0.14 + 0.16 * k, out: 0.1 });
  foot(p, o, false, { x: 0.13, z: -0.2, up: 0.05 * k, tip: 0.35 * k, out: 0.5 });
}
/** Pulls the middle of the bowstring to the right hand. */
function nock(p, o) {
  const bow = p.world(o + H.off);
  const at = p.world(o + H.hand).at.sub(bow.at).applyQuaternion(bow.q.invert());
  p.move(o + H.string, at.x, at.y, Math.min(0, at.z + SIZE.brace));
}

export const STYLE = Object.freeze({
  scythe: "scythe", shortbow: "bow", longbow: "bow", repeater: "crossbow", javelin: "javelin", sling: "sling", spear: "spear",
  lance: "spear", halberd: "polearm", maul: "maul", axe: "slash", beardaxe: "slash", dagger: "slash", sword: "slash", mace: "slash", pick: "slash",
  torch: "slash", banner: "banner", pole: "pole", ladder: "ladder", poker: "poker", shovel: "shovel", firepot: "pot",
  none: "none",
});
const styleOf = (m) => (m.weapon === "none" && m.shield ? "guard" : STYLE[m.weapon] ?? "slash");
const carry = (m) => CARRY[styleOf(m)](m);

// ---- whole-body clips ----
/** One walking or running cycle. Feet on the ground move back exactly as fast as the body moves on. */
// Metres per cycle. Machines: one turn of the wheels, in which their crew walks two short cycles.
export const STRIDE = Object.freeze({ walk: 1.3, run: 2.2, horse: 3.4, wagon: 2.2, ram: 1.9 });
function legs(p, o, t, run, length = STRIDE[run ? "run" : "walk"]) {
  const duty = run ? 0.34 : 0.6; // share of the cycle that a foot is on the ground
  const reach = (length * duty) / 2;
  const one = (left, ph) => {
    const k = (((t + ph) % 1) + 1) % 1;
    if (k < duty) {
      const s = k / duty;
      const off = Math.max(0, (s - 0.6) / 0.4); // the heel leaves the ground first
      foot(p, o, left, { x: 0.075, z: lerp(reach, -reach, s) + off * 0.04, up: off * off * 0.09, tip: off * 0.55 - Math.max(0, 0.15 - s) * 1.6, out: 0.1 });
    } else {
      const s = (k - duty) / (1 - duty);
      const lift = Math.sin(Math.pow(s, 0.75) * PI);
      foot(p, o, left, { x: 0.075, z: lerp(-reach, reach, ease(s)), up: lift * (run ? 0.34 : 0.13) + (1 - s) * 0.09, tip: lerp(run ? 1.1 : 0.7, -0.24, s), out: 0.08 });
    }
  };
  one(true, 0);
  one(false, 0.5);
}
function person(p, o, m, clip, t, extra) {
  const style = styleOf(m);
  const a = t * PI * 2;
  switch (clip) {
    case "idle": {
      if (style === "scythe" || style === "shovel" || style === "poker") return STRIKE[style](p, o, m, t);
      const v = carry(m);
      const breath = Math.sin(a) * 0.008;
      hold(p, o, { ...v, y: (v.y ?? 0.9) + breath, ly: (v.ly ?? 0.9) + breath, lean: (v.lean ?? 0.02) + breath, twist: (v.twist ?? 0) + Math.sin(a) * 0.02, look: Math.sin(a + 1) * 0.14 });
      if (style === "bow") p.size(o + H.prop, 0.001);
      stance(p, o, style === "guard" ? 0.18 : 0.08);
      break;
    }
    case "move": {
      const run = m.gait === "run";
      const v = carry(m);
      const sway = Math.sin(a + 0.6); // shoulders turn against the hips
      const bob = Math.cos(a * 2) * (run ? 0.035 : 0.016);
      const free = !m.shield && !v.two && style !== "push" && style !== "guard";
      const swing = free ? sway * (run ? 0.26 : 0.15) : 0;
      const bent = run ? 0.22 : 0;
      hold(p, o, {
        ...v, low: (v.low ?? 0) + (run ? 0.075 : 0.045) - bob, lean: (v.lean ?? 0.05) + (run ? 0.2 : 0.03), twist: (v.twist ?? 0) - sway * (run ? 0.2 : 0.1),
        y: (v.y ?? 0.9) + bob * 0.6 + (style === "none" ? bent : 0), z: (v.z ?? 0.08) - (style === "none" ? swing : sway * 0.03),
        ly: (v.ly ?? 0.9) + (free ? bent : bob * 0.6), lz: (v.lz ?? 0.08) + swing, side: Math.sin(a) * 0.02,
      });
      p.relax(o + H.back, 1, 0.08 + Math.sin(a * 2) * 0.06);
      legs(p, o, t, run);
      break;
    }
    case "attack":
      STRIKE[style](p, o, m, t);
      break;
    case "hit": {
      const v = carry(m);
      const k = Math.sin(t * PI);
      hold(p, o, { ...v, lean: (v.lean ?? 0.03) - 0.28 * k, twist: 0.22 * k, nod: -0.15 * k, low: 0.02 + 0.05 * k, fwd: -0.08 * k });
      foot(p, o, true, { x: 0.12, z: 0.1 });
      foot(p, o, false, { x: 0.13, z: -0.12 - 0.14 * k, out: 0.4 });
      break;
    }
    case "death": {
      // the knees give way, then the body falls back and the limbs go loose
      hold(p, o, { ...carry(m), lean: 0.05 });
      if (style === "bow") p.size(o + H.prop, 0.001);
      const give = keys(t, [[0, 0], [0.4, 1], [1, 1]]);
      const fall = keys(t, [[0, 0], [0.22, 0.06], [0.72, 1], [0.82, 0.96], [1, 1]]);
      const side = extra?.fallSide ?? 1;
      stance(p, o, 0.08);
      const flat = -1.5 * fall;
      p.set(o + H.hips, flat, 0.4 * fall * side, 0.08 * fall * side);
      p.t[o + H.hips].set(0, -0.3 * give * (1 - fall) - (SIZE.hip - 0.13) * fall, -0.3 * fall);
      p.relax(o + H.legL, give, -0.75 * (1 - fall * 0.6), 0, 0.12).relax(o + H.shinL, give, 1.4 * (1 - fall * 0.62)).relax(o + H.footL, give, 0.35);
      p.relax(o + H.legR, give, -0.35 * (1 - fall * 0.7), 0, -0.25).relax(o + H.shinR, give, 1.2 * (1 - fall * 0.85)).relax(o + H.footR, give, 0.45);
      p.relax(o + H.armL, fall, 0.1, 0, 1.05).relax(o + H.foreL, fall, -0.35).relax(o + H.armR, fall, -0.25, 0, -1.25).relax(o + H.foreR, fall, -0.55);
      p.relax(o + H.torso, fall, 0.06, 0, 0.05 * side).relax(o + H.head, fall, -0.1, 0.55 * side);
      // what the hands let go of ends up flat on the ground
      const drop = (at, yaw, shield) => {
        const fore = p.world(p.bones[o + at][0]).q.invert();
        p.q[o + at].slerp(fore.multiply(heading(shield ? -PI / 2 : PI / 2, shield ? 0 : yaw)), fall);
      };
      drop(H.hand, -0.7, false);
      drop(H.off, 1.1, !!m.shield);
      break;
    }
    case "special":
      if (m.weapon === "pole") vault(p, o, t);
      else if (m.head === "miner") crawl(p, o, t);
      else {
        // A shout with the weapon raised: calling troops, or going into a rage.
        const k = Math.sin(Math.min(1, t * 1.15) * PI);
        const v = carry(m);
        hold(p, o, { ...v, x: lerp(v.x, -0.34, k), y: lerp(v.y, 1.92, k), z: lerp(v.z, 0.1, k), pitch: lerp(v.pitch, 0.1, k), lean: 0.03 - 0.12 * k, nod: -0.25 * k, wing: k });
        stance(p, o, 0.12, 0.15);
      }
  }
}
/** The pole is planted ahead; the body swings up over it, feet first, and drops on the far side. */
function vault(p, o, t) {
  const up = Math.sin(t * PI);
  p.move(o + H.hips, 0, 1.35 * up, 0).set(o + H.hips, lerp(0.35, -0.7, ease(t)) * Math.min(1, up * 1.6), 0, -0.55 * up);
  p.set(o + H.torso, 0.25 * up).set(o + H.head, 0.1);
  const pitch = lerp(0.95, -0.95, t);
  const plant = new THREE.Vector3(-0.15, 0, lerp(1.2, -1.2, t));
  const grip = lerp(1.7, 1.75, up);
  const at = new THREE.Vector3(0, grip, 0).applyQuaternion(heading(-pitch)).add(plant);
  hand(p, o, false, at.x, at.y, at.z, heading(-pitch));
  const real = p.world(o + H.hand).at.sub(p.ground(o)).add(new THREE.Vector3(0, 0.4, 0).applyQuaternion(heading(-pitch)));
  hand(p, o, true, real.x, real.y, real.z, heading(-pitch));
  p.move(o + H.prop, 0, -0.55, 0); // held higher up, so that its end stands on the ground
  p.set(o + H.legL, lerp(-0.5, -1.5, up), 0, 0.1).set(o + H.legR, lerp(0.3, -1.2, up), 0, -0.05).set(o + H.shinL, 0.9 * up + 0.2).set(o + H.shinR, 0.6 * up + 0.3);
  p.set(o + H.footL, 0.4 * up).set(o + H.footR, 0.4 * up);
}
function crawl(p, o, t) {
  const a = t * PI * 2;
  p.set(o + H.hips, 1.2).move(o + H.hips, 0, -0.72, 0).set(o + H.head, -0.7);
  p.set(o + H.armR, -2.5 + Math.sin(a) * 0.45).set(o + H.armL, -2.5 - Math.sin(a) * 0.45).set(o + H.foreR, -0.5).set(o + H.foreL, -0.5);
  p.set(o + H.legL, -0.4 + Math.sin(a) * 0.45).set(o + H.legR, -0.4 - Math.sin(a) * 0.45).set(o + H.shinL, 0.7).set(o + H.shinR, 0.7);
}

function rider(p, m, clip, t) {
  const a = t * PI * 2;
  const b = HORSE;
  const gallop = clip === "move";
  // A canter: hind leg, the other hind with its opposite fore, then the leading fore; body rocks with it.
  const leg = (up, low, ph, hind) => {
    const k = (((t + ph) % 1) + 1) % 1;
    const swing = k < 0.45 ? lerp(-0.55, 0.6, k / 0.45) : lerp(0.6, -0.55, ease((k - 0.45) / 0.55));
    const fold = k < 0.45 ? 0.05 : Math.sin(((k - 0.45) / 0.55) * PI);
    p.set(up, swing + (hind ? 0.08 : -0.05) - (hind ? 0 : fold * 0.35)).set(low, hind ? -0.12 + fold * 0.95 : fold * 1.45);
  };
  p.set(b.tail, 0.25 + Math.sin(a) * 0.08);
  if (gallop) {
    leg(b.bl, b.bl2, 0.0, true);
    leg(b.br, b.br2, 0.86, true);
    leg(b.fl, b.fl2, 0.62, false);
    leg(b.fr, b.fr2, 0.48, false);
    p.move(b.body, 0, Math.sin(a) * 0.06, 0).set(b.body, Math.cos(a) * 0.07).set(b.neck, -Math.cos(a) * 0.1 + 0.12).set(b.tail, 0.75 + Math.sin(a) * 0.15);
  } else if (clip === "idle" || clip === "attack") {
    p.set(b.neck, Math.sin(a) * 0.05);
    p.set(b.br, -0.12).set(b.br2, 0.18);
    if (clip === "attack") p.set(b.fl, -0.35 + Math.sin(a) * 0.25).set(b.fl2, 0.5 + Math.sin(a) * 0.3).set(b.neck, 0.15 + Math.sin(a) * 0.08);
  } else if (clip === "hit") p.set(b.neck, -0.25 * Math.sin(t * PI));
  // the lance is couched under the arm for the charge
  const jab = clip === "attack" ? keys(t, [[0, 1], [0.12, 1], [0.55, 0], [0.84, 0], [1, 1]]) : 0;
  const low = gallop || clip === "attack";
  hold(p, 0, {
    x: -0.27, y: 1.2, z: low ? lerp(0.0, 0.32, jab) : 0.16, pitch: low ? 1.5 : 0.3, yaw: low ? 0.06 : 0, wing: low ? 1 : 0,
    lx: 0.22, ly: 1.12, lz: 0.32, lyaw: 0.35, lean: gallop ? 0.2 : 0.04 + jab * 0.15, twist: jab * 0.2, low: 0,
  });
  for (const left of [true, false]) {
    const s = left ? 1 : -1;
    const seat = p.world(H.hips).at.sub(p.ground(0));
    const low2 = limb(p, left ? H.legL : H.legR, left ? H.shinL : H.shinR, SIZE.thigh, SIZE.shin, p.ground(0).add(new THREE.Vector3(s * 0.33, seat.y - 0.66, seat.z + 0.24)), new THREE.Vector3(s * 0.6, 0.2, 1), 1);
    p.q[left ? H.footL : H.footR].copy(low2.invert().multiply(Q().setFromEuler(euler.set(-0.15, s * 0.15, 0))));
  }
  if (clip === "hit") p.add(H.torso, -0.3 * Math.sin(t * PI));
  if (clip === "death") {
    const f = keys(t, [[0, 0], [0.15, 0], [0.8, 1], [1, 1]]);
    p.set(b.body, 0, 0, 1.45 * f).move(b.body, 0, -0.86 * f, 0);
    p.set(b.fl, -0.6 * f).set(b.fr, 0.3 * f).set(b.bl, 0.5 * f).set(b.br, -0.3 * f).set(b.fl2, 0.8 * f).set(b.bl2, 0.6 * f).set(b.neck, 0.4 * f);
    p.relax(H.armL, f, 0, 0, 0.9).relax(H.armR, f, -0.4, 0, -1.2).add(H.torso, -0.4 * f);
  }
}

/** Machines: bones are numbered from `k`. */
function machine(p, m, clip, t, k, humans) {
  const a = t * PI * 2;
  const wreck = clip === "death" ? keys(t, [[0, 0], [0.7, 1], [1, 1]]) : 0;
  const nobody = { weapon: "none" };
  if (m.body === "ballista") {
    const wind = clip === "attack" ? keys(t, [[0, 0], [0.25, 0], [0.9, 1], [1, 1]]) : 1;
    if (clip === "attack" || clip === "idle") crank(p, clip === "attack" && t > 0.22 && t < 0.92 ? a * 5 : 0.6, 0.86, 0.5, 0.19);
    else person(p, 0, nobody, clip, t);
    p.set(k + 1, 0, lerp(0.1, 0.55, wind), 0).set(k + 2, 0, lerp(-0.1, -0.55, wind), 0);
    p.move(k + 3, 0, 0, lerp(0.35, -0.3, wind)).size(k + 3, clip === "attack" && t < 0.5 ? 0.001 : 1);
    p.set(k, wreck * 0.3, 0, wreck * 0.5).move(k, 0, -wreck * 0.25, 0);
  } else if (m.body === "catapult") {
    const down = clip === "attack" ? keys(t, [[0, 0], [0.18, 0.05], [0.8, 1], [1, 1]]) : 1;
    if (clip === "attack" || clip === "idle") crank(p, clip === "attack" && t > 0.15 && t < 0.85 ? a * 5 : 0.6, 0.72, 0.46, 0.22);
    else person(p, 0, nobody, clip, t);
    p.set(k + 1, lerp(0.35, -1.25, down)).size(k + 2, clip === "attack" && t < 0.55 ? 0.001 : 1);
    p.set(k, wreck * 0.2, 0, wreck * -0.45).move(k, 0, -wreck * 0.2, 0);
  } else if (m.body === "caltrops") {
    if (clip === "idle") {
      // bent forward, scattering from the sack
      const s = Math.sin(a * 2);
      hold(p, 0, { lean: 0.55, twist: s * 0.2, x: -0.3 - s * 0.12, y: 0.78 + Math.abs(s) * 0.1, z: 0.5, lx: 0.24, ly: 0.86, lz: 0.26, nod: 0.2, low: 0.06 });
      stance(p, 0, 0.15);
    } else person(p, 0, nobody, clip, t);
  } else {
    // wagon and ram: pushed by their crew
    const roll = clip === "move" ? a : 0;
    for (let n = 0; n < humans; n++) pusher(p, n * HUMAN, clip, clip === "move" || clip === "idle" ? (t + n * 0.2) % 1 : t, STRIDE[m.body] / 2);
    p.set(k + 1, roll).set(k + 2, roll);
    if (m.body === "ram") {
      const swing = clip === "attack" ? keys(t, [[0, 1], [0.15, 0.6], [0.75, -1], [0.88, -1], [1, 1]]) : clip === "move" ? Math.sin(a) * 0.12 : 0;
      p.move(k + 3, 0, -Math.abs(swing) * 0.03, swing * 0.42);
    } else {
      p.set(k + 3, clip === "attack" || clip === "move" ? a : 0);
      if (clip === "attack") p.move(k, 0, Math.abs(Math.sin(a)) * 0.04, Math.sin(a) * 0.08);
    }
    if (clip === "move") p.add(k, Math.sin(a * 2) * 0.012, 0, Math.sin(a) * 0.012);
    if (clip === "hit") p.set(k, 0, 0, Math.sin(t * PI) * 0.05);
    p.add(k, 0, 0, wreck * 0.28).move(k, 0, -wreck * 0.3, 0).set(k + 1, roll, 0, wreck * 0.9).set(k + 2, roll, 0, -wreck * 0.6);
  }
}
/** Both hands on the bars of a winch that turns around a point in front of the crewman. */
function crank(p, turn, y, z, wide) {
  const r = 0.13;
  const arm = (s, ph) => ({ y: y + Math.cos(turn + ph) * r, z: z + Math.sin(turn + ph) * r, x: s * wide });
  const R = arm(-1, 0);
  const L = arm(1, PI);
  hold(p, 0, { x: R.x, y: R.y, z: R.z, yaw: 1.5, pitch: 1.5, lx: L.x, ly: L.y, lz: L.z, lp: 1.5, lyaw: -1.5, lean: 0.3 + Math.cos(turn) * 0.05, twist: Math.sin(turn) * 0.1, nod: 0.15, low: 0.05 });
  stance(p, 0, 0.16, 0.13);
}
function pusher(p, o, clip, t, length) {
  const m = { weapon: "none" };
  if (clip === "death") return person(p, o, m, clip, t, { fallSide: o ? -1 : 1 });
  if (clip === "attack") return STRIKE.push(p, o, m, t);
  hold(p, o, { ...CARRY.push(), low: 0.09 + Math.cos(t * PI * 8) * 0.012 });
  if (clip === "move") legs(p, o, (t * 2) % 1, false, length);
  else {
    foot(p, o, true, { x: 0.1, z: 0.05 });
    foot(p, o, false, { x: 0.12, z: -0.36, up: 0.05, tip: 0.35 });
  }
}

export function poseModel(p, model, rig, clip, t) {
  p.clear();
  if (model.body === "horse") rider(p, model, clip, t);
  else if (rig.machine < rig.bones.length) machine(p, model, clip, t, rig.machine, rig.humans);
  else person(p, 0, model, clip, t);
}

/** Works out every clip of every model. rows: [{ model, rig }]. */
export function bakeAnimations(entries) {
  let texels = 0;
  const frames = Object.values(CLIPS).reduce((a, b) => a + b, 0);
  for (const e of entries) {
    e.base = texels;
    e.stride = e.rig.bones.length * 3;
    texels += e.stride * frames;
  }
  const width = 1024;
  const height = Math.ceil(texels / width);
  const data = new Float32Array(width * height * 4);
  const world = Array.from({ length: Math.max(...entries.map((e) => e.rig.bones.length)) }, () => new THREE.Matrix4());
  const local = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  for (const e of entries) {
    const pose = new Pose(e.rig.bones);
    e.clips = {};
    let frame = 0;
    for (const [clip, count] of Object.entries(CLIPS)) {
      e.clips[clip] = { start: frame, count };
      const loops = clip === "idle" || clip === "move" || clip === "attack";
      for (let f = 0; f < count; f++, frame++) {
        poseModel(pose, e.model, e.rig, clip, loops ? f / count : f / (count - 1));
        let o = (e.base + frame * e.stride) * 4;
        e.rig.bones.forEach(([parent, x, y, z], b) => {
          local.compose(pos.set(x, y, z).add(pose.t[b]), pose.q[b], scale.setScalar(pose.s[b]));
          e.rig.order ??= order(e.rig.bones);
          world[b].copy(local);
        });
        for (const b of e.rig.order) {
          const parent = e.rig.bones[b][0];
          if (parent >= 0) world[b].premultiply(world[parent]);
        }
        for (let b = 0; b < e.rig.bones.length; b++) {
          const m = world[b].elements;
          for (let r = 0; r < 3; r++) {
            data[o++] = m[r];
            data[o++] = m[4 + r];
            data[o++] = m[8 + r];
            data[o++] = m[12 + r];
          }
        }
      }
    }
  }
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}
/** Parents before children, even when a rider hangs on a later-numbered horse. */
function order(bones) {
  const done = new Set();
  const out = [];
  while (out.length < bones.length) {
    bones.forEach(([p], b) => {
      if (!done.has(b) && (p < 0 || done.has(p))) done.add(b), out.push(b);
    });
  }
  return out;
}
