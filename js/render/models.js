// Builds the model for every card from the words in its `model` entry:
//   body, head, weapon, shield, cloth, extra, stages, gait
// A new card only needs a new mix of these words; new words get a new builder below.
import { CHANNEL, MeshBuilder, rgb } from "./geo.js";
import { H, HORSE, HUMAN, SIZE, makeRig } from "./anim.js";

const PI = Math.PI;
const mat = (m, hex, extra = {}) => ({ m, c: rgb(hex), ...extra });
const TEAM = (m = "wool", k = 1, extra = {}) => ({ m, c: [k, k, k], team: 1, ...extra });

const SKIN = mat("skin", 0xb98a68);
const SKIN_DARK = mat("skin", 0x9a6d4e);
const HAIR = mat("hair", 0x4a3320, { scale: 6 });
const HAIR_RED = mat("hair", 0x8a4a20, { scale: 6 });
const LEATHER = mat("leather", 0x6b4a2e);
const DARK_LEATHER = mat("leather", 0x3b2a1c);
const LINEN = mat("linen", 0xb5a586);
const HOSE = mat("wool", 0x574c3d);
const QUILT = mat("quilt", 0xa8977a, { scale: 2.4 });
const CHAIN = mat("chain", 0x676b70, { shine: 0.3, scale: 2.2 });
const STEEL = mat("steel", 0x8b9196, { shine: 0.9 });
const DARK_STEEL = mat("steel", 0x6c7176, { shine: 0.8 });
const IRON = mat("iron", 0x4c4e50, { shine: 0.5 });
const BRASS = mat("steel", 0xa8843c, { shine: 0.8 });
const WOOD = mat("wood", 0x8a6640, { scale: 1.2 });
const DARK_WOOD = mat("wood", 0x59402a, { scale: 1.2 });
const PALE_WOOD = mat("wood", 0xa98856, { scale: 1.2 });
const STRAW = mat("straw", 0xc4a35a, { scale: 3 });
const FUR = mat("fur", 0x6a5138, { scale: 3 });
const TAR = mat("leather", 0x2a241f);
const ROPE = mat("straw", 0x9c8255, { scale: 5 });
const HORSEHIDE = mat("fur", 0x5a3b25, { scale: 1.2 });
const BONE = mat("plain", 0xcfc4a4);
const STONE = mat("brick", 0x8d877b);
const EMBER = mat("plain", 0xff8a2c, { shine: -1 }); // shine -1 marks glowing parts

const PLUME = TEAM("fur", 1.15, { scale: 5 });
const WHITE_LINEN = mat("linen", 0xcfc6b0);
const PALE_PAINT = mat("wood", 0xd8cfb4);
const VOID = mat("plain", 0x0c0b0a);
const WOLF = mat("fur", 0x6e675c, { scale: 3 });

// What people wear. Every piece is something a soldier or worker of about 1350-1450 could own.
//   coat     what covers the trunk, and how thick it is    len     how far it hangs below the hips
//   sleeve   upper arm, fore, cuff                          leg, boot, high (boots up to the calf)
//   harness  limb armour: 1 knees and elbows, 2 full plate  chest   "plate", "brigandine", "jerkin"
const CLOTH = {
  linen: { coat: TEAM("linen"), thick: 0.012, len: 0.42, sleeve: TEAM("linen"), fore: TEAM("linen", 0.9), leg: HOSE, boot: LEATHER },
  leather: { coat: TEAM("wool"), thick: 0.012, len: 0.36, sleeve: TEAM("wool"), fore: WHITE_LINEN, leg: HOSE, boot: DARK_LEATHER, high: true, chest: "jerkin" },
  gambeson: { coat: TEAM("quilt", 1, { scale: 2.4 }), thick: 0.026, len: 0.46, sleeve: TEAM("quilt", 0.95, { scale: 2.4 }), fore: TEAM("quilt", 0.9, { scale: 2.4 }), leg: HOSE, boot: LEATHER, collar: true },
  chain: { coat: TEAM("wool"), thick: 0.024, len: 0.4, hem: CHAIN, sleeve: CHAIN, fore: CHAIN, leg: HOSE, boot: DARK_LEATHER, high: true, harness: 1, glove: LEATHER },
  plate: { coat: STEEL, thick: 0.028, len: 0.3, skirt: TEAM("wool"), sleeve: CHAIN, fore: STEEL, leg: STEEL, boot: DARK_STEEL, harness: 2, chest: "plate", glove: STEEL },
  brigandine: { coat: TEAM("leather", 1, { scale: 3 }), thick: 0.026, len: 0.3, sleeve: CHAIN, fore: STEEL, leg: STEEL, boot: DARK_LEATHER, harness: 2, chest: "brigandine", glove: STEEL },
  surcoat: { coat: TEAM("wool"), thick: 0.032, len: 0.46, sleeve: CHAIN, fore: STEEL, leg: STEEL, boot: DARK_STEEL, harness: 2, glove: STEEL },
  tarred: { coat: TAR, thick: 0.014, len: 0.46, sleeve: TAR, fore: TAR, leg: mat("wool", 0x332c26), boot: TAR, high: true, glove: DARK_LEATHER, sash: true },
  coat: { coat: TEAM("wool"), thick: 0.016, len: 0.5, sleeve: TEAM("wool", 0.92), fore: TEAM("wool", 0.85), leg: mat("wool", 0x3f3a35), boot: DARK_LEATHER, high: true, trim: true, glove: LEATHER },
  fur: { coat: TEAM("wool", 0.9), thick: 0.012, len: 0.34, sleeve: TEAM("wool", 0.8), fore: SKIN, leg: mat("wool", 0x4d3d2c), boot: FUR, high: true, pelt: true },
};
// Broader men have thicker limbs, but nobody is a giant of legend.
const BUILD = {
  light: { w: 1, scale: 1 },
  medium: { w: 1.05, scale: 1.02 },
  heavy: { w: 1.1, scale: 1.05 },
  giant: { w: 1.2, scale: 1.15 },
  bare: { w: 1.12, scale: 1.05 },
};

