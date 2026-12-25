// Skeletons and hand-written animation. Every clip is worked out once at start-up and stored as
// bone matrices in one texture, so the graphics card can animate hundreds of troops by itself.
import * as THREE from "three";

const PI = Math.PI;
export const CLIPS = Object.freeze({ idle: 12, move: 16, attack: 20, hit: 6, death: 14, special: 14 });

// Bone numbers of a human. A second human in a crew starts at a later number.
export const H = Object.freeze({
  hips: 0, torso: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6,
  legL: 7, shinL: 8, legR: 9, shinR: 10, hand: 11, off: 12, back: 13,
});
const HUMAN = 14;
const HUMAN_BONES = [
  [-1, 0, 0.93, 0], [0, 0, 0.05, 0], [1, 0, 0.55, 0.01], [1, 0.205, 0.45, 0], [3, 0, -0.29, 0], [1, -0.205, 0.45, 0], [5, 0, -0.29, 0],
  [0, 0.095, -0.02, 0], [7, 0, -0.44, 0], [0, -0.095, -0.02, 0], [9, 0, -0.44, 0], [6, 0, -0.27, 0.02], [4, 0, -0.27, 0.02], [1, 0, 0.4, -0.13],
];
export const HORSE = Object.freeze({ body: 14, neck: 15, fl: 16, fl2: 17, fr: 18, fr2: 19, bl: 20, bl2: 21, br: 22, br2: 23, tail: 24 });
const HORSE_BONES = [
  [-1, 0, 1.12, 0], [14, 0, 0.18, 0.62], [14, 0.17, -0.12, 0.5], [16, 0, -0.48, 0], [14, -0.17, -0.12, 0.5], [18, 0, -0.48, 0],
  [14, 0.18, -0.08, -0.55], [20, 0, -0.5, 0], [14, -0.18, -0.08, -0.55], [22, 0, -0.5, 0], [14, 0, 0.12, -0.78],
];

/** humans: how many people; machine: [[parent, x, y, z], ...] extra moving parts (absolute parents). */
export function makeRig({ humans = 1, horse = false, machine = [], stand = [] }) {
  const bones = [];
  for (let h = 0; h < humans; h++) {
    for (const [p, x, y, z] of HUMAN_BONES) {
      const at = p < 0 ? stand[h] ?? [0, 0, 0] : [0, 0, 0];
      bones.push([p < 0 ? -1 : p + h * HUMAN, x + at[0], y + at[1], z + at[2]]);
    }
  }
  if (horse) {
    bones.push(...HORSE_BONES);
    bones[0] = [HORSE.body, 0, 0.36, 0.02];
  }
  const first = bones.length;
  for (const [p, x, y, z] of machine) bones.push([p < 0 ? -1 : p + first, x, y, z]);
  return { bones, machine: first, humans };
}