// ---- the body ----
// The trunk, seen from the hips: [height, half width, half depth, forward, shade, moves with the chest]
const TRUNK = [
  [-0.1, 0.15, 0.11, 0, 0.75, 0], [0.0, 0.16, 0.12, -0.008, 0.9, 0], [0.1, 0.145, 0.106, 0, 0.94, 1], [0.21, 0.15, 0.114, 0.002, 1, 1],
  [0.34, 0.172, 0.126, 0.006, 1, 1], [0.44, 0.186, 0.114, 0, 1, 1], [0.51, 0.14, 0.086, -0.01, 1, 1], [0.55, 0.066, 0.068, -0.008, 0.95, 1],
];
function trunk(b, o, m, w, thick, from = 0, to = 7, sides = 11, opts) {
  const chest = [o + H.torso, 0, 0.06, 0];
  b.on(o + H.hips).loft(m, TRUNK.slice(from, to + 1).map(([y, x, z, f, k, up]) => [y, x * w + thick, z * w + thick, 0, f, k, up ? chest : null]), sides, opts);
}
/** The hanging part of a coat. Its hem goes with the thighs, so knees do not push through it. */
function skirt(b, o, m, w, thick, len, { flare = 1, under = false } = {}) {
  const thigh = (a) => (Math.sin(a) >= -0.01 ? [o + H.legL, 0.095, 0, 0] : [o + H.legR, -0.095, 0, 0]);
  const top = under ? [[-0.06, 0.182 * w + thick, 0.14 * w + thick, 0, 0, 0.9]] : [[-0.03, 0.178 * w + thick, 0.136 * w + thick, 0, -0.006, 0.95], [0.09, 0.148 * w + thick, 0.11 * w + thick, 0, 0, 1]];
  b.on(o + H.hips).loft(m, [
    [-len, (0.212 * w + thick) * flare, (0.165 * w + thick) * flare, 0, 0, 0.66, thigh], [-len * (under ? 0.6 : 0.5), 0.2 * w + thick, 0.158 * w + thick, 0, 0, 0.82, thigh], ...top,
  ], 11, { capBottom: false, capTop: false });
}
/** A cloth band in the team colour, from one shoulder to the other hip. */
function sash(b, o, m, w, t, s, chest = 0, half = 0.04) {
  b.on(o + H.torso).at(0, 0.225, 0.004, 0, 0, s * 0.72).loft(m, [[-half, 0.218 * w + t, 0.136 * w + t + chest, 0, 0, 0.9], [half, 0.218 * w + t, 0.136 * w + t + chest]], 13, { capTop: false, capBottom: false }).end();
}
/** A closed fist around something that runs along Y, or an open hand that hangs from the forearm. */
function hand(b, o, left, m, grip) {
  const s = left ? 1 : -1;
  if (grip) {
    b.on(o + (left ? H.off : H.hand)).loft(m, [[-0.044, 0.03, 0.034], [-0.005, 0.04, 0.044], [0.042, 0.034, 0.038]], 8);
    if (!b.low) b.at(-s * 0.012, 0.036, 0.034, 0.5, 0, s * 0.9).box(m, 0.022, 0.06, 0.024).end();
  } else {
    b.on(o + (left ? H.foreL : H.foreR)).loft(m, [[-0.255, 0.022, 0.032], [-0.31, 0.02, 0.043, 0, 0.004], [-0.37, 0.018, 0.038, -s * 0.008, 0.012], [-0.42, 0.01, 0.02, -s * 0.02, 0.022]], 7);
    if (!b.low) b.rod(m, [0, -0.275, 0.03], [-s * 0.014, -0.335, 0.062], 0.014, 0.01, 5);
  }
}
function body(b, o, spec, build, grips) {
  const c = CLOTH[spec.cloth] ?? CLOTH.linen;
  const { w } = build;
  const worn = (fn) => (spec.stages === 3 ? b.only(0, 2, CHANNEL.health, fn) : fn());
  const lost = (fn) => spec.stages === 3 && b.only(2, 9, CHANNEL.health, fn);
  const t = c.thick;

  // ---- trunk ----
  worn(() => trunk(b, o, c.coat, w, t, 1));
  lost(() => trunk(b, o, QUILT, w, 0.014, 1, 7, 8));
  if (c.hem) skirt(b, o, c.hem, w, t - 0.008, c.len + 0.08, { flare: 0.96, under: true });
  skirt(b, o, c.skirt ?? c.coat, w, c.skirt ? t - 0.012 : t, c.len, { under: !!c.skirt }); // plate: below the fauld
  b.on(o + H.hips).loft(DARK_LEATHER, [[0.045, 0.156 * w + t + 0.006, 0.117 * w + t + 0.006], [0.09, 0.15 * w + t + 0.006, 0.111 * w + t + 0.006]], 11, { capTop: false, capBottom: false });
  if (!b.low) {
    b.at(0, 0.067, 0.114 * w + t + 0.01).box(BRASS, 0.045, 0.045, 0.012).end();
    b.at(0.05, 0.0, 0.112 * w + t + 0.012, 0, 0.3).box(DARK_LEATHER, 0.024, 0.11, 0.008).end(); // the loose end of the belt
  }
  b.on(o + H.torso);
  const front = 0.126 * w + t;
  if (c.chest === "jerkin") {
    trunk(b, o, LEATHER, w, t + 0.01, 2, 6);
    b.on(o + H.torso);
    if (!b.low) for (const y of [0.12, 0.2, 0.28]) b.at(0, y, front + 0.008).box(DARK_LEATHER, 0.07, 0.012, 0.012).end();
  } else if (c.chest === "plate") {
    // a rounded breastplate with a ridge, a plackart below it and the hoops of the fauld
    worn(() => {
      b.on(o + H.hips).loft(STEEL, [[0.1, 0.13 * w, 0.02, 0, 0.115 * w + t, 0.8], [0.2, 0.14 * w, 0.045, 0, 0.115 * w + t], [0.32, 0.135 * w, 0.05, 0, 0.112 * w + t], [0.43, 0.1 * w, 0.02, 0, 0.1 * w + t]].map((r) => [...r, ...(r.length < 6 ? [1] : []), [o + H.torso, 0, 0.06, 0]]), 9);
      for (const [y, g] of [[-0.02, 0.016], [-0.09, 0.03]]) b.loft(STEEL, [[y - 0.05, 0.178 * w + t + g, 0.138 * w + t + g, 0, 0, 0.72], [y + 0.04, 0.162 * w + t + g * 0.7, 0.122 * w + t + g * 0.7]], 11, { capTop: false, capBottom: false });
    });
    sash(b, o, TEAM("wool"), w, t + 0.012, 1, 0.026);
  } else if (c.chest === "brigandine" && !b.low) {
    for (const y of [0.1, 0.18, 0.26, 0.34]) for (const x of [-0.08, 0, 0.08]) b.at(x * w, y, front - Math.abs(x) * 0.22 + 0.004).box(BRASS, 0.018, 0.018, 0.012).end();
  }
  if (c.trim) {
    b.at(0, 0.21, front + 0.004, -0.05).box(BRASS, 0.022, 0.42, 0.012).end();
    b.loft(WHITE_LINEN, [[0.455, 0.075, 0.078], [0.5, 0.068, 0.07]], 9, { capTop: false, capBottom: false });
  }
  if (c.sash) sash(b, o, TEAM("wool"), w, t, -1);
  if (c.collar) b.loft(c.coat, [[0.44, 0.084, 0.086], [0.53, 0.07, 0.074]], 9, { capTop: false, capBottom: false });
  if (c.pelt) {
    // a whole wolf skin over the shoulders, its front paws knotted on the chest
    b.loft(WOLF, [[0.2, 0.2 * w, 0.13 * w, 0, -0.045, 0.7], [0.34, 0.225 * w, 0.15 * w, 0, -0.02, 0.9], [0.45, 0.2 * w, 0.13 * w, 0, -0.01], [0.51, 0.09 * w, 0.085 * w]], 11, { capBottom: false });
    for (const s of [1, -1]) b.rod(WOLF, [s * 0.13, 0.42, 0.11], [s * 0.015, 0.27, 0.165], 0.036, 0.026, 6);
  }
  b.loft(c.sleeve === CHAIN ? CHAIN : SKIN, [[0.44, 0.06, 0.062, 0, -0.005, 0.75], [0.57, 0.052, 0.057, 0, 0.004, 0.85]], 8, { capTop: false, capBottom: false });

  // ---- arms ----
  const k = (0.9 + w * 0.1) * w;
  const puff = c.collar ? 0.012 : c.sleeve === CHAIN ? 0.008 : 0.006;
  for (const left of [true, false]) {
    const s = left ? 1 : -1;
    const fore = [o + (left ? H.foreL : H.foreR), 0, -SIZE.upperArm, 0];
    b.on(o + (left ? H.armL : H.armR));
    b.loft(c.sleeve, [
      [0.052, 0.032, 0.036, -s * 0.045], [0.015, 0.056 * k + puff, 0.06 * k + puff, -s * 0.014], [-0.06, 0.053 * k + puff, 0.062 * k + puff], [-0.17, 0.045 * k + puff, 0.051 * k + puff],
      [-0.26, 0.038 * k + puff, 0.042 * k + puff, 0, 0, 0.88], [-0.33, 0.038 * k + puff, 0.042 * k + puff, 0, 0, 0.88, fore],
    ], 8, { capBottom: false });
    b.on(fore[0]).loft(c.fore, [[-0.02, 0.04 * k + puff, 0.044 * k + puff], [-0.1, 0.041 * k + puff, 0.046 * k + puff], [-0.2, 0.031 * k + puff * 0.6, 0.036 * k + puff * 0.6], [-0.265, 0.024 * k + puff * 0.5, 0.031 * k + puff * 0.5, 0, 0, 0.85]], 7, { capTop: false, capBottom: false });
    if (c.harness) {
      worn(() => {
        if (c.harness > 1) {
          // spaulder: three lames over the shoulder; couter: a cup with a wing at the elbow
          b.on(o + (left ? H.armL : H.armR)).at(s * 0.006, 0.012, 0, 0, 0, s * -0.28);
          b.loft(STEEL, [[-0.12, 0.066 * k, 0.074 * k, 0, 0, 0.75], [-0.05, 0.076 * k, 0.086 * k, 0, 0, 0.9], [0.03, 0.068 * k, 0.078 * k], [0.072, 0.03, 0.036]], 9, { capBottom: false }).end();
          b.loft(STEEL, [[-0.235, 0.05 * k, 0.055 * k, 0, 0, 0.85], [-0.13, 0.057 * k, 0.062 * k]], 8, { capTop: false, capBottom: false });
        }
        b.on(fore[0]).at(s * 0.008, 0, -0.012).ball(c.harness > 1 ? STEEL : LEATHER, 0.06 * k, 7, 1, 2).end();
      });
    }
    hand(b, o, left, c.glove ?? SKIN, grips[left ? 0 : 1]);
    if (c.glove) b.on(fore[0]).loft(c.glove, [[-0.27, 0.031 * k, 0.037 * k], [-0.19, 0.046 * k, 0.052 * k]], 8, { capTop: false, capBottom: false });
  }

  // ---- legs ----
  for (const left of [true, false]) {
    const leg = o + (left ? H.legL : H.legR);
    const knee = [o + (left ? H.shinL : H.shinR), 0, -SIZE.thigh, 0];
    const ankle = [o + (left ? H.footL : H.footR), 0, -SIZE.thigh - SIZE.shin, 0];
    const plate = c.harness > 1;
    const g = plate ? 0.01 : 0.004;
    b.on(leg).loft(c.leg, [
      [-0.12, 0.076 * k + g, 0.086 * k + g, 0, 0, 0.7], [-0.26, 0.064 * k + g, 0.073 * k + g, 0, 0.004, 0.95], [-0.4, 0.049 * k + g, 0.055 * k + g, 0, 0, 0.9],
      [-0.48, 0.046 * k + g, 0.052 * k + g, 0, 0, 0.9, knee], [-0.58, 0.052 * k + g, 0.06 * k + g, 0, -0.014, 1, knee], [-0.83, 0.031 * k + g, 0.036 * k + g, 0, 0, 0.85, knee],
    ], 8, { capTop: false, capBottom: false });
    if (c.harness) {
      b.on(knee[0]).at(0, 0.005, 0.02).ball(STEEL, 0.068 * k, 7, 1.05, 2).end();
      if (plate && !b.low) b.at(0, -0.2, 0.05 * k).box(STEEL, 0.012, 0.3, 0.02).end(); // the ridge of the greave
    }
    // foot: heel, instep and toes, with a sole
    b.on(ankle[0]).at(0, 0, 0, PI / 2).loft(c.boot, [[-0.075, 0.026, 0.028, 0, 0.056, 0.7], [-0.045, 0.037, 0.048, 0, 0.038, 0.85], [0.03, 0.041, 0.048, 0, 0.038], [0.115, 0.047, 0.03, 0, 0.056], [0.19, 0.024, 0.014, left ? -0.007 : 0.007, 0.071, 0.85]], 7).end();
    if (!plate) b.on(knee[0]).loft(c.boot, [[-SIZE.shin - 0.03, 0.036 * k, 0.042 * k, 0, 0.004, 0.75, [ankle[0], 0, -SIZE.shin, 0]], [c.high ? -0.3 : -0.35, 0.041 * k + g, 0.047 * k + g, 0, -0.003, 0.9], ...(c.high ? [[-0.16, 0.056 * k + g, 0.063 * k + g, 0, -0.012]] : [])], 8, { capBottom: false });
  }
}

// ---- heads. The chin is at 0.02, the eyes at 0.13, the crown at 0.25 ----
function face(b, { skin = SKIN, hair = HAIR, beard = false, cut = "short" } = {}) {
  const crown = cut === "bald" ? [[0.222, 0.055, 0.078, 0, -0.01], [0.248, 0.02, 0.03, 0, -0.012]] : []; // others hide it
  b.loft(skin, [[0.0, 0.042, 0.046, 0, -0.006, 0.7], [0.022, 0.044, 0.06, 0, 0.026, 0.9], [0.06, 0.061, 0.082, 0, 0.012, 0.95], [0.115, 0.071, 0.094, 0, 0.002], [0.175, 0.073, 0.097, 0, -0.004], ...crown], 10, { capBottom: false });
  // nose: a ridge from the brow to the tip
  b.at(0, 0.108, 0.098, -0.24).box(skin, 0.026, 0.052, 0.026, { taper: 0.5, shadeLow: 0.8 }).end();
  if (!b.low) {
    b.at(0, 0.147, 0.086, 0.15).box(skin, 0.092, 0.013, 0.02, { shadeLow: 0.75 }).end(); // brow
    for (const s of [1, -1]) {
      b.at(s * 0.03, 0.129, 0.0915, 0, s * 0.32).box(EYE, 0.024, 0.011, 0.008).end();
      if (cut !== "none") b.at(s * 0.074, 0.115, -0.006, 0, s * 0.35).box(skin, 0.012, 0.05, 0.03).end();
    }
    if (!beard) b.at(0, 0.064, 0.09).box(LIP, 0.036, 0.008, 0.012).end();
  }
  if (beard) {
    b.loft(hair, [[-0.035, 0.024, 0.022, 0, 0.056, 0.7], [0.012, 0.052, 0.054, 0, 0.034, 0.85], [0.06, 0.066, 0.058, 0, 0.036], [0.085, 0.066, 0.04, 0, 0.03]], 9, { capTop: false });
    if (!b.low) b.at(0, 0.076, 0.096).box(hair, 0.058, 0.014, 0.018).end();
  }
  if (cut === "short") b.loft(hair, [[0.06, 0.062, 0.05, 0, -0.045, 0.7], [0.12, 0.078, 0.07, 0, -0.036, 0.9], [0.185, 0.08, 0.1, 0, -0.012], [0.235, 0.06, 0.083, 0, -0.013], [0.262, 0.022, 0.032, 0, -0.013]], 9, { capBottom: false });
}
/** Cloth or mail around the head with an opening for the face. */
const wrap = (b, m, rings, open = 0.24, crown = true) => {
  // open below the forehead, closed above it
  const top = rings.findIndex((r) => r[0] >= 0.15);
  const brow = rings[top].slice();
  b.loft(m, [...rings.slice(0, top), brow], 13, { arc: 1 - open, turn: open * PI });
  if (crown) b.loft(m, rings.slice(top), 11, { capBottom: false });
};
/** The part that lies on the shoulders; it moves with the head but is wide enough to hide that. */
const mantle = (b, m, low = -0.1, wide = 0.17) => b.loft(m, [[low, wide, wide * 0.8, 0, -0.008, 0.72], [-0.02, 0.105, 0.1, 0, -0.008, 0.85], [0.035, 0.07, 0.072, 0, -0.006, 0.8]], 11, { capBottom: false, capTop: false });
const mailCoif = (b, open = 0.24, crown = true) => {
  mantle(b, CHAIN, -0.1, 0.165);
  wrap(b, CHAIN, [[0.01, 0.076, 0.082, 0, -0.004, 0.8], [0.08, 0.084, 0.1, 0, -0.008], [0.16, 0.087, 0.108, 0, -0.008], [0.225, 0.068, 0.088, 0, -0.012], [0.262, 0.02, 0.03, 0, -0.014]], open, crown);
};
const EYE = mat("plain", 0x1d1712);
const LIP = mat("skin", 0x8a5545);
const HAIR_FAIR = mat("hair", 0x6a4622, { scale: 6 });
const HAIR_DARK = mat("hair", 0x2d2018, { scale: 6 });
const HAIR_GREY = mat("hair", 0x77706a, { scale: 6 });

const HEADS = {
  bare(b) {
    // the bowl cut of a country boy
    face(b, { hair: HAIR_FAIR });
    b.loft(HAIR_FAIR, [[0.155, 0.083, 0.106, 0, -0.006, 0.8], [0.2, 0.08, 0.1, 0, -0.008], [0.25, 0.05, 0.066, 0, -0.012]], 9, { capBottom: false });
  },
  bald: (b) => face(b, { skin: SKIN_DARK, hair: HAIR_GREY, cut: "bald", beard: true }),
  wild(b) {
    // the head of the wolf skin is worn as a hood, over long hair and beard
    face(b, { hair: HAIR_RED, beard: true });
    b.loft(HAIR_RED, [[-0.13, 0.07, 0.03, 0, -0.075, 0.6], [-0.02, 0.085, 0.045, 0, -0.06, 0.8], [0.12, 0.086, 0.07, 0, -0.04]], 9, { capTop: false });
    b.loft(WOLF, [[0.13, 0.092, 0.09, 0, -0.04, 0.75], [0.19, 0.094, 0.115, 0, -0.012], [0.25, 0.07, 0.094, 0, -0.01], [0.28, 0.03, 0.04, 0, -0.01]], 9, { capBottom: false });
    b.at(0, 0.225, 0.075, 1.75).loft(WOLF, [[-0.02, 0.052, 0.04], [0.06, 0.03, 0.026], [0.1, 0.02, 0.018]], 7).end(); // muzzle
    for (const s of [1, -1]) b.at(s * 0.05, 0.262, -0.005, -0.3, 0, s * -0.25).loft(WOLF, [[0, 0.024, 0.012], [0.05, 0.004, 0.004]], 5).end();
  },
  coif(b) {
    face(b, { cut: "none" });
    wrap(b, WHITE_LINEN, [[0.045, 0.072, 0.08, 0, -0.01, 0.8], [0.12, 0.079, 0.098, 0, -0.01], [0.19, 0.08, 0.102, 0, -0.01], [0.235, 0.06, 0.08, 0, -0.012], [0.26, 0.02, 0.03, 0, -0.013]], 0.3);
    if (!b.low) for (const s of [1, -1]) b.rod(WHITE_LINEN, [s * 0.062, 0.06, 0.035], [0, 0.004, 0.066], 0.006, 0.006, 4);
  },
  cap(b) {
    // felt cap with a turned-up brim
    face(b, { beard: true });
    b.loft(TEAM("wool", 0.85), [[0.165, 0.09, 0.112, 0, -0.008, 0.75], [0.2, 0.094, 0.116, 0, -0.01, 0.95], [0.205, 0.082, 0.102, 0, -0.01, 0.7], [0.262, 0.07, 0.088, 0, -0.014], [0.292, 0.03, 0.04, 0, -0.02]], 10, { capBottom: false });
  },
  arming(b) {
    // quilted cap tied under the chin
    face(b, { cut: "none", hair: HAIR_DARK, beard: true });
    wrap(b, QUILT, [[0.04, 0.076, 0.082, 0, -0.012, 0.75], [0.12, 0.085, 0.102, 0, -0.01], [0.19, 0.086, 0.108, 0, -0.01], [0.24, 0.064, 0.084, 0, -0.012], [0.268, 0.02, 0.03, 0, -0.013]], 0.32);
  },
  hood(b) {
    // hood with a shoulder cape and a short tail
    face(b, { cut: "none" });
    mantle(b, TEAM("wool", 0.92), -0.13, 0.19);
    wrap(b, TEAM("wool"), [[0.0, 0.078, 0.082, 0, -0.004, 0.75], [0.08, 0.086, 0.102, 0, -0.012, 0.9], [0.17, 0.088, 0.112, 0, -0.012], [0.235, 0.066, 0.096, 0, -0.022], [0.275, 0.02, 0.04, 0, -0.045]], 0.26);
    b.at(0, 0.235, -0.1, -2.3).loft(TEAM("wool", 0.85), [[0, 0.036, 0.03], [0.09, 0.02, 0.018], [0.2, 0.008, 0.008, 0, -0.03]], 6).end();
  },
  mask(b) {
    // a cloth over nose and mouth against the fumes, and a tarred hood
    face(b, { cut: "none" });
    b.loft(TEAM("wool", 0.9), [[-0.02, 0.06, 0.066, 0, 0.01, 0.75], [0.04, 0.071, 0.088, 0, 0.012], [0.105, 0.077, 0.102, 0, 0.004]], 9, { capTop: false, capBottom: false });
    mantle(b, TAR, -0.13, 0.19);
    wrap(b, TAR, [[0.0, 0.082, 0.088, 0, -0.006, 0.8], [0.09, 0.089, 0.106, 0, -0.01], [0.17, 0.09, 0.114, 0, -0.01], [0.235, 0.068, 0.094, 0, -0.016], [0.272, 0.02, 0.036, 0, -0.03]], 0.24);
  },
  strawhat(b) {
    face(b, { skin: SKIN_DARK });
    b.loft(STRAW, [[0.158, 0.225, 0.235, 0, 0, 0.6], [0.176, 0.2, 0.21, 0, 0, 0.9], [0.19, 0.094, 0.115], [0.262, 0.08, 0.098], [0.283, 0.04, 0.05]], 13);
    b.loft(TEAM("wool"), [[0.188, 0.1, 0.12], [0.215, 0.094, 0.115]], 11, { capTop: false, capBottom: false });
  },
  kettle(b, stages) {
    face(b, { beard: true, cut: stages === 2 ? "short" : "none" });
    const hat = () => {
      b.loft(STEEL, [[0.142, 0.168, 0.185, 0, 0, 0.6], [0.152, 0.17, 0.187, 0, 0, 0.85], [0.182, 0.096, 0.116], [0.225, 0.088, 0.108], [0.268, 0.056, 0.07], [0.288, 0.012, 0.014]], 12);
      if (!b.low) for (const s of [1, -1]) b.rod(DARK_LEATHER, [s * 0.078, 0.15, 0.01], [0, 0.008, 0.05], 0.006, 0.006, 4);
    };
    if (stages === 2) b.only(0, 1, CHANNEL.health, hat);
    else hat();
  },
  nasal(b) {
    face(b, { beard: true, cut: "none" });
    mailCoif(b, 0.24, false);
    b.loft(STEEL, [[0.15, 0.094, 0.116, 0, -0.006, 0.8], [0.2, 0.088, 0.11, 0, -0.006], [0.255, 0.055, 0.07, 0, -0.008], [0.292, 0.01, 0.012, 0, -0.008]], 11, { capBottom: false });
    b.loft(BRASS, [[0.146, 0.098, 0.12, 0, -0.006], [0.168, 0.096, 0.118, 0, -0.006]], 11, { capTop: false, capBottom: false });
    b.at(0, 0.122, 0.118, -0.04).box(STEEL, 0.022, 0.075, 0.01).end();
  },
  sallet(b) {
    // the long-tailed helmet of the 15th century, visor up
    face(b, { cut: "none" });
    b.loft(STEEL, [[0.055, 0.075, 0.05, 0, -0.125, 0.7], [0.095, 0.092, 0.085, 0, -0.06, 0.85], [0.155, 0.096, 0.12, 0, -0.012], [0.215, 0.085, 0.108, 0, -0.012], [0.262, 0.045, 0.06, 0, -0.014], [0.28, 0.01, 0.014, 0, -0.014]], 11, { capBottom: false });
    b.at(0, 0.198, 0.075, -0.5).loft(DARK_STEEL, [[-0.03, 0.094, 0.05], [0.03, 0.086, 0.044]], 9).end();
    b.at(0, 0.27, -0.02).box(STEEL, 0.012, 0.026, 0.16).end();
    b.loft(TEAM("wool"), [[-0.03, 0.082, 0.084, 0, 0, 0.8], [0.025, 0.068, 0.07]], 9, { capTop: false, capBottom: false });
  },
  feather(b) {
    face(b, { hair: HAIR_DARK, beard: true });
    b.loft(TEAM("wool"), [[0.17, 0.142, 0.165, 0, 0, 0.6], [0.183, 0.144, 0.168, 0, 0, 0.85], [0.196, 0.092, 0.114, 0, -0.004], [0.255, 0.094, 0.112, 0, -0.01], [0.285, 0.05, 0.064, 0, -0.014]], 11);
    b.at(-0.088, 0.2, 0.01, -0.95, 0, 0.3).plate(mat("fur", 0xe8e0cc, { scale: 6 }), [[-0.004, 0], [0.018, 0.06], [0.026, 0.17], [0.006, 0.27], [-0.024, 0.18], [-0.018, 0.06]], 0.006, { bulge: 0.006 }).end();
  },
  barbute(b) {
    // one plate of steel, with a T-shaped opening
    mantle(b, CHAIN, -0.1, 0.165);
    b.loft(STEEL, [[-0.035, 0.088, 0.1, 0, 0.004, 0.75], [0.03, 0.084, 0.106, 0, 0.002, 0.9], [0.13, 0.092, 0.118, 0, -0.004], [0.205, 0.084, 0.11, 0, -0.008], [0.262, 0.046, 0.066, 0, -0.012], [0.285, 0.008, 0.02, 0, -0.012]], 12, { capBottom: false });
    b.at(0, 0.135, 0.108).box(VOID, 0.104, 0.022, 0.014).end();
    b.at(0, 0.06, 0.104).box(VOID, 0.02, 0.14, 0.012, { taper: 0.8 }).end();
    if (!b.low) b.at(0, 0.272, -0.012).box(STEEL, 0.01, 0.024, 0.18).end();
  },
  bascinet(b) {
    const visored = () => {
      mantle(b, CHAIN, -0.1, 0.17);
      skull(b);
      // the pointed visor that gave it the name "hounskull"
      b.at(0, 0.085, 0.052, PI / 2).loft(DARK_STEEL, [[0, 0.086, 0.088, 0, -0.012, 0.85], [0.06, 0.066, 0.066], [0.135, 0.016, 0.016, 0, 0.018]], 9).end();
      for (const s of [1, -1]) b.at(s * 0.036, 0.135, 0.108, 0.1, s * 0.4).box(VOID, 0.05, 0.01, 0.014).end();
    };
    b.only(0, 1, CHANNEL.health, visored);
    b.only(1, 9, CHANNEL.health, () => {
      face(b, { beard: true, cut: "none" });
      mailCoif(b);
    });
  },
  aventail(b) {
    // a leader's open bascinet with mail to the shoulders and a gilt circlet
    face(b, { hair: HAIR_GREY, beard: true, cut: "none" });
    mailCoif(b, 0.26, false);
    skull(b, 0.15);
    b.loft(BRASS, [[0.158, 0.1, 0.122, 0, -0.008], [0.182, 0.098, 0.12, 0, -0.008]], 11, { capTop: false, capBottom: false });
  },
  greathelm(b) {
    mantle(b, CHAIN, -0.1, 0.165);
    b.loft(STEEL, [[-0.03, 0.094, 0.11, 0, 0.004, 0.7], [0.07, 0.1, 0.122, 0, 0.004, 0.92], [0.145, 0.104, 0.126], [0.225, 0.09, 0.108, 0, -0.004], [0.265, 0.05, 0.062, 0, -0.006]], 12, { capBottom: false });
    for (const s of [1, -1]) b.at(s * 0.046, 0.143, 0.112, 0, s * 0.42).box(VOID, 0.07, 0.011, 0.014).end();
    b.at(0, 0.09, 0.122, 0.02).box(BRASS, 0.016, 0.22, 0.014).end();
    if (!b.low) for (const [x, y] of [[0.03, 0.05], [0.055, 0.05], [0.03, 0.08], [0.055, 0.08], [-0.03, 0.05], [-0.055, 0.05]]) b.at(x, y, 0.12 - Math.abs(x) * 0.35).box(VOID, 0.009, 0.009, 0.01).end();
    b.loft(TEAM("wool"), [[0.205, 0.1, 0.12, 0, -0.003], [0.24, 0.088, 0.106, 0, -0.004]], 11, { capTop: false, capBottom: false });
  },
  plumed(b) {
    // a champion's great bascinet: closed, rounded visor, and ostrich feathers falling back
    b.loft(STEEL, [[-0.1, 0.13, 0.135, 0, 0.004, 0.7], [-0.02, 0.094, 0.104, 0, 0.002, 0.85], [0.06, 0.096, 0.112, 0, 0]], 11, { capTop: false, capBottom: false });
    skull(b);
    b.at(0, 0.085, 0.05, PI / 2).loft(DARK_STEEL, [[0, 0.09, 0.092, 0, -0.012, 0.85], [0.06, 0.074, 0.076], [0.1, 0.036, 0.04, 0, 0.006]], 9).end();
    for (const s of [1, -1]) b.at(s * 0.038, 0.137, 0.108, 0.1, s * 0.4).box(VOID, 0.054, 0.011, 0.016).end();
    b.at(0, 0.29, -0.03, -0.75).loft(PLUME, [[-0.03, 0.012, 0.012], [0.08, 0.034, 0.03], [0.2, 0.046, 0.04, 0, -0.03], [0.33, 0.03, 0.03, 0, -0.11], [0.4, 0.008, 0.01, 0, -0.18]], 8).end();
  },
  miner(b) {
    // padded leather cap over a short hood, the dress of mine workers
    face(b, { skin: SKIN_DARK, beard: true, cut: "none" });
    mantle(b, TEAM("wool", 0.92), -0.12, 0.185);
    wrap(b, TEAM("wool"), [[0.0, 0.078, 0.082, 0, -0.004, 0.75], [0.1, 0.084, 0.102, 0, -0.012], [0.18, 0.084, 0.106, 0, -0.012]], 0.28);
    b.loft(LEATHER, [[0.158, 0.096, 0.12, 0, -0.008, 0.75], [0.18, 0.092, 0.115, 0, -0.008], [0.24, 0.07, 0.09, 0, -0.012], [0.278, 0.024, 0.032, 0, -0.014]], 10, { capBottom: false });
  },
};
/** The bowl of a bascinet, rising to a point behind the crown. */
function skull(b, from = 0.03) {
  b.loft(STEEL, [[from, 0.09, 0.104, 0, -0.012, 0.8], [Math.max(0.12, from + 0.02), 0.096, 0.118, 0, -0.008], [0.2, 0.084, 0.106, 0, -0.012], [0.262, 0.05, 0.066, 0, -0.024], [0.32, 0.006, 0.008, 0, -0.045]], 12, { capBottom: false });
}