class Pose {
  constructor(n) {
    this.v = Array.from({ length: n }, () => [0, 0, 0, 0, 0, 0, 1]);
  }
  clear() {
    for (const b of this.v) (b.fill(0), (b[6] = 1));
  }
  /** Sets rotation, and optionally adds movement and scale. */
  set(b, rx = 0, ry = 0, rz = 0) {
    const p = this.v[b];
    p[0] = rx;
    p[1] = ry;
    p[2] = rz;
    return this;
  }
  add(b, rx = 0, ry = 0, rz = 0) {
    const p = this.v[b];
    p[0] += rx;
    p[1] += ry;
    p[2] += rz;
    return this;
  }
  move(b, x = 0, y = 0, z = 0) {
    const p = this.v[b];
    p[3] += x;
    p[4] += y;
    p[5] += z;
    return this;
  }
  size(b, s) {
    this.v[b][6] = s;
    return this;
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

/** Points the right-hand (or left-hand) item at a pitch: 0 is up, PI/2 is forward. */
function aim(p, o, pitch, yaw = 0, roll = 0, left = false) {
  const a = p.v[o + (left ? H.armL : H.armR)][0];
  const f = p.v[o + (left ? H.foreL : H.foreR)][0];
  p.set(o + (left ? H.off : H.hand), pitch - a - f - p.v[o + H.torso][0] - p.v[o + H.hips][0], yaw, roll);
}

// ---- how each weapon is carried and used. t runs 0..1, and the blow or shot lands at t = 0 ----
const HOLD = {
  slash(p, o, m) {
    p.set(o + H.armR, -0.35, 0, -0.18).set(o + H.foreR, -1.25);
    aim(p, o, 0.35, 0, 0.1);
    shieldArm(p, o, m);
  },
  stab(p, o, m) {
    p.set(o + H.armR, 0.15, 0, -0.2).set(o + H.foreR, -1.35);
    aim(p, o, 1.35);
    if (m.shield) shieldArm(p, o, m);
    else p.set(o + H.armL, -0.75, 0, -0.45).set(o + H.foreL, -0.75);
  },
  polearm(p, o) {
    p.set(o + H.armR, -0.3, 0, -0.25).set(o + H.foreR, -1.1);
    aim(p, o, 0.25, 0, 0.15);
    p.set(o + H.armL, -0.8, 0, -0.5).set(o + H.foreL, -0.9);
  },
  twohand(p, o) {
    p.set(o + H.armR, -0.45, 0, 0.12).set(o + H.foreR, -1.2);
    aim(p, o, -0.35, 0, 0.35);
    p.set(o + H.armL, -0.7, 0, -0.55).set(o + H.foreL, -1.2);
  },
  bow(p, o) {
    p.set(o + H.armL, -0.5, 0, 0.25).set(o + H.foreL, -0.5);
    aim(p, o, 0.25, 0, 0.25, true);
    p.set(o + H.armR, -0.2, 0, -0.12).set(o + H.foreR, -0.7);
  },
  crossbow(p, o) {
    p.set(o + H.armR, -0.35, 0, 0.1).set(o + H.foreR, -1.35);
    aim(p, o, 1.75);
    p.set(o + H.armL, -0.95, 0, -0.5).set(o + H.foreL, -0.75);
  },
  throw(p, o) {
    p.set(o + H.armR, -0.3, 0, -0.35).set(o + H.foreR, -1.6);
    aim(p, o, 0.9);
    p.set(o + H.armL, -0.25, 0, 0.15).set(o + H.foreL, -0.5);
  },
  sling(p, o) {
    p.set(o + H.armR, -0.2, 0, -0.35).set(o + H.foreR, -0.6);
    aim(p, o, PI);
    p.set(o + H.armL, -0.3, 0, 0.1).set(o + H.foreL, -0.9);
  },
  carry(p, o) {
    p.set(o + H.armR, -0.9, 0, -0.1).set(o + H.foreR, -1.0);
    aim(p, o, 0);
    p.set(o + H.armL, -0.85, 0, -0.1).set(o + H.foreL, -1.0);
  },
  guard(p, o, m) {
    p.set(o + H.armR, -0.3, 0, -0.12).set(o + H.foreR, -1.1);
    shieldArm(p, o, m, true);
  },
  push(p, o) {
    p.set(o + H.torso, 0.35);
    p.set(o + H.armR, -1.5, 0, 0.05).set(o + H.foreR, -0.35).set(o + H.armL, -1.5, 0, -0.05).set(o + H.foreL, -0.35);
  },
  none(p, o) {
    p.set(o + H.armR, -0.1, 0, -0.12).set(o + H.foreR, -0.35).set(o + H.armL, -0.1, 0, 0.12).set(o + H.foreL, -0.35);
  },
};
function shieldArm(p, o, m, brace = false) {
  if (m.weapon === "twinaxe") {
    p.set(o + H.armL, -0.45, 0, 0.2).set(o + H.foreL, -1.3);
    return aim(p, o, 0.3, 0, 0, true);
  }
  if (!m.shield) return p.set(o + H.armL, -0.15, 0, 0.18).set(o + H.foreL, -0.6);
  p.set(o + H.armL, brace ? -0.75 : -0.5, 0, brace ? -0.25 : -0.05).set(o + H.foreL, brace ? -0.95 : -1.1);
  aim(p, o, 0, 0, 0, true);
}

const ATTACK = {
  slash(p, o, m, t) {
    HOLD.slash(p, o, m);
    const up = keys(t, [[0, 0], [0.12, 0.05], [0.4, 0.35], [0.75, 1], [0.86, 1], [1, 0]]);
    p.set(o + H.torso, lerp(0.22, -0.12, up), lerp(0.4, -0.35, up));
    p.set(o + H.armR, lerp(-1.15, -2.7, up), 0, lerp(0.1, -0.35, up)).set(o + H.foreR, lerp(-0.25, -1.35, up));
    aim(p, o, lerp(1.7, -0.75, up));
    if (m.weapon === "twinaxe") {
      const u2 = keys((t + 0.5) % 1, [[0, 0], [0.4, 0.35], [0.75, 1], [0.86, 1], [1, 0]]);
      p.set(o + H.armL, lerp(-1.15, -2.7, u2), 0, 0.2).set(o + H.foreL, lerp(-0.25, -1.35, u2));
      aim(p, o, lerp(1.7, -0.75, u2), 0, 0, true);
    }
    lunge(p, o, 1 - up);
  },
  stab(p, o, m, t) {
    HOLD.stab(p, o, m);
    const back = keys(t, [[0, 0], [0.15, 0.1], [0.55, 1], [0.82, 1], [1, 0]]);
    p.set(o + H.torso, lerp(0.25, 0, back), lerp(0.45, -0.35, back));
    p.set(o + H.armR, lerp(-1.3, 0.55, back), 0, -0.1).set(o + H.foreR, lerp(-0.25, -1.75, back));
    aim(p, o, 1.52);
    lunge(p, o, 1 - back);
  },
  polearm(p, o, m, t) {
    const up = keys(t, [[0, 0], [0.25, 0], [0.6, 0.5], [0.86, 1], [0.92, 1], [1, 0]]);
    p.set(o + H.torso, lerp(0.4, -0.25, up), lerp(0.25, -0.3, up));
    p.set(o + H.armR, lerp(-1.1, -2.6, up), 0, 0).set(o + H.foreR, lerp(-0.3, -0.9, up));
    p.set(o + H.armL, lerp(-1.2, -2.4, up), 0, -0.35).set(o + H.foreL, lerp(-0.4, -1.1, up));
    aim(p, o, lerp(1.75, -0.6, up));
    lunge(p, o, 1 - up);
  },
  twohand(p, o, m, t) {
    const up = keys(t, [[0, 0], [0.2, 0], [0.55, 0.55], [0.8, 1], [0.9, 1], [1, 0]]);
    p.set(o + H.torso, lerp(0.55, -0.3, up), lerp(0.2, -0.25, up));
    p.set(o + H.armR, lerp(-1.0, -2.8, up), 0, 0.15).set(o + H.foreR, lerp(-0.2, -1.0, up));
    p.set(o + H.armL, lerp(-1.0, -2.7, up), 0, -0.3).set(o + H.foreL, lerp(-0.3, -1.0, up));
    aim(p, o, lerp(2.0, -1.1, up));
    lunge(p, o, 1 - up);
  },
  bow(p, o, m, t) {
    // 0 loose, .15-.45 reach for an arrow, .5-.9 draw
    const raise = keys(t, [[0, 1], [0.15, 0.95], [0.35, 0.55], [0.6, 1], [1, 1]]);
    const draw = keys(t, [[0, 0.0], [0.55, 0], [0.92, 1], [0.995, 1], [1, 1]]);
    const reach = keys(t, [[0, 0], [0.12, 0], [0.3, 1], [0.5, 0]]);
    p.set(o + H.torso, 0, -0.75 * raise);
    p.set(o + H.head, 0, 0.7 * raise);
    p.set(o + H.armL, lerp(-0.7, -1.55, raise), 0, 0.72 * raise).set(o + H.foreL, lerp(-0.4, -0.05, raise));
    aim(p, o, 0.05, 0, 0, true);
    p.set(o + H.armR, lerp(-1.45, -1.5, draw) + reach * 0.7, 0, lerp(0.55, -0.75, draw) - reach * 0.4);
    p.set(o + H.foreR, lerp(-0.5, -2.1, draw) - reach * 1.6);
    p.set(o + H.legL, -0.28).set(o + H.legR, 0.28).move(o + H.hips, 0, -0.03, 0);
  },
  crossbow(p, o, m, t) {
    const kick = keys(t, [[0, 1], [0.15, 0]]);
    const load = keys(t, [[0, 0], [0.45, 0], [0.6, 1], [0.8, 1], [0.95, 0]]);
    p.set(o + H.torso, lerp(0.05, 0.3, load) - kick * 0.1, 0);
    p.set(o + H.armR, lerp(-1.05, -0.5, load) + kick * 0.1, 0, 0.1).set(o + H.foreR, lerp(-0.75, -1.0, load));
    aim(p, o, lerp(1.55, 2.3, load) - kick * 0.12);
    p.set(o + H.armL, lerp(-1.4, -0.9, load), 0, -0.4).set(o + H.foreL, lerp(-0.25, -1.2 + Math.sin(load * 6) * 0.3, load));
    p.set(o + H.legL, -0.25).set(o + H.legR, 0.25).move(o + H.hips, 0, -0.03, 0);
  },
  throw(p, o, m, t) {
    const back = keys(t, [[0, 0], [0.2, 0.15], [0.5, 0.6], [0.8, 1], [0.92, 1], [1, 0]]);
    p.set(o + H.torso, lerp(0.35, -0.2, back), lerp(0.55, -0.7, back)).set(o + H.head, 0, lerp(-0.4, 0.6, back));
    p.set(o + H.armR, lerp(-1.3, -2.5, back), 0, lerp(0.2, -0.7, back)).set(o + H.foreR, lerp(-0.1, -1.4, back));
    aim(p, o, 1.35);
    p.set(o + H.armL, lerp(-0.1, -1.4, back), 0, 0.3).set(o + H.foreL, -0.3);
    p.size(o + H.hand, t < 0.42 ? 0.001 : 1);
    lunge(p, o, 1 - back);
  },
  sling(p, o, m, t) {
    const whirl = keys(t, [[0, 0], [0.25, 0], [0.45, 1], [0.95, 1], [1, 0.6]]);
    const load = keys(t, [[0, 0], [0.12, 0], [0.25, 1], [0.42, 0]]);
    p.set(o + H.torso, lerp(0.25, -0.1, whirl), lerp(0.4, -0.3, whirl));
    p.set(o + H.armR, lerp(-1.3, -2.75, whirl) + load * 0.8, 0, -0.25).set(o + H.foreR, lerp(-0.1, -0.5, whirl) - load);
    aim(p, o, lerp(1.7, PI / 2, whirl), whirl > 0.5 ? 0 : 0, whirl * t * PI * 12);
    p.set(o + H.armL, lerp(-0.4, -1.4, whirl), 0, 0.3).set(o + H.foreL, -0.5 - load);
    lunge(p, o, 1 - whirl);
  },
  guard(p, o, m, t) {
    HOLD.guard(p, o, m);
    const k = keys(t, [[0, 1], [0.3, 0], [1, 0]]);
    p.set(o + H.torso, 0.2 - k * 0.25).move(o + H.hips, 0, -0.06, -0.06 * k);
  },
  carry(p, o, m, t) {
    HOLD.carry(p, o, m);
    const k = keys(t, [[0, 1], [0.35, 0], [0.8, -0.4], [1, 1]]);
    p.set(o + H.torso, 0.2 * k, 0.2 * k).move(o + H.hips, 0, 0, 0.12 * k);
  },
  push(p, o, m, t) {
    HOLD.push(p, o, m);
    const k = keys(t, [[0, 1], [0.5, 0], [1, 1]]);
    p.add(o + H.torso, 0.15 * k).move(o + H.hips, 0, -0.03, 0.15 * k);
    p.set(o + H.legL, -0.4).set(o + H.legR, 0.5).set(o + H.shinL, 0.4).set(o + H.shinR, 0.25);
  },
  none(p, o) {
    HOLD.none(p, o);
  },
};
function lunge(p, o, k) {
  p.set(o + H.legL, -0.18 - 0.4 * k).set(o + H.shinL, 0.15 + 0.35 * k).set(o + H.legR, 0.2 + 0.3 * k).set(o + H.shinR, 0.12);
  p.move(o + H.hips, 0, -0.03 - 0.05 * k, 0.1 * k);
}

export const STYLE = Object.freeze({
  scythe: "scythe", shortbow: "bow", longbow: "bow", repeater: "crossbow", javelin: "throw", sling: "sling", spear: "stab",
  lance: "stab", halberd: "polearm", maul: "twohand", axe: "slash", dagger: "slash", sword: "slash", mace: "slash", pick: "slash",
  torch: "slash", twinaxe: "slash", banner: "carry", pole: "stab", ladder: "carry", poker: "stab", shovel: "dig", firepot: "throw",
  none: "none",
});
ATTACK.scythe = (p, o, m, t) => {
  const s = keys(t, [[0, 1], [0.12, 1], [0.6, -1], [0.72, -1], [1, 1]]); // the cut runs right to left
  p.set(o + H.torso, 0.35, s * 0.75).set(o + H.head, -0.05, -s * 0.3);
  p.set(o + H.armR, -0.75, 0, -0.1).set(o + H.foreR, -0.6).set(o + H.armL, -0.7, 0, 0.1).set(o + H.foreL, -0.8);
  aim(p, o, -0.75, 0, 0.25);
  p.set(o + H.legL, -0.2, 0, 0.12).set(o + H.legR, 0.15, 0, -0.12).set(o + H.shinL, 0.25).set(o + H.shinR, 0.1).move(o + H.hips, 0, -0.03, 0);
};
HOLD.scythe = (p, o, m) => ATTACK.scythe(p, o, m, 0.4);
ATTACK.dig = (p, o, m, t) => {
  const d = keys(t, [[0, 1], [0.2, 0.9], [0.5, 0], [0.75, -0.3], [1, 1]]);
  p.set(o + H.torso, 0.45 + d * 0.3, -d * 0.2);
  p.set(o + H.armR, -0.7 - d * 0.2, 0, 0.05).set(o + H.foreR, -0.7 + d * 0.4).set(o + H.armL, -0.9 - d * 0.2, 0, -0.35).set(o + H.foreL, -0.5);
  aim(p, o, 2.5 + d * 0.3);
  p.set(o + H.legL, -0.4).set(o + H.shinL, 0.5).set(o + H.legR, 0.1).set(o + H.shinR, 0.3).move(o + H.hips, 0, -0.08, 0);
};
HOLD.dig = (p, o, m) => ATTACK.dig(p, o, m, 0.5);

const styleOf = (m) => (m.weapon === "none" && m.shield ? "guard" : STYLE[m.weapon] ?? "slash");

// ---- whole-body clips ----
function legs(p, o, t, run) {
  const a = t * PI * 2;
  const reach = run ? 0.85 : 0.5;
  const step = (leg, shin, ph) => {
    const s = Math.sin(a + ph);
    p.set(o + leg, -s * reach - (run ? 0.15 : 0.02));
    p.set(o + shin, Math.max(0, Math.cos(a + ph + (run ? 0.3 : 0.5))) * (run ? 1.5 : 0.75) + 0.06);
  };
  step(H.legL, H.shinL, 0);
  step(H.legR, H.shinR, PI);
  p.move(o + H.hips, 0, Math.abs(Math.cos(a)) * (run ? 0.07 : 0.035) - 0.04, 0);
  p.add(o + H.torso, run ? 0.3 : 0.07, Math.sin(a) * 0.14);
  p.add(o + H.head, run ? -0.2 : -0.04, -Math.sin(a) * 0.12);
}
function person(p, o, m, clip, t, extra) {
  const style = styleOf(m);
  const hold = HOLD[style];
  const a = t * PI * 2;
  switch (clip) {
    case "idle":
      hold(p, o, m);
      p.add(o + H.torso, Math.sin(a) * 0.025, Math.sin(a) * 0.03).add(o + H.head, 0, Math.sin(a + 1) * 0.16);
      p.set(o + H.legL, -0.07, 0, 0.07).set(o + H.legR, 0.07, 0, -0.07);
      if (style === "scythe") ATTACK.scythe(p, o, m, t);
      if (style === "dig") ATTACK.dig(p, o, m, t);
      break;
    case "move":
      hold(p, o, m);
      legs(p, o, t, m.gait === "run");
      if (!m.shield && style === "slash" && m.weapon !== "twinaxe") p.add(o + H.armL, Math.sin(a) * 0.5);
      p.add(o + H.armR, -Math.sin(a) * 0.12);
      p.add(o + H.back, 0.12 + Math.sin(a * 2) * 0.08);
      break;
    case "attack":
      p.set(o + H.legL, -0.12, 0, 0.06).set(o + H.legR, 0.14, 0, -0.06);
      ATTACK[style](p, o, m, t);
      break;
    case "hit": {
      hold(p, o, m);
      const k = Math.sin(t * PI) ;
      p.add(o + H.torso, -0.35 * k, 0.25 * k).add(o + H.head, -0.25 * k).move(o + H.hips, 0, -0.04 * k, -0.08 * k);
      p.set(o + H.legL, -0.2 * k).set(o + H.legR, 0.25 * k).set(o + H.shinR, 0.2 * k);
      break;
    }
    case "death": {
      hold(p, o, m);
      const fall = keys(t, [[0, 0], [0.2, 0.08], [0.75, 1], [0.85, 0.96], [1, 1]]);
      const knees = keys(t, [[0, 0], [0.35, 1], [0.8, 0.3], [1, 0.25]]);
      const side = extra?.fallSide ?? 1;
      p.set(o + H.hips, -1.42 * fall, 0.35 * fall * side, 0).move(o + H.hips, 0, -0.76 * fall - 0.18 * knees * (1 - fall), -0.35 * fall);
      p.set(o + H.legL, -0.5 * knees, 0, 0.15 * fall).set(o + H.shinL, 1.0 * knees).set(o + H.legR, -0.2 * knees, 0, -0.22 * fall).set(o + H.shinR, 0.7 * knees);
      p.add(o + H.armL, -0.4 * fall, 0, 0.9 * fall).add(o + H.armR, 0.2 * fall, 0, -1.0 * fall);
      p.add(o + H.head, -0.15 * fall, 0.5 * fall * side);
      break;
    }
    case "special":
      if (m.weapon === "pole") vault(p, o, t);
      else if (m.head === "miner") crawl(p, o, t);
      else {
        // A shout with the weapon raised: calling troops, or going into a rage.
        hold(p, o, m);
        const k = Math.sin(Math.min(1, t * 1.15) * PI);
        p.set(o + H.armR, -0.35 - 2.4 * k, 0, -0.25).set(o + H.foreR, -1.25 + k).add(o + H.torso, -0.2 * k).add(o + H.head, -0.35 * k);
        aim(p, o, 0.1);
        p.add(o + H.armL, 0, 0, 0.5 * k);
      }
  }
}
function vault(p, o, t) {
  const up = Math.sin(t * PI);
  p.set(o + H.hips, lerp(0.3, -0.5, t) * up, 0, -0.9 * up).move(o + H.hips, 0, 1.55 * up, 0);
  p.set(o + H.armR, -2.2, 0, -0.1).set(o + H.foreR, -0.4).set(o + H.armL, -2.0, 0, -0.2).set(o + H.foreL, -0.5);
  p.set(o + H.legL, -1.1 * up).set(o + H.legR, -0.7 * up).set(o + H.shinL, 0.7 * up).set(o + H.shinR, 0.9 * up);
  p.set(o + H.hand, lerp(2.4, 4.4, t), 0, 0.5 * up);
}
function crawl(p, o, t) {
  const a = t * PI * 2;
  p.set(o + H.hips, 1.2).move(o + H.hips, 0, -0.75, 0);
  p.set(o + H.armR, -2.6 + Math.sin(a) * 0.5).set(o + H.armL, -2.6 - Math.sin(a) * 0.5).set(o + H.foreR, -0.4).set(o + H.foreL, -0.4);
  p.set(o + H.legL, Math.sin(a) * 0.5).set(o + H.legR, -Math.sin(a) * 0.5);
}

function rider(p, m, clip, t) {
  const a = t * PI * 2;
  const b = HORSE;
  const gallop = clip === "move";
  p.set(H.legL, -1.15, 0, 0.55).set(H.legR, -1.15, 0, -0.55).set(H.shinL, 1.0).set(H.shinR, 1.0);
  const l = (up, low, ph) => {
    if (!gallop) return;
    p.set(up, -Math.sin(a + ph) * 0.75).set(low, Math.max(0, Math.cos(a + ph)) * 1.25);
  };
  if (clip === "attack") ATTACK.stab(p, 0, m, t);
  else HOLD.stab(p, 0, m);
  p.set(H.legL, -1.15, 0, 0.55).set(H.legR, -1.15, 0, -0.55).set(H.shinL, 1.0).set(H.shinR, 1.0);
  p.v[H.hips][3] = p.v[H.hips][4] = p.v[H.hips][5] = 0;
  l(b.fl, b.fl2, 0);
  l(b.fr, b.fr2, 0.7);
  l(b.bl, b.bl2, PI + 0.3);
  l(b.br, b.br2, PI + 1.0);
  p.set(b.tail, 0.35 + Math.sin(a) * 0.15);
  if (gallop) {
    p.move(b.body, 0, Math.abs(Math.sin(a)) * 0.12, 0).set(b.body, Math.sin(a) * 0.09).set(b.neck, -Math.sin(a) * 0.14 + 0.1);
    p.set(H.torso, 0.22, 0.05);
  } else if (clip === "idle" || clip === "attack") {
    p.set(b.neck, Math.sin(a) * 0.07);
    if (clip === "attack") p.set(b.fl, -0.25 + Math.sin(a) * 0.2).set(b.fr, 0.1);
  } else if (clip === "hit") {
    p.set(b.neck, -0.3 * Math.sin(t * PI)).add(H.torso, -0.3 * Math.sin(t * PI));
  } else if (clip === "death") {
    const f = keys(t, [[0, 0], [0.15, 0], [0.8, 1], [1, 1]]);
    p.set(b.body, 0, 0, 1.45 * f).move(b.body, 0, -0.78 * f, 0);
    p.set(b.fl, -0.6 * f).set(b.fr, 0.3 * f).set(b.bl, 0.5 * f).set(b.br, -0.3 * f).set(b.fl2, 0.8 * f).set(b.bl2, 0.6 * f).set(b.neck, 0.4 * f);
    p.add(H.armL, 0, 0, 0.8 * f).add(H.torso, -0.4 * f);
  }
}

/** Machines: bones are numbered from `k`. */
function machine(p, m, clip, t, k, humans) {
  const a = t * PI * 2;
  const wreck = clip === "death" ? keys(t, [[0, 0], [0.7, 1], [1, 1]]) : 0;
  if (m.body === "ballista") {
    person(p, 0, { weapon: "none" }, clip === "attack" ? "idle" : clip, t);
    const wind = clip === "attack" ? keys(t, [[0, 0], [0.25, 0], [0.9, 1], [1, 1]]) : 1;
    if (clip === "attack" || clip === "idle") {
      p.set(H.torso, 0.3).set(H.armR, -1.2, 0, 0).set(H.foreR, -0.5 + Math.sin(a * 4) * (clip === "attack" ? 0.4 : 0));
      p.set(H.armL, -1.2, 0, 0).set(H.foreL, -0.5 - Math.sin(a * 4) * (clip === "attack" ? 0.4 : 0));
    }
    p.set(k + 1, 0, lerp(0.1, 0.55, wind), 0).set(k + 2, 0, lerp(-0.1, -0.55, wind), 0);
    p.move(k + 3, 0, 0, lerp(0.35, -0.3, wind)).size(k + 3, clip === "attack" && t < 0.5 ? 0.001 : 1);
    p.set(k, wreck * 0.3, 0, wreck * 0.5).move(k, 0, -wreck * 0.25, 0);
  } else if (m.body === "catapult") {
    person(p, 0, { weapon: "none" }, clip === "attack" ? "idle" : clip, t);
    const down = clip === "attack" ? keys(t, [[0, 0], [0.18, 0.05], [0.8, 1], [1, 1]]) : 1;
    if (clip === "attack" || clip === "idle") {
      const pull = clip === "attack" ? Math.sin(a * 3) : 0;
      p.set(H.torso, 0.35 + pull * 0.15).set(H.armR, -1.1 - pull * 0.3).set(H.armL, -1.1 - pull * 0.3).set(H.foreR, -0.6).set(H.foreL, -0.6);
    }
    p.set(k + 1, lerp(0.35, -1.25, down)).size(k + 2, clip === "attack" && t < 0.55 ? 0.001 : 1);
    p.set(k, wreck * 0.2, 0, wreck * -0.45).move(k, 0, -wreck * 0.2, 0);
  } else if (m.body === "caltrops") {
    person(p, 0, { weapon: "none" }, clip, t);
    if (clip === "idle") p.set(H.torso, 0.75).set(H.armL, -0.9, 0, 0.3).set(H.armR, -0.8 + Math.sin(a * 2) * 0.5, 0, -0.3).set(H.foreL, -0.4).set(H.foreR, -0.3);
  } else {
    // wagon and ram: pushed by their crew
    const roll = clip === "move" ? a : 0;
    for (let h = 0; h < humans; h++) {
      const style = { weapon: "push" };
      person2(p, h * HUMAN, clip, (t + h * 0.45) % 1, style);
    }
    p.set(k + 1, roll).set(k + 2, roll);
    if (m.body === "ram") {
      const swing = clip === "attack" ? keys(t, [[0, 1], [0.15, 0.6], [0.75, -1], [0.88, -1], [1, 1]]) : clip === "move" ? Math.sin(a) * 0.12 : 0;
      p.move(k + 3, 0, -Math.abs(swing) * 0.03, swing * 0.42);
    } else {
      p.set(k + 3, clip === "attack" || clip === "move" ? a * 1 : 0);
      if (clip === "attack") p.move(k, 0, Math.abs(Math.sin(a)) * 0.04, Math.sin(a) * 0.08);
    }
    if (clip === "move") p.add(k, Math.sin(a * 2) * 0.012, 0, Math.sin(a) * 0.012);
    if (clip === "hit") p.set(k, 0, 0, Math.sin(t * PI) * 0.05);
    p.add(k, 0, 0, wreck * 0.28).move(k, 0, -wreck * 0.3, 0).set(k + 1, roll, 0, wreck * 0.9).set(k + 2, roll, 0, -wreck * 0.6);
  }
}
function person2(p, o, clip, t) {
  const m = { weapon: "none" };
  if (clip === "death") return person(p, o, m, clip, t, { fallSide: o ? -1 : 1 });
  HOLD.push(p, o);
  if (clip === "move") legs(p, o, t, false);
  else if (clip === "attack") ATTACK.push(p, o, m, t);
  else p.set(o + H.legL, -0.4).set(o + H.legR, 0.45).set(o + H.shinL, 0.4).set(o + H.shinR, 0.2).move(o + H.hips, 0, -0.06, 0);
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
  const world = Array.from({ length: 48 }, () => new THREE.Matrix4());
  const local = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  for (const e of entries) {
    const pose = new Pose(e.rig.bones.length);
    e.clips = {};
    let frame = 0;
    for (const [clip, count] of Object.entries(CLIPS)) {
      e.clips[clip] = { start: frame, count };
      const loops = clip === "idle" || clip === "move" || clip === "attack";
      for (let f = 0; f < count; f++, frame++) {
        poseModel(pose, e.model, e.rig, clip, loops ? f / count : f / (count - 1));
        let o = (e.base + frame * e.stride) * 4;
        e.rig.bones.forEach(([parent, x, y, z], b) => {
          const v = pose.v[b];
          local.compose(pos.set(x + v[3], y + v[4], z + v[5]), quat.setFromEuler(euler.set(v[0], v[1], v[2])), scale.setScalar(v[6]));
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