// ---- weapons; grip at the origin, pointing along +Y; the edge or striking face looks along +Z ----
const blade = (b, m, len, wide, thick = 0.014) =>
  b.plate(m, [[-wide / 2, 0], [wide / 2, 0], [wide * 0.4, len * 0.82], [0, len], [-wide * 0.4, len * 0.82]], thick, { bulge: 0.004 });
const edge = (b, y, x = 0) => b.at(x, y, 0, 0, -PI / 2); // plates made after this have their +X along +Z
const sword = (b, len = 0.78) => {
  b.rod(DARK_LEATHER, [0, -0.055, 0], [0, 0.055, 0], 0.014, 0.015, 7).at(0, -0.075, 0).ball(BRASS, 0.026, 7, 0.9, 3).end();
  edge(b, 0.062).box(STEEL, 0.2, 0.02, 0.022).at(0, 0.008, 0);
  blade(b, STEEL, len, 0.052, 0.008).end().end();
};
const spear = (b, from, to, tip, r = 0.014) => {
  b.rod(WOOD, [0, from, 0], [0, to, 0], r, r * 0.85, 7);
  b.rod(DARK_STEEL, [0, to - 0.09, 0], [0, to + 0.02, 0], r + 0.005, r, 7);
  b.at(0, to, 0).plate(STEEL, [[-0.008, 0], [0.008, 0], [0.028, tip * 0.35], [0, tip], [-0.028, tip * 0.35]], 0.012, { bulge: 0.004 }).end();
};
/** The string is held by the bone at its middle, so it bends when the archer draws. */
const bow = (b, o, size) => {
  const n = b.low ? 4 : 6;
  const at = (i) => {
    const a = (i / n) * 2 - 1;
    return [0, a * size, -SIZE.brace * Math.pow(Math.abs(a), 1.7)];
  };
  const thick = (i) => 0.015 - 0.008 * Math.abs((i / n) * 2 - 1);
  b.on(o + H.off);
  for (let i = 0; i < n; i++) b.rod(size > 0.75 ? PALE_WOOD : WOOD, at(i), at(i + 1), Math.min(0.0119, thick(i)), Math.min(0.0119, thick(i + 1)), 5);
  b.loft(DARK_LEATHER, [[-0.06, 0.019, 0.019], [0.06, 0.019, 0.019]], 7);
  b.loft(BONE, [[-size, 0.0045, 0.0045, 0, -SIZE.brace], [0, 0.0045, 0.0045, 0, -SIZE.brace, 1, [o + H.string, 0, 0, -SIZE.brace]], [size, 0.0045, 0.0045, 0, -SIZE.brace]], 4);
};
const arrow = (b, tar = false) => {
  b.rod(PALE_WOOD, [0, -0.02, 0], [0, 0.7, 0], 0.006, 0.006, 5);
  b.at(0, 0.7, 0).plate(STEEL, [[-0.012, 0], [0.012, 0], [0, 0.05]], 0.008).end();
  if (tar) b.at(0, 0.64, 0).ball(TAR, 0.022, 6, 2, 3).end();
  if (!b.low) for (const a of [0, PI / 2]) b.at(0, 0.04, 0, 0, a).box(WHITE_LINEN, 0.04, 0.08, 0.003, { taper: 0.4 }).end();
};
const cloth = (b, m, w, h, { wave = 0.05, tail = false, cols = 4, rows = 3 } = {}) => {
  const pts = [];
  for (let r = 0; r <= rows; r++) {
    pts.push(Array.from({ length: cols + 1 }, (_, c) => {
      const u = c / cols;
      const v = r / rows;
      return [u * w, v * h - (tail ? u * h * 0.12 : 0), Math.sin(u * 5 + v * 1.3) * wave * u];
    }));
  }
  b.sheet(m, pts, (r, c) => 0.85 + 0.15 * Math.sin((c / cols) * 5 + 1.2));
};
const WEAPONS = {
  none() {},
  scythe(b) {
    // a slightly bent snath with two grips; the blade lies flat on the ground and points left
    b.rod(PALE_WOOD, [0, -0.52, 0], [0, 0.55, 0.03], 0.017, 0.018, 7).rod(PALE_WOOD, [0, 0.55, 0.03], [0, 1.3, 0], 0.018, 0.017, 7);
    b.at(0, 1.28, 0, -PI / 4).plate(DARK_STEEL, [[-0.03, 0.03], [-0.03, -0.05], [0.25, -0.045], [0.52, -0.09], [0.78, -0.22], [0.56, -0.02], [0.28, 0.035]], 0.008).end();
    b.rod(PALE_WOOD, [0, 0, 0], [-0.09, 0.0, 0.02], 0.013, 0.013, 6);
  },
  axe(b) {
    // a woodman's axe, taken to war
    b.rod(WOOD, [0, -0.2, 0], [0, 0.5, 0], 0.014, 0.013, 7);
    edge(b, 0.45).plate(STEEL, [[-0.045, -0.026], [0.03, -0.022], [0.12, -0.055], [0.135, 0], [0.12, 0.05], [0.03, 0.024], [-0.045, 0.026]], 0.024).end();
  },
  beardaxe(b) {
    b.rod(DARK_WOOD, [0, -0.2, 0], [0, 0.6, 0], 0.014, 0.014, 7);
    edge(b, 0.54).plate(DARK_STEEL, [[-0.03, -0.022], [0.05, -0.024], [0.075, -0.13], [0.15, -0.13], [0.175, -0.02], [0.155, 0.09], [0.05, 0.026], [-0.03, 0.026]], 0.022).end();
  },
  dagger(b) {
    // rondel dagger
    b.rod(DARK_WOOD, [0, -0.05, 0], [0, 0.05, 0], 0.013, 0.013, 6);
    for (const y of [-0.055, 0.055]) b.loft(BRASS, [[y - 0.006, 0.028, 0.028], [y + 0.006, 0.028, 0.028]], 8);
    edge(b, 0.06);
    blade(b, STEEL, 0.32, 0.028, 0.009).end();
  },
  sword: (b) => sword(b),
  mace(b) {
    b.rod(IRON, [0, -0.13, 0], [0, 0.46, 0], 0.012, 0.012, 7).rod(DARK_LEATHER, [0, -0.1, 0], [0, 0.05, 0], 0.016, 0.016, 7);
    b.at(0, 0.45, 0).loft(STEEL, [[-0.06, 0.016, 0.016], [0.06, 0.022, 0.022], [0.09, 0.006, 0.006]], 6);
    for (let i = 0; i < (b.low ? 2 : 3); i++) b.at(0, 0, 0, 0, (i * PI) / 3, 0).plate(STEEL, [[-0.018, -0.06], [0.018, -0.06], [0.055, 0.005], [0.022, 0.07], [-0.022, 0.07], [-0.055, 0.005]], 0.01).end();
    b.end();
  },
  spear: (b) => spear(b, -0.88, 1.12, 0.24),
  lance(b) {
    b.loft(TEAM("wood"), [[-0.55, 0.022, 0.022], [-0.14, 0.036, 0.036], [-0.06, 0.018, 0.018], [0.06, 0.018, 0.018], [0.14, 0.036, 0.036], [2.05, 0.014, 0.014]], 8);
    b.loft(STEEL, [[0.1, 0.095, 0.095, 0, 0, 0.8], [0.12, 0.088, 0.088], [0.2, 0.034, 0.034]], 10);
    b.at(0, 2.04, 0).plate(STEEL, [[-0.016, 0], [0.016, 0], [0.024, 0.05], [0, 0.18], [-0.024, 0.05]], 0.014, { bulge: 0.004 }).end();
    edge(b, 1.62);
    cloth(b, TEAM("wool"), 0.4, 0.2, { tail: true, rows: 2 });
    b.end();
  },
  halberd(b) {
    b.rod(DARK_WOOD, [0, -0.86, 0], [0, 1.02, 0], 0.017, 0.017, 7);
    edge(b, 0.9).plate(STEEL, [[-0.02, -0.07], [0.05, -0.06], [0.15, -0.14], [0.19, -0.13], [0.18, 0.07], [0.06, 0.09], [-0.02, 0.08]], 0.018, { bulge: 0.003 });
    b.plate(STEEL, [[-0.015, -0.03], [-0.015, 0.045], [-0.1, 0.03], [-0.17, -0.05], [-0.09, -0.015]], 0.016).end();
    b.at(0, 1.0, 0);
    blade(b, STEEL, 0.34, 0.03, 0.016).end();
    if (!b.low) for (const s of [1, -1]) b.at(s * 0.018, 0.68, 0).box(STEEL, 0.005, 0.34, 0.018).end(); // langets
  },
  maul(b) {
    // iron-bound wooden maul, like the ones archers used on fallen knights
    b.rod(WOOD, [0, -0.42, 0], [0, 0.86, 0], 0.019, 0.021, 7);
    b.at(0, 0.8, 0, PI / 2).loft(DARK_WOOD, [[-0.17, 0.086, 0.086, 0, 0, 0.85], [0, 0.094, 0.094], [0.17, 0.086, 0.086]], 11);
    for (const z of [-0.145, 0.145]) b.loft(IRON, [[z - 0.03, 0.097, 0.097], [z + 0.03, 0.097, 0.097]], 11);
    b.end();
  },
  pick(b) {
    b.rod(WOOD, [0, -0.22, 0], [0, 0.52, 0], 0.016, 0.017, 7);
    edge(b, 0.49).plate(IRON, [[-0.27, -0.075], [-0.1, -0.012], [0.1, -0.012], [0.27, -0.075], [0.11, 0.03], [-0.11, 0.03]], 0.028).end();
  },
  torch(b) {
    b.rod(DARK_WOOD, [0, -0.16, 0], [0, 0.36, 0], 0.014, 0.018, 7);
    b.at(0, 0.4, 0).loft(ROPE, [[-0.07, 0.02, 0.02], [-0.03, 0.036, 0.036], [0.05, 0.034, 0.034]], 7);
    b.loft(EMBER, [[0.03, 0.036, 0.036], [0.08, 0.04, 0.04], [0.15, 0.02, 0.02, 0.01], [0.2, 0.004, 0.004, 0.016]], 6).end();
  },
  banner(b) {
    b.rod(DARK_WOOD, [0, -0.62, 0], [0, 1.72, 0], 0.018, 0.016, 7);
    b.at(0, 1.72, 0).loft(BRASS, [[0, 0.02, 0.02], [0.03, 0.03, 0.03], [0.14, 0.004, 0.004]], 6).end();
    b.at(0, 0.88, -0.014, 0, PI / 2);
    cloth(b, TEAM("wool", 1.1), 0.95, 0.76, { wave: 0.07, cols: 6, rows: 3 });
    b.end();
    // a pale fleur in the field, on both sides
    for (const s of [1, -1]) b.at(s * 0.028, 1.24, -0.36, 0, (s * PI) / 2).plate(PALE_PAINT, [[-0.05, -0.17], [0.05, -0.17], [0.03, -0.02], [0.13, 0.05], [0.05, 0.06], [0, 0.19], [-0.05, 0.06], [-0.13, 0.05], [-0.03, -0.02]], 0.008).end();
  },
  pole: (b) => b.rod(PALE_WOOD, [0, -1.15, 0], [0, 1.65, 0], 0.019, 0.015, 7).loft(ROPE, [[-0.12, 0.022, 0.022], [0.62, 0.022, 0.022]], 7),
  javelin: (b) => spear(b, -0.55, 0.62, 0.13, 0.01),
  poker: (b) => b.rod(IRON, [0, -0.12, 0], [0, 0.55, 0], 0.009, 0.008, 6).rod(EMBER, [0, 0.55, 0], [0, 0.63, 0], 0.01, 0.006, 6),
  shovel(b) {
    // wooden spade with an iron shoe
    b.rod(WOOD, [0, -0.5, 0], [0, 0.62, 0], 0.016, 0.018, 7).at(0, -0.5, 0).box(WOOD, 0.12, 0.028, 0.028).end();
    b.at(0, 0.6, 0).plate(WOOD, [[-0.03, -0.03], [0.03, -0.03], [0.085, 0.05], [0.085, 0.2], [-0.085, 0.2], [-0.085, 0.05]], 0.016);
    b.at(0, 0.18, 0).plate(IRON, [[-0.092, 0], [0.092, 0], [0.085, 0.09], [0, 0.13], [-0.085, 0.09]], 0.02).end().end();
  },
  firepot(b) {
    b.at(0, 0.07, 0).loft(mat("brick", 0x7a4a30), [[-0.09, 0.04, 0.04, 0, 0, 0.7], [-0.04, 0.076, 0.076], [0.02, 0.08, 0.08], [0.07, 0.036, 0.036], [0.095, 0.042, 0.042]], 10);
    b.loft(ROPE, [[0.066, 0.042, 0.042], [0.084, 0.044, 0.044]], 8).rod(ROPE, [0, 0.09, 0], [0.03, 0.15, 0], 0.01, 0.008, 5).at(0.032, 0.16, 0).ball(EMBER, 0.018, 6, 1.6, 3).end().end();
  },
  sling(b) {
    for (const s of [1, -1]) b.rod(ROPE, [0, 0, 0], [s * 0.022, 0.52, 0], 0.005, 0.005, 4);
    b.at(0, 0.55, 0).ball(LEATHER, 0.042, 7, 0.8, 3).at(0, 0.016, 0).ball(STONE, 0.034, 7, 1, 3).end().end();
  },
  repeater(b) {
    // stock, magazine on top, and the lever that spans the bow
    b.at(0, 0.16, 0).box(DARK_WOOD, 0.042, 0.78, 0.055).end();
    b.at(0, -0.23, 0.01).box(DARK_WOOD, 0.05, 0.09, 0.12).end();
    b.at(0, 0.2, -0.085).box(WOOD, 0.05, 0.28, 0.12, { taper: 0.96 }).end();
    b.at(0, 0.2, -0.148).box(TEAM("wool"), 0.054, 0.1, 0.008).end();
    for (const s of [1, -1]) {
      b.rod(PALE_WOOD, [0, 0.5, -0.01], [s * 0.2, 0.47, -0.01], 0.016, 0.013, 6).rod(PALE_WOOD, [s * 0.2, 0.47, -0.01], [s * 0.37, 0.38, -0.01], 0.013, 0.007, 6);
      b.rod(BONE, [s * 0.37, 0.38, -0.01], [0, 0.22, -0.034], 0.004, 0.004, 4);
      b.rod(IRON, [s * 0.034, 0.12, -0.1], [s * 0.034, -0.08, -0.17], 0.008, 0.008, 5);
    }
    b.rod(IRON, [-0.034, -0.08, -0.17], [0.034, -0.08, -0.17], 0.009, 0.009, 5);
  },
};

// ---- shields; centre at the origin, facing +Z ----
const broken = (b, face_, holes) => {
  // three looks: whole, a corner knocked off, badly broken
  b.only(0, 1, holes, () => face_(0));
  b.only(1, 2, holes, () => face_(1));
  b.only(2, 9, holes, () => face_(2));
};
const outline = (points, stage) => {
  if (!stage) return points;
  const n = points.length;
  return points.map(([x, y], i) => {
    const k = stage === 1 ? (i === 1 ? 0.45 : 1) : [0.35, 0.8, 0.5, 0.95, 0.6][i % 5] + (i > n / 2 ? 0.15 : 0);
    return [x * k, y * k];
  });
};
/** mark: what is painted on it, as outlines on the face. */
function board(b, points, m, { rim = DARK_LEATHER, boss = false, bulge = 0.05, thick = 0.018, back = WOOD, mark = [] }, stage = 0) {
  const o = outline(points, stage);
  b.plate(rim, o.map(([x, y]) => [x * 1.03, y * 1.025]), thick * 0.8, { bulge: bulge * 0.5, back });
  b.at(0, 0, 0.008).plate(m, o, thick, { bulge, frontOnly: true }).end();
  if (boss && stage < 2) b.at(0, 0, bulge + 0.008, PI / 2).loft(STEEL, [[0, 0.085, 0.085, 0, 0, 0.8], [0.014, 0.058, 0.058], [0.058, 0.018, 0.018]], 9).end();
  if (!b.low && stage < 2) for (const [w, h, y] of mark) b.at(0, y, thick / 2 + 0.006 + bulge * 0.62).box(PALE_PAINT, w, h, bulge * 0.95).end();
}
const round = (r, n = 10) => Array.from({ length: n }, (_, i) => [Math.sin((-i / n) * PI * 2) * r, Math.cos((i / n) * PI * 2) * r]);
const SHIELDS = {
  round: (b) => board(b, round(0.29, 12), TEAM("wood"), { boss: true, bulge: 0.04 }),
  "round-old": (b) => broken(b, (s) => s < 2 && board(b, round(0.4, 12), TEAM("wood", 0.85), { boss: true, bulge: 0.02 }, s), CHANNEL.shield),
  heater: (b) => board(b, [[0, 0.29], [-0.22, 0.28], [-0.22, 0.02], [-0.14, -0.18], [0, -0.34], [0.14, -0.18], [0.22, 0.02], [0.22, 0.28]], TEAM("wood"), { bulge: 0.05, mark: [[0.05, 0.42, 0.03], [0.3, 0.05, 0.1]] }),
  "kite-large": (b) => broken(b, (s) => board(b, [[0, 0.55], [-0.2, 0.5], [-0.3, 0.32], [-0.29, 0.05], [-0.17, -0.35], [0, -0.68], [0.17, -0.35], [0.29, 0.05], [0.3, 0.32], [0.2, 0.5]], TEAM("wood"), { boss: true, bulge: 0.07, mark: [[0.05, 0.26, 0.24], [0.05, 0.26, -0.24]] }, s), CHANNEL.health),
  tower: (b) => broken(b, (s) => board(b, [[0, 0.68], [-0.32, 0.64], [-0.35, 0], [-0.33, -0.62], [0, -0.66], [0.33, -0.62], [0.35, 0], [0.32, 0.64]], TEAM("wood", 1), { rim: STEEL, bulge: 0.09, thick: 0.026, mark: [[0.07, 0.8, 0], [0.4, 0.07, 0.12]] }, s), CHANNEL.health),
  pavise: (b) => broken(b, (s) => {
    if (s === 2) return;
    // the raised keel down the middle makes it a pavise
    board(b, [[0, 0.62], [-0.28, 0.58], [-0.32, 0], [-0.3, -0.62], [0, -0.64], [0.3, -0.62], [0.32, 0], [0.28, 0.58]], TEAM("wood"), { bulge: 0.03 }, s);
    b.at(0, -0.01, 0.045).box(TEAM("wood", 0.85), 0.12, 1.2, 0.06, { taper: 0.92 }).end();
    if (!b.low) for (const x of [-0.18, 0.18]) b.at(x, 0, 0.03).box(PALE_PAINT, 0.035, 0.95, 0.012).end();
  }, CHANNEL.shield),
};

// ---- things on the back or beside the unit ----
const EXTRAS = {
  quiver(b, o) {
    // worn at the right hip, where the hand finds the arrows
    b.on(o + H.back).at(-0.1, 0.02, -0.03, 0.12, 0, 0.38).loft(LEATHER, [[-0.36, 0.034, 0.03, 0, 0, 0.7], [0.1, 0.05, 0.042]], 8, { capTop: false });
    for (const [x, z] of [[0.022, 0.008], [-0.022, 0.012], [0.004, -0.018]]) {
      b.rod(PALE_WOOD, [x * 0.6, -0.05, z * 0.6], [x * 1.3, 0.2, z * 1.3], 0.006, 0.006, 4);
      b.at(x * 1.3, 0.18, z * 1.3, 0, x * 40).box(WHITE_LINEN, 0.036, 0.075, 0.005, { taper: 0.6 }).end();
    }
    b.end();
  },
  javelins(b, o) {
    for (const [x, y, z] of [[0.012, 0, 0], [-0.012, 0.06, 0.008], [0, -0.05, -0.016]]) b.on(o + H.off).at(x, y, z, x * 3, 0, z * 3) && (spear(b, -0.55, 0.62, 0.13, 0.009), b.end());
  },
  tarpot(b, o) {
    b.on(o + H.hips).at(-0.34, -SIZE.hip, 0.24).loft(IRON, [[0.07, 0.06, 0.06, 0, 0, 0.6], [0.11, 0.12, 0.12, 0, 0, 0.8], [0.22, 0.13, 0.13], [0.27, 0.105, 0.105], [0.285, 0.118, 0.118]], 11);
    b.loft(mat("plain", 0x0d0a08, { shine: 0.9 }), [[0.275, 0.1, 0.1], [0.288, 0.095, 0.095]], 9);
    for (const a of [0.5, 2.6, 4.7]) b.rod(IRON, [Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13], [Math.sin(a) * 0.09, 0.12, Math.cos(a) * 0.09], 0.012, 0.012, 5);
    b.end();
  },
  pouch(b, o) {
    b.on(o + H.hips).at(0.2, -0.09, 0.05, 0, 0.6).box(LEATHER, 0.14, 0.14, 0.07, { taper: 0.85 }).at(0, 0.03, 0.036).box(DARK_LEATHER, 0.13, 0.07, 0.01).end().end();
    sash(b, o, DARK_LEATHER, 1, 0.014, -1, 0, 0.015);
  },
  cape(b, o) {
    b.on(o + H.back).at(0, 0.07, 0.03, 0.06);
    const pts = Array.from({ length: 4 }, (_, r) => Array.from({ length: 6 }, (_, c) => {
      const u = c / 5 - 0.5;
      const v = r / 3;
      return [u * (0.4 + v * 0.34), -v * 1.12, -0.03 - v * 0.14 + Math.cos(u * 19) * 0.028 * v - u * u * -0.35];
    })).reverse();
    b.sheet(TEAM("wool", 0.95), pts, (r, c) => (0.7 + r * 0.1) * (c % 2 ? 1 : 0.86)).end();
    b.on(o + H.torso).loft(TEAM("wool"), [[0.38, 0.235, 0.16, 0, -0.012, 0.85], [0.46, 0.18, 0.13, 0, -0.01], [0.515, 0.085, 0.085]], 9, { capBottom: false, capTop: false });
    b.at(0, 0.47, 0.125).ball(BRASS, 0.022, 5, 1, 2).end();
  },
  "cape-horn"(b, o) {
    EXTRAS.cape(b, o);
    // an ox horn on a strap
    b.on(o + H.hips).at(0.2, -0.06, 0.1, 0.2, 0, 1.9).loft(BONE, [[-0.14, 0.012, 0.012, -0.03], [-0.04, 0.02, 0.02], [0.08, 0.03, 0.03], [0.16, 0.042, 0.042, -0.03]], 5).loft(BRASS, [[0.145, 0.044, 0.044, -0.026], [0.168, 0.046, 0.046, -0.033]], 5).end();
  },
  brazier(b, o) {
    b.on(o + H.hips).at(0, -SIZE.hip, 0.72);
    for (let i = 0; i < 3; i++) b.rod(IRON, [Math.sin(i * 2.1) * 0.25, 0, Math.cos(i * 2.1) * 0.25], [Math.sin(i * 2.1) * 0.17, 0.62, Math.cos(i * 2.1) * 0.17], 0.013, 0.013, 5);
    b.loft(IRON, [[0.48, 0.13, 0.13, 0, 0, 0.6], [0.52, 0.18, 0.18], [0.7, 0.235, 0.235]], 11, { capTop: false });
    b.loft(DARK_STEEL, [[0.69, 0.242, 0.242], [0.715, 0.242, 0.242]], 11, { capTop: false, capBottom: false });
    b.at(0, 0.66, 0).ball(EMBER, 0.2, 9, 0.35, 3).end();
    for (let i = 0; i < (b.low ? 4 : 9); i++) b.at(Math.sin(i * 2.4) * 0.055 * Math.sqrt(i), 0.725 - i * 0.004, Math.cos(i * 2.4) * 0.055 * Math.sqrt(i), i, i * 2, 0).box(TAR, 0.075, 0.05, 0.06).end();
    b.end();
  },
  keg(b, o) {
    b.on(o + H.hips).at(0.38, -SIZE.hip + 0.17, 0.3);
    barrel(b, 0.135, 0.34);
    b.end();
  },
  "keg-back"(b, o) {
    b.on(o + H.back).at(0, -0.12, -0.13);
    barrel(b, 0.15, 0.4);
    b.rod(ROPE, [0, 0.2, 0], [0.03, 0.3, 0.02], 0.009, 0.008, 5).at(0.032, 0.31, 0.02).ball(EMBER, 0.02, 6, 1.4, 3).end().end();
    for (const s of [1, -1]) b.on(o + H.torso).rod(DARK_LEATHER, [s * 0.12, 0.47, -0.02], [s * 0.11, 0.2, 0.135], 0.016, 0.016, 5);
  },
  pack(b, o) {
    b.on(o + H.back).at(0, -0.1, -0.075).box(LEATHER, 0.3, 0.34, 0.16, { taper: 0.9 }).at(0, 0.21, 0, 0, 0, PI / 2).loft(TEAM("wool", 0.9), [[-0.2, 0.062, 0.062], [0.2, 0.062, 0.062]], 9).end().end();
    b.rod(WOOD, [-0.16, -0.36, -0.18], [-0.12, 0.34, -0.18], 0.014, 0.014, 6).at(-0.12, 0.34, -0.18).plate(IRON, [[-0.07, 0], [0.07, 0], [0.075, 0.12], [0, 0.18], [-0.075, 0.12]], 0.014).end();
    for (const s of [1, -1]) b.on(o + H.torso).rod(DARK_LEATHER, [s * 0.12, 0.47, -0.02], [s * 0.11, 0.2, 0.135], 0.014, 0.014, 5);
  },
};
function barrel(b, r, h) {
  b.loft(WOOD, [[-h / 2, r * 0.84, r * 0.84, 0, 0, 0.7], [0, r, r], [h / 2, r * 0.84, r * 0.84]], 11);
  for (const y of [-h * 0.32, h * 0.32]) b.loft(IRON, [[y - 0.018, r * 0.94, r * 0.94], [y + 0.018, r * 0.94, r * 0.94]], 11, { capTop: false, capBottom: false });
}
const ladderShape = (b, len) => {
  for (const s of [-1, 1]) b.rod(PALE_WOOD, [s * 0.17, 0, 0], [s * 0.17, len, 0], 0.02, 0.02, 5);
  for (let y = 0.15; y < len; y += 0.28) b.rod(WOOD, [-0.17, y, 0], [0.17, y, 0], 0.012, 0.012, 5);
};

const BIG = new Set(["kite-large", "tower", "pavise"]);
const BOTH_HANDS = new Set(["scythe", "shovel", "halberd", "maul", "banner", "pole", "repeater", "shortbow", "longbow"]);
/** crew: this person works a machine, so both hands are closed around its handles. */
function person(b, o, spec, crew = false) {
  const build = BUILD[spec.body] ?? BUILD.light;
  const { weapon } = spec;
  const left = crew || BOTH_HANDS.has(weapon) || !!spec.shield || weapon === "ladder" || spec.extra === "javelins";
  body(b, o, spec, build, [left, crew || weapon !== "none"]);
  b.on(o + H.head);
  (HEADS[spec.head] ?? HEADS.bare)(b, spec.stages);
  if (weapon === "shortbow" || weapon === "longbow") {
    bow(b, o, weapon === "longbow" ? 0.92 : 0.66);
    b.on(o + H.prop);
    arrow(b, spec.extra === "tarpot");
    EXTRAS.quiver(b, o);
  } else if (weapon === "ladder") {
    // on edge over the shoulder; gone once it is placed or broken
    b.on(o + H.prop);
    b.only(0, 2, CHANNEL.shield, () => {
      b.at(0, -1.2, 0.17, 0, PI / 2);
      ladderShape(b, 2.4);
      b.end();
    });
    b.only(2, 9, CHANNEL.shield, () => WEAPONS.axe(b));
    b.on(o + H.off);
    WEAPONS.dagger(b);
  } else {
    b.on(o + H.prop);
    (WEAPONS[weapon] ?? WEAPONS.none)(b);
    if (weapon !== "sword" && weapon !== "dagger" && (spec.body === "heavy" || spec.body === "medium") && !b.low && !crew) sidearm(b, o);
  }
  if (spec.shield && SHIELDS[spec.shield]) {
    // the fist holds the grip near the edge of a big shield, or right behind a small one
    const big = BIG.has(spec.shield);
    b.on(o + H.off).at(big ? -0.08 : -0.02, big ? -0.04 : 0, 0.065);
    SHIELDS[spec.shield](b);
    b.end();
  }
  if (spec.extra && EXTRAS[spec.extra]) EXTRAS[spec.extra](b, o);
  return build.scale;
}
/** A sheathed sword at the left hip. */
function sidearm(b, o) {
  b.on(o + H.hips).at(0.215, 0.04, 0.03, 0.5, 0, 0.08).at(0, -0.36, 0).box(DARK_LEATHER, 0.02, 0.72, 0.042, { taper: 1.15 }).end().at(0, 0.01, 0).box(STEEL, 0.018, 0.018, 0.17).at(0, 0.07, 0).box(DARK_LEATHER, 0.022, 0.12, 0.024).end().end().end();
}

// ---- machines and mounts ----
const wheel = (b, r, x) => {
  b.at(x, 0, 0, 0, 0, PI / 2);
  b.loft(DARK_WOOD, [[-0.045, r, r], [0.045, r, r]], 12);
  b.loft(IRON, [[-0.05, r * 1.04, r * 1.04], [0.05, r * 1.04, r * 1.04]], 12, { capTop: false, capBottom: false });
  if (!b.low) for (let i = 0; i < 3; i++) for (const y of [-0.05, 0.05]) b.at(0, y, 0, 0, (i * PI) / 3, 0).box(PALE_WOOD, r * 1.8, 0.02, 0.05).end();
  b.loft(IRON, [[-0.09, 0.06, 0.06], [0.09, 0.06, 0.06]], 7).end();
};
const BODIES = {
  horse(b, spec) {
    person(b, 0, { ...spec, body: "heavy" });
    const hide = HORSEHIDE;
    const dark = mat("fur", 0x2c1d13, { scale: 1.2 });
    b.on(HORSE.body);
    // barrel, croup and chest of a strong riding horse, about 1.55 m at the withers
    b.at(0, 0, 0, PI / 2).loft(hide, [[-0.86, 0.05, 0.08, 0, -0.1, 0.85], [-0.78, 0.16, 0.19, 0, -0.07], [-0.56, 0.24, 0.28, 0, -0.05], [-0.15, 0.25, 0.27, 0, 0.02], [0.25, 0.23, 0.28, 0, 0.01], [0.56, 0.2, 0.27, 0, -0.03], [0.72, 0.1, 0.17, 0, -0.04]], 12).end();
    // caparison: a long cloth in the team colour, open in front of the saddle
    const wave = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
    for (const [z0, z1, len, dip] of [[-0.9, -0.16, 0.74, 0.1], [0.12, 0.8, 0.7, 0.16]]) {
      for (const s of [1, -1]) {
        const pts = [0, 0.33, 0.66, 1].map((v) => wave(6, (u) => {
          const z = z0 + (z1 - z0) * u;
          const end = Math.max(0, Math.abs(z + 0.03) - 0.5) / 0.4; // closes round the chest and the tail
          const fold = Math.sin(u * 16 + z0) * 0.016 * v;
          return [s * ((0.265 + v * 0.05) * Math.sqrt(Math.max(0.04, 1 - end * end * 0.85)) + fold), 0.17 - v * len - dip * end * (1 - v) + Math.sin(u * 22) * 0.025 * v, z];
        }));
        b.sheet(TEAM("wool"), pts, (r, c) => (1 - r * 0.1) * (c % 2 ? 1 : 0.88));
      }
    }
    b.at(0, 0, 0, PI / 2).loft(TEAM("wool"), [[-0.84, 0.1, 0.1, 0, -0.13, 0.9], [-0.76, 0.18, 0.18, 0, -0.1], [-0.55, 0.262, 0.25, 0, -0.09], [-0.15, 0.272, 0.24, 0, -0.03], [0.25, 0.255, 0.25, 0, -0.04], [0.56, 0.22, 0.25, 0, -0.06], [0.74, 0.12, 0.17, 0, -0.06]], 12).end();
    // war saddle with high bows in front and behind
    b.at(0, 0.255, -0.03).box(DARK_LEATHER, 0.3, 0.07, 0.46, { taper: 0.85 }).end();
    b.at(0, 0.36, 0.2, -0.2).box(TEAM("leather", 0.9), 0.3, 0.2, 0.05, { taper: 0.7 }).end();
    b.at(0, 0.38, -0.27, 0.2).box(TEAM("leather", 0.9), 0.36, 0.24, 0.05, { taper: 0.75 }).end();
    b.on(HORSE.neck);
    b.at(0, 0, 0, 0.72).loft(TEAM("wool"), [[-0.2, 0.15, 0.25, 0, -0.02, 0.85], [0.08, 0.14, 0.22], [0.36, 0.1, 0.165], [0.62, 0.078, 0.115, 0, 0.01]], 10).end();
    // head: broad cheeks, a long straight nose and soft muzzle, under a steel chamfron
    b.at(0, 0.5, 0.42, 2.35);
    b.loft(hide, [[-0.09, 0.05, 0.07, 0, 0.03], [0.02, 0.082, 0.115, 0, 0.02], [0.14, 0.078, 0.105, 0, 0.012], [0.3, 0.052, 0.066, 0, -0.012], [0.42, 0.05, 0.056, 0, -0.012], [0.48, 0.034, 0.036, 0, -0.008]], 9);
    b.loft(STEEL, [[-0.08, 0.044, 0.03, 0, -0.055, 0.9], [0.05, 0.07, 0.045, 0, -0.075], [0.2, 0.05, 0.036, 0, -0.062], [0.36, 0.034, 0.026, 0, -0.052]], 8);
    if (!b.low) {
      for (const s of [1, -1]) b.at(s * 0.077, 0.07, -0.035).ball(EYE, 0.017, 6, 1, 3).end().at(s * 0.036, 0.44, -0.035).box(EYE, 0.012, 0.024, 0.016).end();
      b.loft(DARK_LEATHER, [[0.27, 0.062, 0.076, 0, -0.012], [0.295, 0.061, 0.074, 0, -0.012]], 8, { capTop: false, capBottom: false });
    }
    b.end();
    for (const s of [1, -1]) {
      b.at(s * 0.045, 0.555, 0.36, 0.15, 0, s * -0.15).loft(hide, [[0, 0.024, 0.016], [0.06, 0.026, 0.016], [0.125, 0.004, 0.004]], 6).end();
      b.rod(DARK_LEATHER, [s * 0.062, 0.28, 0.66], [s * 0.13, 0.17, -0.18], 0.008, 0.008, 4); // reins
    }
    b.at(0, 0.27, 0.06, 0.72).box(dark, 0.03, 0.62, 0.09).end();
    for (const [up, low, hind] of [[HORSE.fl, HORSE.fl2, 0], [HORSE.fr, HORSE.fr2, 0], [HORSE.bl, HORSE.bl2, 1], [HORSE.br, HORSE.br2, 1]]) {
      const drop = hind ? 0.55 : 0.5;
      const back = hind ? -0.06 : 0;
      const joint = [low, 0, -drop, back];
      b.on(up).loft(hide, [
        [0.1, hind ? 0.1 : 0.08, hind ? 0.17 : 0.13], [-0.18, hind ? 0.085 : 0.07, hind ? 0.12 : 0.085, 0, hind ? 0.02 : 0], [-drop + 0.1, 0.05, 0.06, 0, back * 0.7],
        [-drop - 0.03, 0.045, 0.055, 0, back, 1, joint], [-drop - 0.14, 0.03, 0.034, 0, back, 1, joint], [-drop - 0.33, 0.029, 0.033, 0, back, 1, joint], [-drop - 0.4, 0.042, 0.046, 0, back + 0.006, 0.9, joint],
      ], 8, { capTop: false });
      b.on(low).loft(mat("plain", 0x1d1712), [[-(hind ? 0.53 : 0.52), 0.062, 0.07, 0, 0.02, 0.8], [-0.4, 0.044, 0.05, 0, 0.008]], 8);
    }
    b.on(HORSE.tail).at(0, 0, 0, 0.3).loft(dark, [[0.02, 0.026, 0.026], [-0.12, 0.05, 0.045], [-0.4, 0.06, 0.05], [-0.78, 0.014, 0.014]], 8).end();
    return 1.06;
  },
  ballista(b, spec, k) {
    person(b, 0, { ...spec, body: "medium", weapon: "none" }, true);
    b.on(k);
    b.at(0, 0.36, 0);
    b.box(DARK_WOOD, 0.16, 0.12, 1.3);
    for (const z of [-0.45, 0.45]) b.at(0, -0.1, z).box(WOOD, 0.75, 0.1, 0.12).end();
    for (const s of [1, -1]) b.rod(WOOD, [s * 0.3, -0.3, 0.45], [s * 0.08, 0.35, 0.3], 0.045).rod(WOOD, [s * 0.3, -0.3, -0.45], [s * 0.08, 0.2, -0.2], 0.04);
    b.at(0, 0.42, 0.12).box(PALE_WOOD, 0.13, 0.1, 1.5).end();
    // the frame with its two bundles of twisted rope, which drive the arms
    for (const y of [0.29, 0.67]) {
      b.at(0, y, 0.5).box(TEAM("wood"), 0.68, 0.07, 0.2).end();
      for (const s of [1, -1]) b.at(s * 0.2, y + (y > 0.5 ? 0.05 : -0.05), 0.5).loft(IRON, [[-0.025, 0.075, 0.075], [0.025, 0.075, 0.075]], 9).end();
    }
    for (const s of [1, -1]) {
      b.at(s * 0.2, 0.48, 0.5).loft(ROPE, [[-0.17, 0.05, 0.05], [0, 0.062, 0.062], [0.17, 0.05, 0.05]], 9, { capTop: false, capBottom: false }).end();
      b.at(s * 0.31, 0.48, 0.5).box(DARK_WOOD, 0.05, 0.34, 0.16).end();
      b.at(s * 0.095, 0.48, 0.5).box(DARK_WOOD, 0.04, 0.34, 0.12).end();
    }
    b.at(0, 0.42, -0.6, 0, 0, PI / 2).loft(WOOD, [[-0.2, 0.05, 0.05], [0.2, 0.05, 0.05]], 7).end();
    b.end();
    for (const s of [1, -1]) {
      b.on(k + (s > 0 ? 1 : 2)).at(0, 0, 0, 0, 0, 0).rod(PALE_WOOD, [0, 0, 0], [s * 0.62, 0, 0.04], 0.045, 0.026).rod(ROPE, [s * 0.62, 0, 0.04], [s * -0.2, -0.02, -0.35], 0.01, 0.01, 3).end();
    }
    b.on(k + 3).at(0, 0, 0, PI / 2);
    b.rod(PALE_WOOD, [0, -0.6, 0], [0, 0.55, 0], 0.026).at(0, 0.53, 0);
    blade(b, STEEL, 0.24, 0.1, 0.03).end().at(0, -0.5, 0).box(TEAM("wool"), 0.14, 0.18, 0.012).box(TEAM("wool"), 0.012, 0.18, 0.14).end().end();
    return 1;
  },
  catapult(b, spec, k) {
    person(b, 0, { ...spec, body: "light", weapon: "none" }, true);
    b.on(k);
    for (const s of [1, -1]) {
      b.at(s * 0.36, 0.24, 0).box(DARK_WOOD, 0.12, 0.14, 1.65).end();
      b.rod(WOOD, [s * 0.36, 0.28, -0.35], [s * 0.36, 1.05, 0.1], 0.05).rod(WOOD, [s * 0.36, 0.28, 0.6], [s * 0.36, 1.05, 0.1], 0.05);
      for (const z of [-0.6, 0.6]) b.at(s * 0.46, 0.2, z).at(0, 0, 0, 0, 0, PI / 2).loft(DARK_WOOD, [[-0.04, 0.2, 0.2], [0.04, 0.2, 0.2]], 10).loft(IRON, [[-0.05, 0.06, 0.06], [0.05, 0.06, 0.06]], 6).end().end();
    }
    for (const z of [-0.7, 0, 0.72]) b.at(0, 0.24, z).box(WOOD, 0.72, 0.1, 0.11).end();
    b.at(0, 1.05, 0.1, 0, 0, PI / 2).loft(DARK_WOOD, [[-0.45, 0.055, 0.055], [0.45, 0.055, 0.055]], 7).end();
    b.at(0, 1.05, 0.17).box(TEAM("wool"), 0.6, 0.16, 0.12).end();
    b.at(0, 0.36, 0, 0, 0, PI / 2).loft(ROPE, [[-0.3, 0.085, 0.085], [0.3, 0.085, 0.085]], 8).end();
    b.on(k + 1).rod(PALE_WOOD, [0, 0, 0], [0, 1.15, 0], 0.055, 0.04).at(0, 1.2, 0.03).loft(IRON, [[-0.06, 0.08, 0.08], [0.02, 0.17, 0.17]], 8).end();
    b.on(k + 2).at(0, 0.02, 0.06).ball(STONE, 0.16, 7).end();
    return 1;
  },
  wagon(b, spec, k, humans) {
    for (let h = 0; h < humans; h++) person(b, h * HUMAN, { ...spec, body: "light", weapon: "none" }, true);
    b.on(k);
    b.at(0, 0.62, 0.05).box(DARK_WOOD, 0.95, 0.12, 1.6).end();
    b.at(0, 1.0, 0.05).box(WOOD, 1.0, 0.7, 1.62, { taper: 0.94 }).end();
    // roof of planks and hide
    for (const s of [1, -1]) b.at(s * 0.27, 1.5, 0.05, 0, 0, s * -0.7).box(TEAM("leather"), 0.72, 0.06, 1.72).end();
    b.at(0, 1.71, 0.05).box(DARK_WOOD, 0.08, 0.08, 1.8).end();
    for (const z of [-0.74, 0.84]) b.at(0, 1.34, z).plate(DARK_WOOD, [[-0.47, 0], [0.47, 0], [0, 0.38]], 0.04).end(); // gables
    for (const s of [1, -1]) for (const z of [-0.4, 0.4]) {
      b.at(s * 0.52, 1.0, z + 0.05, 0, (s * PI) / 2);
      board(b, round(0.24, 8), TEAM("wood", 1.05), { boss: true, bulge: 0.03 });
      b.end();
    }
    // iron-shod front with spikes
    b.at(0, 0.95, 0.88).box(IRON, 1.04, 0.66, 0.08).end();
    for (let i = 0; i < 6; i++) b.at(-0.4 + (i % 3) * 0.4, 0.78 + Math.floor(i / 3) * 0.36, 0.9, PI / 2).loft(STEEL, [[0, 0.05, 0.05], [0.34, 0.004, 0.004]], 5).end();
    b.rod(DARK_WOOD, [-0.45, 0.85, -0.75], [-0.45, 0.85, -1.15], 0.03).rod(DARK_WOOD, [0.45, 0.85, -0.75], [0.45, 0.85, -1.15], 0.03).rod(DARK_WOOD, [-0.5, 0.88, -1.12], [0.5, 0.88, -1.12], 0.03);
    for (const w of [1, 2]) {
      b.on(k + w);
      wheel(b, 0.36, 0.58);
      wheel(b, 0.36, -0.58);
    }
    b.on(k + 3).at(0, 0, 0, 0, 0, PI / 2).loft(DARK_WOOD, [[-0.42, 0.2, 0.2], [0.42, 0.2, 0.2]], 9);
    if (!b.low) for (let i = 0; i < 10; i++) b.at(0, -0.3 + (i % 4) * 0.2, 0, 0, i * 1.9, 0).at(0, 0, 0.18, PI / 2).loft(STEEL, [[0, 0.03, 0.03], [0.13, 0.004, 0.004]], 4).end().end();
    b.end();
    return 1.02;
  },
  ram(b, spec, k, humans) {
    for (let h = 0; h < humans; h++) person(b, h * HUMAN, { ...spec, body: "light", weapon: "none" }, true);
    b.on(k);
    for (const s of [1, -1]) {
      b.at(s * 0.5, 0.42, 0).box(DARK_WOOD, 0.1, 0.14, 2.3).end();
      for (const z of [-0.95, 0, 0.95]) b.rod(WOOD, [s * 0.5, 0.45, z], [0, 1.72, z], 0.045);
      b.at(s * 0.3, 1.32, 0, 0, 0, s * -1.17).box(mat("leather", 0x7a5c3c), 0.95, 0.05, 2.45).end();
      b.at(s * 0.36, 1.26, 0, 0, 0, s * -1.17).box(TEAM("wool"), 0.7, 0.05, 0.55).end();
    }
    b.at(0, 1.75, 0).box(DARK_WOOD, 0.09, 0.09, 2.5).end();
    for (const w of [1, 2]) {
      b.on(k + w);
      wheel(b, 0.3, 0.6);
      wheel(b, 0.3, -0.6);
    }
    b.on(k + 3).at(0, 0, 0, PI / 2).loft(WOOD, [[-1.2, 0.14, 0.14], [1.15, 0.16, 0.16]], 9).loft(IRON, [[1.1, 0.19, 0.19], [1.35, 0.17, 0.17], [1.5, 0.08, 0.08]], 8);
    for (const y of [-0.7, 0.1, 0.75]) b.loft(IRON, [[y - 0.04, 0.165, 0.165], [y + 0.04, 0.168, 0.168]], 9, { capTop: false, capBottom: false });
    b.end();
    for (const z of [-0.75, 0.75]) b.rod(ROPE, [0.1, 0.1, z], [0.05, 0.85, z], 0.014, 0.014, 3).rod(ROPE, [-0.1, 0.1, z], [-0.05, 0.85, z], 0.014, 0.014, 3);
    return 1;
  },
  caltrops(b, spec, k) {
    // the engineer lays them, then leaves
    b.only(0, 1, CHANNEL.flag, () => {
      person(b, 0, { ...spec, body: "light" });
      b.on(H.off).at(0, -0.12, 0).loft(LEATHER, [[-0.14, 0.12, 0.12, 0, 0, 0.7], [0.08, 0.09, 0.09]], 7).end();
    });
    b.on(k);
    const n = b.low ? 10 : 18;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 0.16 + Math.sqrt(i / n) * 0.78;
      b.at(Math.cos(a) * r, 0.02, Math.sin(a) * r * 0.95, 0, i * 1.7);
      for (const t of [0, 2.1, 4.2]) b.rod(STEEL, [0, 0.06, 0], [Math.sin(t) * 0.12, 0, Math.cos(t) * 0.12], 0.018, 0.004, 3);
      b.rod(STEEL, [0, 0.05, 0], [0, 0.2, 0], 0.02, 0.003, 3).end();
    }
    b.rod(DARK_WOOD, [0.6, 0, -0.8], [0.6, 0.85, -0.8], 0.024).at(0.6, 0.55, -0.8, 0, PI / 2);
    cloth(b, TEAM("wool", 1.1), 0.42, 0.28, { tail: true, rows: 2 });
    b.end();
    return 1;
  },
};

const RIGS = {
  horse: () => makeRig({ horse: true }),
  ballista: () => makeRig({ stand: [[0, 0, -0.95]], machine: [[-1, 0, 0, 0.25], [0, 0.2, 0.84, 0.5], [0, -0.2, 0.84, 0.5], [0, 0, 0.87, 0.35]] }),
  catapult: () => makeRig({ stand: [[0.1, 0, -1.15]], machine: [[-1, 0, 0, 0.15], [0, 0, 0.36, 0], [1, 0, 1.24, 0.05]] }),
  wagon: () => makeRig({ humans: 2, stand: [[0.28, 0, -1.55], [-0.28, 0, -1.55]], machine: [[-1, 0, 0, 0.1], [0, 0, 0.36, 0.55], [0, 0, 0.36, -0.5], [0, 0, 0.42, 1.02]] }),
  ram: () => makeRig({ humans: 2, stand: [[0.3, 0, -1.5], [-0.3, 0, -1.5]], machine: [[-1, 0, 0, 0], [0, 0, 0.3, 0.8], [0, 0, 0.3, -0.8], [0, 0, 0.78, 0.1]] }),
  caltrops: () => makeRig({ stand: [[0, 0, -0.7]], machine: [[-1, 0, 0, 0]] }),
};

/** Extra parts that depend on rules, not looks: a ladder on blockers, a mound for buried traps. */
function ruleParts(b, card) {
  if (card.tags.includes("blocker") && !card.tags.includes("tall")) {
    b.only(1, 9, CHANNEL.flag, () => {
      b.on(H.hips).at(0, -SIZE.hip, 1.05, -0.42);
      ladderShape(b, 2.25);
      b.end();
    });
  }
}

/** Makes geometry and rig for a card. */
export function buildModel(card, low = false) {
  const spec = card.model;
  const b = new MeshBuilder(low);
  const rig = (RIGS[spec.body] ?? (() => makeRig({})))();
  let scale;
  const buried = card.abilities.some((a) => a.type === "mine");
  const main = () => {
    scale = BODIES[spec.body] ? BODIES[spec.body](b, spec, rig.machine, rig.humans) : person(b, 0, spec);
  };
  if (buried) {
    b.only(0, 1, CHANNEL.flag, main);
    b.only(1, 9, CHANNEL.flag, () => {
      // only disturbed soil, the lid of the keg and a little flag are left
      b.on(rig.bones.length).loft(mat("brick", 0x5a4128), [[0, 0.62, 0.55, 0, 0, 0.7], [0.09, 0.42, 0.38], [0.14, 0.2, 0.2]], 9);
      b.at(0, 0.16, 0).loft(WOOD, [[-0.04, 0.17, 0.17], [0.03, 0.17, 0.17]], 9).rod(ROPE, [0, 0.03, 0], [0.12, 0.2, 0.05], 0.014).at(0.12, 0.21, 0.05).ball(EMBER, 0.035, 5).end().end();
      b.rod(DARK_WOOD, [0.36, 0, -0.3], [0.36, 0.7, -0.3], 0.02).at(0.36, 0.46, -0.3, 0, PI / 2);
      cloth(b, TEAM("wool", 1.1), 0.34, 0.24, { tail: true, rows: 2 });
      b.end();
    });
    rig.bones.push([-1, 0, 0, 0]);
    rig.machine = 99; // the mound never moves; the person uses the normal clips
  } else main();
  ruleParts(b, card);
  return { geometry: b.build(), rig, scale: scale * 1.12, triangles: b.triangles };
}
