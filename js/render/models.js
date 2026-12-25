// Builds the model for every card from the words in its `model` entry:
//   body, head, weapon, shield, cloth, extra, stages, gait
// A new card only needs a new mix of these words; new words get a new builder below.
import { CHANNEL, MeshBuilder, rgb } from "./geo.js";
import { H, HORSE, makeRig } from "./anim.js";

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
const CHAIN = mat("chain", 0x84888c, { shine: 0.45, scale: 3.2 });
const STEEL = mat("steel", 0x9da3a8, { shine: 0.9 });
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

// How each kind of clothing covers the body.
const CLOTH = {
  linen: { torso: TEAM("linen"), sleeve: LINEN, fore: SKIN, leg: HOSE, shin: HOSE, boot: LEATHER, skirt: TEAM("linen", 0.92), skirtLen: 0.3 },
  leather: { torso: LEATHER, sleeve: TEAM("wool"), fore: TEAM("wool", 0.85), leg: HOSE, shin: DARK_LEATHER, boot: DARK_LEATHER, skirt: TEAM("wool", 0.9), skirtLen: 0.26, band: true },
  gambeson: { torso: TEAM("quilt", 1, { scale: 2.4 }), sleeve: QUILT, fore: QUILT, leg: HOSE, shin: LEATHER, boot: LEATHER, skirt: TEAM("quilt", 0.9, { scale: 2.4 }), skirtLen: 0.4 },
  chain: { torso: TEAM("wool"), sleeve: CHAIN, fore: CHAIN, leg: CHAIN, shin: DARK_LEATHER, boot: DARK_LEATHER, skirt: TEAM("wool", 0.9), skirtLen: 0.5, under: CHAIN },
  plate: { torso: STEEL, sleeve: STEEL, fore: STEEL, leg: STEEL, shin: STEEL, boot: DARK_STEEL, skirt: TEAM("wool"), skirtLen: 0.42, plate: true, band: true },
  tarred: { torso: TAR, sleeve: TAR, fore: TAR, leg: mat("wool", 0x332c26), shin: TAR, boot: TAR, skirt: TEAM("wool", 0.8), skirtLen: 0.3, band: true },
  coat: { torso: TEAM("wool"), sleeve: TEAM("wool", 0.8), fore: mat("linen", 0xc9bfa6), leg: HOSE, shin: DARK_LEATHER, boot: DARK_LEATHER, skirt: TEAM("wool"), skirtLen: 0.48, trim: BRASS },
  fur: { torso: SKIN, sleeve: SKIN, fore: SKIN, leg: mat("wool", 0x4d3d2c), shin: FUR, boot: FUR, skirt: TEAM("wool", 0.85), skirtLen: 0.3, pelt: true },
};
const BUILD = {
  light: { w: 1, limb: 1, scale: 1 },
  medium: { w: 1.08, limb: 1.08, scale: 1.02 },
  heavy: { w: 1.2, limb: 1.2, scale: 1.06 },
  giant: { w: 1.38, limb: 1.4, scale: 1.27 },
  bare: { w: 1.18, limb: 1.15, scale: 1.05 },
};

// ---- the body ----
function body(b, o, spec, build) {
  const c = CLOTH[spec.cloth] ?? CLOTH.linen;
  const w = build.w;
  const l = build.limb;
  const armour = (fn) => (spec.stages === 3 ? b.only(0, 2, CHANNEL.health, fn) : fn());

  b.on(o + H.hips);
  b.loft(c.under ?? c.leg, [[-0.13, 0.1 * w, 0.09 * w, 0, 0, 0.7], [-0.04, 0.165 * w, 0.125 * w], [0.08, 0.155 * w, 0.115 * w]], 8);
  // skirt of the tunic, flaring a little
  const len = c.skirtLen;
  b.loft(c.skirt, [[-len, 0.225 * w, 0.2 * w, 0, 0, 0.62], [-len * 0.45, 0.195 * w, 0.16 * w, 0, 0, 0.85], [0.07, 0.158 * w, 0.122 * w]], 9, { capBottom: false });
  b.loft(DARK_LEATHER, [[0.04, 0.166 * w, 0.129 * w], [0.1, 0.164 * w, 0.126 * w]], 9, { capTop: false, capBottom: false });
  if (!b.low) b.at(0, 0.07, 0.128 * w).box(BRASS, 0.05, 0.05, 0.02).end();

  b.on(o + H.torso);
  const chest = [[0, 0.152 * w, 0.115 * w, 0, 0, 0.82], [0.14, 0.16 * w, 0.12 * w, 0, 0.005, 0.92], [0.3, 0.195 * w, 0.138 * w, 0, 0.012], [0.42, 0.2 * w, 0.125 * w], [0.49, 0.14 * w, 0.095 * w], [0.53, 0.062 * w, 0.062 * w]];
  if (c.plate && spec.stages === 3) {
    b.only(0, 2, CHANNEL.health, () => b.loft(c.torso, chest, 10));
    b.only(2, 9, CHANNEL.health, () => b.loft(QUILT, chest.map(([y, x, z, ...r]) => [y, x * 0.93, z * 0.93, ...r]), 9));
  } else b.loft(c.torso, chest, 10);
  if (c.plate) {
    armour(() => {
      b.loft(c.torso, [[0.1, 0.1 * w, 0.02, 0, 0.115 * w, 0.8], [0.24, 0.13 * w, 0.045, 0, 0.12 * w], [0.4, 0.1 * w, 0.02, 0, 0.11 * w]], 7);
    });
    b.loft(TEAM("wool"), [[0.0, 0.158 * w, 0.121 * w], [0.13, 0.166 * w, 0.127 * w]], 9, { capTop: false, capBottom: false });
    b.at(0, 0.27, 0.004, 0, 0, 0.62).box(TEAM("wool"), 0.085, 0.36 * w, 0.285 * w).end(); // sash
  }
  if (c.band && !c.plate) b.at(0, 0.25, 0.002, 0, 0, -0.62).box(TEAM("wool", 0.9), 0.055, 0.38 * w, 0.272 * w).end();
  if (c.trim) b.at(0, 0.25, 0.128 * w, -0.05).box(c.trim, 0.03, 0.4, 0.03).end();
  if (c.pelt) {
    b.loft(FUR, [[0.33, 0.235 * w, 0.17 * w, 0, 0, 0.8], [0.44, 0.24 * w, 0.165 * w], [0.52, 0.12 * w, 0.1 * w]], 9, { capBottom: false });
    b.at(0, 0.24, 0, 0, 0, 0.62).box(TEAM("wool"), 0.06, 0.38 * w, 0.272 * w).end();
  }
  b.loft(spec.cloth === "chain" || spec.body === "heavy" ? CHAIN : SKIN, [[0.49, 0.062, 0.062], [0.58, 0.055, 0.057]], 7, { capTop: false, capBottom: false });

  for (const [s, up, fore] of [[1, H.armL, H.foreL], [-1, H.armR, H.foreR]]) {
    b.on(o + up);
    b.loft(c.sleeve, [[0.03, 0.045 * l, 0.045 * l], [-0.03, 0.068 * l, 0.07 * l], [-0.16, 0.056 * l, 0.06 * l], [-0.31, 0.044 * l, 0.047 * l, 0, 0, 0.85]], 7);
    if (c.plate || spec.body === "heavy" || spec.body === "giant") {
      armour(() => b.at(s * 0.02, 0.015, 0, 0, 0, s * -0.35).ball(c.plate ? STEEL : LEATHER, 0.108 * l, 8, 0.72, 4).end());
    } else if (spec.cloth === "linen" || spec.cloth === "coat") {
      b.loft(c.torso, [[-0.09, 0.075 * l, 0.078 * l, 0, 0, 0.8], [0.0, 0.074 * l, 0.076 * l], [0.05, 0.04, 0.04]], 7);
    }
    b.on(o + fore);
    b.loft(c.fore, [[0.015, 0.045 * l, 0.047 * l], [-0.08, 0.049 * l, 0.051 * l], [-0.23, 0.031 * l, 0.034 * l, 0, 0, 0.9]], 7);
    if (c.plate) armour(() => b.loft(STEEL, [[-0.05, 0.06 * l, 0.06 * l], [-0.2, 0.046 * l, 0.048 * l]], 7));
    else if (spec.cloth !== "fur") b.loft(DARK_LEATHER, [[-0.14, 0.045 * l, 0.047 * l], [-0.23, 0.037 * l, 0.04 * l]], 6, { capTop: false });
    // hand: a closed fist with a thumb
    const glove = c.plate ? DARK_STEEL : spec.body === "heavy" ? LEATHER : SKIN;
    b.at(0, -0.27, 0.005).box(glove, 0.05 * l, 0.085, 0.075 * l, { taper: 1.1 }).end();
    if (!b.low) b.at(-s * 0.02, -0.255, 0.045).box(glove, 0.025, 0.05, 0.03).end();
  }
  for (const [leg, shin] of [[H.legL, H.shinL], [H.legR, H.shinR]]) {
    b.on(o + leg);
    b.loft(c.leg, [[0.03, 0.075 * l, 0.08 * l], [-0.08, 0.087 * l, 0.095 * l, 0, 0, 0.85], [-0.28, 0.068 * l, 0.074 * l], [-0.45, 0.053 * l, 0.056 * l]], 7);
    if (c.plate) armour(() => b.loft(STEEL, [[-0.12, 0.096 * l, 0.105 * l], [-0.36, 0.076 * l, 0.08 * l]], 7));
    b.on(o + shin);
    b.loft(c.shin, [[0.02, 0.053 * l, 0.057 * l], [-0.12, 0.06 * l, 0.067 * l, 0, -0.012], [-0.38, 0.036 * l, 0.042 * l, 0, 0, 0.8]], 7);
    if (c.plate) armour(() => b.at(0, 0, 0.03).ball(STEEL, 0.062 * l, 6, 1.1, 3).end());
    b.at(0, -0.44, 0.045).box(c.boot, 0.088 * l, 0.075, 0.24, { taper: 0.82, shadeLow: 0.5 }).end();
    b.loft(c.boot, [[-0.44, 0.045 * l, 0.05 * l, 0, 0, 0.7], [-0.3, 0.052 * l, 0.058 * l]], 7);
  }
}

// ---- heads ----
function face(b, skin = SKIN, hair = HAIR, { beard = false, bald = false } = {}) {
  b.loft(skin, [[0.0, 0.045, 0.05, 0, 0.02, 0.8], [0.03, 0.062, 0.078, 0, 0.018, 0.92], [0.1, 0.076, 0.094, 0, 0.004], [0.17, 0.079, 0.098, 0, -0.004], [0.225, 0.058, 0.072, 0, -0.008], [0.247, 0.02, 0.026, 0, -0.01]], 8);
  b.at(0, 0.115, 0.1).box(skin, 0.022, 0.045, 0.034, { taper: 0.6 }).end(); // nose
  if (!b.low) {
    b.at(0, 0.143, 0.09).box(mat("skin", 0x6b4a36), 0.1, 0.014, 0.02).end(); // brow and eye shadow
    for (const s of [1, -1]) b.at(s * 0.08, 0.11, -0.005).box(skin, 0.014, 0.04, 0.026).end();
  }
  if (beard) b.loft(hair, [[-0.045, 0.028, 0.026, 0, 0.055, 0.7], [0.02, 0.066, 0.066, 0, 0.034], [0.075, 0.074, 0.058, 0, 0.04]], 7);
  if (!bald) b.loft(hair, [[0.03, 0.066, 0.05, 0, -0.045, 0.75], [0.11, 0.083, 0.075, 0, -0.03], [0.185, 0.086, 0.103, 0, -0.008], [0.235, 0.062, 0.078, 0, -0.01], [0.26, 0.022, 0.03, 0, -0.01]], 8, { capBottom: false });
}
const HEADS = {
  bare: (b) => face(b, SKIN, mat("hair", 0x7a5a30, { scale: 6 })),
  bald: (b) => { face(b, SKIN_DARK, HAIR, { bald: true, beard: true }); },
  wild(b) {
    face(b, SKIN, HAIR_RED, { beard: true });
    b.loft(HAIR_RED, [[-0.12, 0.05, 0.03, 0, -0.1, 0.6], [0.04, 0.09, 0.05, 0, -0.08], [0.2, 0.1, 0.1, 0, -0.03], [0.275, 0.05, 0.06, 0, -0.02]], 7);
  },
  band(b) {
    face(b);
    b.loft(TEAM("wool"), [[0.15, 0.09, 0.108, 0, -0.004], [0.19, 0.088, 0.106, 0, -0.004]], 8, { capTop: false, capBottom: false });
    b.at(0.02, 0.13, -0.12, 0.3).box(TEAM("wool", 0.9), 0.03, 0.13, 0.01).end();
  },
  cap(b) {
    face(b, SKIN, HAIR, { beard: true });
    b.loft(TEAM("wool", 0.85), [[0.13, 0.094, 0.112, 0, -0.005, 0.7], [0.175, 0.1, 0.116, 0, -0.005], [0.24, 0.076, 0.09, 0, -0.012], [0.275, 0.025, 0.03, 0, -0.03]], 8, { capBottom: false });
  },
  hood(b) {
    face(b);
    b.loft(TEAM("wool"), [[-0.07, 0.17, 0.14, 0, -0.01, 0.75], [0.0, 0.1, 0.095, 0, -0.02], [0.06, 0.094, 0.085, 0, -0.035], [0.15, 0.1, 0.108, 0, -0.022], [0.22, 0.08, 0.1, 0, -0.03], [0.275, 0.03, 0.045, 0, -0.06]], 8, { capBottom: false, arc: 1 });
    b.at(0, 0.17, -0.12, 0.9).loft(TEAM("wool", 0.85), [[0, 0.04, 0.04], [0.13, 0.008, 0.008]], 5).end();
  },
  mask(b) {
    face(b);
    b.loft(TAR, [[-0.06, 0.15, 0.13, 0, -0.01, 0.8], [0.02, 0.095, 0.1, 0, -0.005], [0.12, 0.092, 0.106, 0, -0.005]], 8, { capTop: false, capBottom: false });
    b.loft(TEAM("wool"), [[0.16, 0.092, 0.11, 0, -0.005, 0.8], [0.21, 0.088, 0.104, 0, -0.008], [0.262, 0.035, 0.045, 0, -0.01]], 8, { capBottom: false });
  },
  strawhat(b) {
    face(b, SKIN_DARK);
    b.loft(STRAW, [[0.165, 0.23, 0.235, 0, 0, 0.75], [0.185, 0.19, 0.195], [0.2, 0.1, 0.108], [0.28, 0.076, 0.082], [0.29, 0.02, 0.02]], 10);
    b.loft(TEAM("wool"), [[0.196, 0.106, 0.114], [0.225, 0.098, 0.106]], 9, { capTop: false, capBottom: false });
  },
  kettle(b, stages) {
    face(b, SKIN, HAIR, { beard: true });
    const hat = () => {
      b.loft(STEEL, [[0.135, 0.175, 0.185, 0, 0, 0.7], [0.17, 0.11, 0.122], [0.225, 0.094, 0.104], [0.275, 0.045, 0.05], [0.29, 0.01, 0.01]], 10);
      b.loft(LEATHER, [[0.165, 0.116, 0.128], [0.185, 0.109, 0.121]], 9, { capTop: false, capBottom: false });
    };
    stages === 2 ? b.only(0, 1, CHANNEL.health, hat) : hat();
  },
  nasal(b) {
    face(b, SKIN, HAIR, { beard: true });
    b.loft(CHAIN, [[-0.06, 0.14, 0.12, 0, -0.01, 0.75], [0.04, 0.094, 0.09, 0, -0.025], [0.13, 0.096, 0.1, 0, -0.02]], 8, { capTop: false, capBottom: false });
    b.loft(STEEL, [[0.13, 0.097, 0.114, 0, -0.004, 0.8], [0.2, 0.086, 0.102, 0, -0.004], [0.27, 0.045, 0.055], [0.315, 0.008, 0.008]], 9, { capBottom: false });
    b.at(0, 0.115, 0.116).box(DARK_STEEL, 0.024, 0.1, 0.014).end();
  },
  sallet(b) {
    face(b);
    b.loft(STEEL, [[0.05, 0.1, 0.07, 0, -0.085, 0.7], [0.12, 0.102, 0.118, 0, -0.008, 0.9], [0.2, 0.094, 0.112, 0, -0.008], [0.265, 0.05, 0.062, 0, -0.008], [0.285, 0.01, 0.01]], 9, { capBottom: false });
    b.at(0, 0.145, 0.1, 0.1).box(DARK_STEEL, 0.15, 0.06, 0.05).end();
    b.at(0, 0.27, -0.01).box(TEAM("wool"), 0.02, 0.04, 0.16).end();
  },
  feather(b) {
    face(b, SKIN, mat("hair", 0x2d2018, { scale: 6 }), { beard: true });
    b.loft(TEAM("wool"), [[0.17, 0.15, 0.16, 0, 0, 0.7], [0.195, 0.11, 0.12], [0.255, 0.1, 0.11], [0.275, 0.04, 0.05]], 9);
    b.at(-0.1, 0.22, -0.02, -0.75, 0, 0.25).plate(mat("fur", 0xe8e0cc, { scale: 6 }), [[0, 0], [0.04, 0.1], [0.045, 0.24], [0, 0.34], [-0.03, 0.2]], 0.012).end();
  },
  barbute(b) {
    b.loft(STEEL, [[-0.06, 0.13, 0.12, 0, 0, 0.7], [0.0, 0.098, 0.112], [0.12, 0.1, 0.12], [0.2, 0.092, 0.112], [0.27, 0.045, 0.06], [0.29, 0.01, 0.01]], 9, { capBottom: false });
    b.at(0, 0.13, 0.112).box(mat("plain", 0x0c0b0a), 0.13, 0.024, 0.02).end();
    b.at(0, 0.06, 0.112).box(mat("plain", 0x0c0b0a), 0.022, 0.13, 0.02).end();
    b.at(0, 0.29, -0.02).box(TEAM("fur", 1.1, { scale: 5 }), 0.03, 0.09, 0.24, { taper: 0.8 }).end();
  },
  bascinet(b) {
    const intact = () => {
      b.loft(STEEL, [[-0.05, 0.12, 0.115, 0, 0, 0.7], [0.02, 0.098, 0.11], [0.14, 0.1, 0.118], [0.24, 0.07, 0.085, 0, -0.012], [0.32, 0.008, 0.01, 0, -0.03]], 9, { capBottom: false });
      b.at(0, 0.09, 0.1, PI / 2).loft(DARK_STEEL, [[0, 0.078, 0.07, 0, 0, 0.8], [0.1, 0.03, 0.03, 0, 0.012]], 7).end();
      b.at(0, 0.145, 0.118).box(mat("plain", 0x0c0b0a), 0.12, 0.014, 0.02).end();
    };
    b.only(0, 1, CHANNEL.health, intact);
    b.only(1, 9, CHANNEL.health, () => {
      face(b, SKIN, HAIR, { beard: true });
      b.loft(CHAIN, [[-0.05, 0.12, 0.115, 0, 0, 0.7], [0.06, 0.092, 0.088, 0, -0.025], [0.16, 0.095, 0.1, 0, -0.02], [0.23, 0.07, 0.085, 0, -0.012], [0.255, 0.02, 0.03]], 8, { capBottom: false });
    });
  },
  greathelm(b) {
    b.loft(STEEL, [[-0.05, 0.1, 0.112, 0, 0, 0.7], [0.12, 0.108, 0.122], [0.225, 0.1, 0.112], [0.255, 0.06, 0.07]], 10, { capBottom: false });
    b.at(0, 0.14, 0.116).box(mat("plain", 0x0b0a0a), 0.15, 0.018, 0.02).end();
    b.at(0, 0.08, 0.12).box(BRASS, 0.02, 0.24, 0.02).end();
    b.at(0, 0.155, 0.119).box(BRASS, 0.17, 0.014, 0.018).end();
    b.loft(TEAM("wool"), [[0.2, 0.112, 0.126], [0.235, 0.106, 0.118]], 9, { capTop: false, capBottom: false });
    b.at(0, 0.32, -0.02).box(TEAM("fur", 1.1, { scale: 5 }), 0.035, 0.13, 0.2, { taper: 1.2 }).end();
  },
  horned(b) {
    HEADS.barbute(b);
    for (const s of [1, -1]) {
      b.at(s * 0.09, 0.2, 0, 0, 0, s * -1.15).loft(BONE, [[0, 0.034, 0.034], [0.1, 0.027, 0.027], [0.2, 0.014, 0.014, s * -0.03 + s * 0.07], [0.27, 0.004, 0.004, s * 0.1]], 6).end();
    }
  },
  winged(b) {
    HEADS.nasal(b);
    for (const s of [1, -1]) {
      b.at(s * 0.1, 0.18, -0.02, -0.35, s * PI / 2, 0).plate(BRASS, [[0, 0], [0.05, 0.05], [0.03, 0.16], [-0.06, 0.26], [-0.05, 0.12], [-0.03, 0.03]], 0.014).end();
    }
  },
  miner(b) {
    face(b, SKIN_DARK, HAIR, { beard: true });
    b.loft(LEATHER, [[0.13, 0.115, 0.13, 0, 0, 0.7], [0.17, 0.1, 0.115], [0.25, 0.075, 0.085], [0.275, 0.02, 0.02]], 8);
    b.at(0, 0.215, 0.105).loft(BONE, [[0, 0.018, 0.018], [0.07, 0.016, 0.016]], 5).ball(EMBER, 0.022, 5, 2, 3).end();
    b.loft(TEAM("wool"), [[-0.05, 0.13, 0.115, 0, 0, 0.8], [0.02, 0.085, 0.08, 0, -0.01]], 8, { capTop: false, capBottom: false });
  },
};

// ---- weapons; grip at the origin, pointing along +Y ----
const blade = (b, m, len, wide, thick = 0.014) =>
  b.plate(m, [[-wide / 2, 0], [wide / 2, 0], [wide * 0.42, len * 0.8], [0, len], [-wide * 0.42, len * 0.8]], thick, { bulge: 0.008 });
const sword = (b, len = 0.78) => {
  b.loft(DARK_LEATHER, [[-0.09, 0.016, 0.016], [0.05, 0.016, 0.016]], 5).at(0, -0.1, 0).ball(BRASS, 0.028, 6).end();
  b.at(0, 0.06, 0).box(BRASS, 0.2, 0.026, 0.032).end();
  b.at(0, 0.07, 0);
  blade(b, STEEL, len, 0.06, 0.012).end();
};
const axe = (b, len, size, m = STEEL) => {
  b.rod(DARK_WOOD, [0, -0.18, 0], [0, len, 0], 0.018, 0.016);
  b.at(0, len - 0.06, 0, 0, PI / 2);
  b.plate(m, [[-0.02, -0.03], [0.07 * size, -0.05], [0.18 * size, -0.12 * size], [0.2 * size, 0], [0.17 * size, 0.12 * size], [0.07 * size, 0.04], [-0.02, 0.03]], 0.024, { bulge: 0.006 }).end();
};
const bow = (b, size) => {
  // the stave bends in the YZ plane, belly towards the enemy
  const n = b.low ? 4 : 8;
  const p = (i) => {
    const a = (i / n) * 2 - 1;
    return [0, a * size, 0.05 + (1 - a * a) * 0.13 - Math.max(0, Math.abs(a) - 0.85) * 0.25 * -1];
  };
  for (let i = 0; i < n; i++) b.rod(size > 0.75 ? PALE_WOOD : WOOD, p(i), p(i + 1), 0.018 - 0.008 * Math.abs((i / n) * 2 - 1), 0.018 - 0.008 * Math.abs(((i + 1) / n) * 2 - 1), 5);
  b.rod(BONE, p(0), p(n), 0.004, 0.004, 3);
  b.at(0, 0, 0.18).loft(DARK_LEATHER, [[-0.07, 0.024, 0.024], [0.07, 0.024, 0.024]], 6).end();
};
const spear = (b, len, tip = 0.22) => {
  b.rod(WOOD, [0, -len * 0.45, 0], [0, len * 0.55, 0], 0.018);
  b.at(0, len * 0.55 - 0.02, 0);
  blade(b, STEEL, tip, 0.075, 0.018).end();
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
    b.rod(PALE_WOOD, [0, -0.55, 0], [0, 0.95, 0], 0.018);
    b.at(0, 0.95, 0, 0, 0, 0).plate(STEEL, [[0, 0.03], [-0.2, 0.05], [-0.46, -0.03], [-0.6, -0.16], [-0.44, -0.09], [-0.2, -0.03], [0, -0.05]], 0.014).end();
    b.rod(PALE_WOOD, [0, 0.3, 0], [0, 0.32, 0.13], 0.014);
  },
  axe: (b) => axe(b, 0.62, 1),
  twinaxe: (b) => axe(b, 0.6, 1.25, DARK_STEEL),
  dagger(b) {
    b.loft(DARK_LEATHER, [[-0.06, 0.015, 0.015], [0.05, 0.015, 0.015]], 5).at(0, 0.05, 0).box(IRON, 0.09, 0.02, 0.025).end().at(0, 0.06, 0);
    blade(b, STEEL, 0.36, 0.05).end();
  },
  sword: (b) => sword(b),
  mace(b) {
    b.rod(DARK_WOOD, [0, -0.15, 0], [0, 0.5, 0], 0.017);
    b.at(0, 0.54, 0).ball(IRON, 0.062, 6);
    for (let i = 0; i < 4; i++) b.at(0, 0, 0, 0, (i * PI) / 4, 0).box(STEEL, 0.19, 0.1, 0.02, { taper: 0.7 }).end();
    b.end();
  },
  spear: (b) => spear(b, 2.1),
  lance(b) {
    b.loft(TEAM("wood"), [[-0.5, 0.022, 0.022], [-0.1, 0.036, 0.036], [-0.02, 0.03, 0.03], [1.7, 0.016, 0.016]], 7);
    b.loft(STEEL, [[0.02, 0.1, 0.1, 0, 0, 0.8], [0.14, 0.034, 0.034]], 8);
    b.at(0, 1.68, 0);
    blade(b, STEEL, 0.2, 0.06, 0.02).end();
    b.at(0, 1.25, 0.015, 0, PI / 2);
    cloth(b, TEAM("wool"), 0.38, 0.22, { tail: true, rows: 2 });
    b.end();
  },
  halberd(b) {
    b.rod(DARK_WOOD, [0, -0.75, 0], [0, 1.2, 0], 0.021);
    b.at(0, 1.08, 0, 0, PI / 2).plate(STEEL, [[0, -0.14], [0.16, -0.19], [0.27, -0.02], [0.2, 0.16], [0, 0.09]], 0.026, { bulge: 0.006 });
    b.plate(STEEL, [[0, -0.05], [0, 0.05], [-0.2, 0.0]], 0.024).end();
    b.at(0, 1.18, 0);
    blade(b, STEEL, 0.36, 0.06, 0.022).end();
    b.at(0, 0.88, 0).loft(TEAM("fur", 1, { scale: 5 }), [[-0.1, 0.05, 0.05, 0, 0, 0.7], [0.03, 0.026, 0.026]], 6).end();
  },
  maul(b) {
    b.rod(DARK_WOOD, [0, -0.35, 0], [0, 1.02, 0], 0.028);
    b.at(0, 1.0, 0, 0, 0, 0).box(IRON, 0.24, 0.24, 0.46);
    for (const z of [-0.2, 0.2]) b.at(0, 0, z).box(STEEL, 0.28, 0.28, 0.07).end();
    b.end();
    b.at(0, 0.4, 0).loft(LEATHER, [[-0.12, 0.034, 0.034], [0.12, 0.034, 0.034]], 6).end();
  },
  pick(b) {
    b.rod(WOOD, [0, -0.2, 0], [0, 0.6, 0], 0.02);
    b.at(0, 0.58, 0, 0, PI / 2).plate(IRON, [[-0.34, -0.12], [-0.12, -0.02], [0.12, -0.02], [0.34, -0.12], [0.13, 0.05], [-0.13, 0.05]], 0.04).end();
  },
  torch(b) {
    b.rod(DARK_WOOD, [0, -0.15, 0], [0, 0.42, 0], 0.018, 0.024);
    b.at(0, 0.46, 0).ball(ROPE, 0.05, 6).at(0, 0.07, 0).ball(EMBER, 0.05, 6, 1.9, 4).end().end();
  },
  banner(b) {
    b.rod(DARK_WOOD, [0, -0.6, 0], [0, 2.0, 0], 0.022);
    b.at(0, 2.02, 0).ball(BRASS, 0.05, 6, 1.4).end();
    b.rod(DARK_WOOD, [0, 1.9, 0.04], [0, 1.9, -0.92], 0.014);
    b.at(0, 1.0, -0.02, 0, PI / 2);
    cloth(b, TEAM("wool", 1.1), 0.88, 0.88, { wave: 0.06, cols: 5, rows: 4 });
    b.end();
    for (const x of [0.012, -0.012]) b.at(x * 3, 1.45, -0.45, 0, x > 0 ? PI / 2 : -PI / 2).plate(BRASS, [[0, -0.2], [0.13, 0.02], [0.1, 0.16], [0, 0.1], [-0.1, 0.16], [-0.13, 0.02]], 0.01).end();
  },
  pole(b) {
    b.rod(PALE_WOOD, [0, -1.2, 0], [0, 1.5, 0], 0.022, 0.018);
    b.at(0, 1.48, 0);
    blade(b, IRON, 0.12, 0.05).end();
    b.loft(TEAM("wool"), [[0.9, 0.03, 0.03], [1.15, 0.03, 0.03]], 6);
  },
  javelin: (b) => spear(b, 1.35, 0.17),
  poker: (b) => (b.rod(IRON, [0, -0.3, 0], [0, 0.85, 0], 0.014), b.at(0, 0.85, 0).ball(EMBER, 0.022, 5).end()),
  shovel(b) {
    b.rod(WOOD, [0, -0.4, 0], [0, 0.6, 0], 0.019);
    b.at(0, 0.58, 0).plate(IRON, [[-0.09, 0], [0.09, 0], [0.1, 0.16], [0, 0.27], [-0.1, 0.16]], 0.018, { bulge: -0.02 }).end();
  },
  firepot(b) {
    b.at(0, 0.06, 0).ball(mat("brick", 0x7a4a30), 0.1, 8, 0.95, 5).at(0, 0.09, 0).loft(DARK_LEATHER, [[0, 0.045, 0.045], [0.04, 0.05, 0.05]], 6).at(0, 0.08, 0).ball(EMBER, 0.035, 5, 1.7, 3).end().end().end();
  },
  sling(b) {
    b.rod(ROPE, [0, 0, 0], [0.02, 0.5, 0], 0.009, 0.009, 3).rod(ROPE, [0, 0, 0], [-0.05, 0.5, 0], 0.009, 0.009, 3);
    b.at(-0.015, 0.54, 0).ball(LEATHER, 0.05, 5, 0.7, 3).at(0, 0.03, 0).ball(STONE, 0.04, 5).end().end();
  },
  repeater(b) {
    b.at(0, 0.12, 0).box(DARK_WOOD, 0.06, 0.72, 0.075).end();
    b.at(0, 0.18, -0.09).box(WOOD, 0.075, 0.36, 0.13).end(); // bolt box, on the top side
    b.at(0, 0.18, -0.155).box(TEAM("wool"), 0.08, 0.1, 0.012).end();
    for (const s of [1, -1]) {
      b.rod(STEEL, [0, 0.44, -0.02], [s * 0.2, 0.4, -0.02], 0.018, 0.016).rod(STEEL, [s * 0.2, 0.4, -0.02], [s * 0.34, 0.28, -0.02], 0.016, 0.008);
      b.rod(BONE, [s * 0.34, 0.28, -0.02], [0, 0.12, -0.03], 0.005, 0.005, 3);
    }
    b.rod(IRON, [0, 0.1, -0.15], [0, -0.12, -0.3], 0.015);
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
function board(b, points, m, { rim = IRON, boss = true, bulge = 0.05, thick = 0.035, back = DARK_WOOD, mark = true }, stage) {
  const o = outline(points, stage);
  b.plate(rim, o.map(([x, y]) => [x * 1.05, y * 1.04]), thick * 0.7, { bulge: bulge * 0.4, back });
  b.at(0, 0, 0.012).plate(m, o, thick, { bulge, back }).end();
  if (boss && stage < 2) b.at(0, 0, bulge + 0.015, PI / 2).loft(STEEL, [[0, 0.075, 0.075, 0, 0, 0.8], [0.045, 0.045, 0.045], [0.065, 0.01, 0.01]], 7).end();
  if (mark && !b.low && stage < 2) {
    b.at(0, 0, 0.025 + bulge * 0.55).box(mat("wool", 0xd8cfb4), 0.05, Math.abs(points[0][1]) * 1.3, 0.02).end();
    b.at(0, 0.06, 0.025 + bulge * 0.55).box(mat("wool", 0xd8cfb4), Math.abs(points[1][0]) * 1.3, 0.05, 0.02).end();
  }
}
const round = (r, n = 10) => Array.from({ length: n }, (_, i) => [Math.sin((-i / n) * PI * 2) * r, Math.cos((i / n) * PI * 2) * r]);
const SHIELDS = {
  round: (b) => board(b, round(0.3), TEAM("wood"), {}, 0),
  "round-old": (b) => broken(b, (s) => s < 2 && board(b, round(0.36, 9), TEAM("wood", 0.85), {}, s), CHANNEL.shield),
  heater: (b) => board(b, [[0, 0.3], [-0.23, 0.27], [-0.22, 0], [-0.13, -0.2], [0, -0.34], [0.13, -0.2], [0.22, 0], [0.23, 0.27]], TEAM("wood"), { boss: false }, 0),
  "kite-large": (b) => broken(b, (s) => board(b, [[0, 0.62], [-0.26, 0.54], [-0.36, 0.28], [-0.3, -0.1], [-0.15, -0.5], [0, -0.74], [0.15, -0.5], [0.3, -0.1], [0.36, 0.28], [0.26, 0.54]], TEAM("wood"), {}, s), CHANNEL.health),
  tower: (b) => broken(b, (s) => board(b, [[0, 0.72], [-0.4, 0.66], [-0.42, 0], [-0.4, -0.66], [0, -0.72], [0.4, -0.66], [0.42, 0], [0.4, 0.66]], TEAM("steel", 1, { shine: 0.5 }), { rim: STEEL, back: LEATHER, bulge: 0.09 }, s), CHANNEL.health),
  pavise: (b) => broken(b, (s) => {
    if (s === 2) return;
    board(b, [[0, 0.68], [-0.38, 0.6], [-0.4, 0], [-0.38, -0.66], [0, -0.7], [0.38, -0.66], [0.4, 0], [0.38, 0.6]], TEAM("wood"), { boss: false, bulge: 0.04 }, s);
    b.at(0, 0, 0.07).box(TEAM("wood", 0.8), 0.13, 1.28, 0.06).end();
  }, CHANNEL.shield),
};
// ---- things on the back or beside the unit ----
const EXTRAS = {
  quiver(b, o) {
    b.on(o + H.back).at(-0.05, 0, -0.04, 0, 0, 0.45).loft(LEATHER, [[-0.32, 0.045, 0.04, 0, 0, 0.7], [0.12, 0.06, 0.05]], 7);
    for (const [x, z] of [[0.02, 0.01], [-0.02, 0.015], [0, -0.02]]) b.rod(BONE, [x, 0.1, z], [x * 1.4, 0.25, z], 0.012, 0.018, 4);
    b.end();
  },
  "quiver-javelin"(b, o) {
    b.on(o + H.back).at(0, -0.1, -0.04, 0, 0, 0.3).loft(LEATHER, [[-0.2, 0.06, 0.05], [0.15, 0.07, 0.06]], 7);
    for (const x of [-0.03, 0.01, 0.045]) {
      b.rod(WOOD, [x, -0.3, 0], [x * 2, 0.62, 0], 0.012);
      b.at(x * 2, 0.62, 0);
      blade(b, STEEL, 0.13, 0.05).end();
    }
    b.end();
  },
  tarpot(b, o) {
    EXTRAS.quiver(b, o);
    b.on(o + H.hips).at(0.36, -0.72, 0.18).loft(IRON, [[-0.2, 0.09, 0.09, 0, 0, 0.6], [-0.1, 0.15, 0.15], [0.04, 0.12, 0.12]], 8).at(0, 0.035, 0).loft(mat("plain", 0x0d0a08, { shine: 0.9 }), [[0, 0.11, 0.11], [0.01, 0.1, 0.1]], 8).end().end();
  },
  pouch: (b, o) => b.on(o + H.hips).at(0.19, -0.06, 0.02).ball(LEATHER, 0.085, 6, 1.1).end(),
  cape(b, o) {
    b.on(o + H.back);
    b.at(0, 0.06, 0.02, 0.1);
    const pts = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => {
      const u = c / 4 - 0.5;
      const v = r / 4;
      return [u * (0.42 + v * 0.3), -v * 1.05, -0.02 - v * 0.16 + Math.cos(u * 9) * 0.03 * v];
    })).reverse();
    b.sheet(TEAM("wool", 0.95), pts, (r) => 0.7 + r * 0.08).end();
    b.on(o + H.torso).loft(TEAM("wool"), [[0.4, 0.23, 0.165, 0, -0.01, 0.85], [0.52, 0.09, 0.085]], 8, { capBottom: false });
  },
  "cape-horn"(b, o) {
    EXTRAS.cape(b, o);
    b.on(o + H.hips).at(0.2, 0.05, 0.1, 0.4, 0, 1.2).loft(BONE, [[0, 0.02, 0.02], [0.14, 0.035, 0.035], [0.28, 0.055, 0.055, 0.05]], 6).end();
  },
  brazier(b, o) {
    b.on(o + H.hips).at(0, -0.93, 0.5);
    for (let i = 0; i < 3; i++) b.rod(IRON, [Math.sin(i * 2.1) * 0.24, 0, Math.cos(i * 2.1) * 0.24], [Math.sin(i * 2.1) * 0.1, 0.6, Math.cos(i * 2.1) * 0.1], 0.02);
    b.loft(IRON, [[0.5, 0.1, 0.1, 0, 0, 0.6], [0.6, 0.2, 0.2], [0.74, 0.25, 0.25]], 8, { capTop: false });
    b.at(0, 0.68, 0).ball(EMBER, 0.2, 7, 0.6, 3).end().end();
  },
  keg(b, o) {
    b.on(o + H.hips).at(0.05, -0.8, 0.62);
    barrel(b, 0.17, 0.3);
    b.end();
  },
  "keg-back"(b, o) {
    b.on(o + H.back).at(0, -0.12, -0.14);
    barrel(b, 0.17, 0.42);
    b.rod(ROPE, [0, 0.2, 0], [0.05, 0.34, 0.02], 0.012).at(0.05, 0.35, 0.02).ball(EMBER, 0.03, 5).end().end();
  },
  pack(b, o) {
    b.on(o + H.back).at(0, -0.12, -0.06).box(LEATHER, 0.3, 0.34, 0.16).end();
    b.rod(WOOD, [-0.2, -0.05, -0.16], [0.22, 0.12, -0.16], 0.018).at(0, 0.1, -0.08, 0, 0, PI / 2).loft(TEAM("wool"), [[-0.19, 0.06, 0.06], [0.19, 0.06, 0.06]], 7).end();
  },
};
function barrel(b, r, h) {
  b.loft(WOOD, [[-h / 2, r * 0.82, r * 0.82, 0, 0, 0.7], [0, r, r], [h / 2, r * 0.82, r * 0.82]], 9);
  for (const y of [-h * 0.3, h * 0.3]) b.loft(IRON, [[y - 0.02, r * 0.95, r * 0.95], [y + 0.02, r * 0.95, r * 0.95]], 9, { capTop: false, capBottom: false });
}
const ladderShape = (b, len) => {
  for (const s of [-1, 1]) b.rod(PALE_WOOD, [s * 0.17, 0, 0], [s * 0.17, len, 0], 0.022, 0.022, 4);
  for (let y = 0.15; y < len; y += 0.26) b.rod(WOOD, [-0.17, y, 0], [0.17, y, 0], 0.016, 0.016, 4);
};

function person(b, o, spec) {
  const build = BUILD[spec.body] ?? BUILD.light;
  body(b, o, spec, build);
  b.on(o + H.head);
  (HEADS[spec.head] ?? HEADS.bare)(b, spec.stages);
  const isBow = spec.weapon === "shortbow" || spec.weapon === "longbow";
  if (isBow) {
    b.on(o + H.off);
    bow(b, spec.weapon === "longbow" ? 0.95 : 0.62);
    EXTRAS.quiver(b, o);
  } else if (spec.weapon === "ladder") {
    // carried over the shoulder; gone once it is placed or broken
    b.on(o + H.back);
    b.only(0, 2, CHANNEL.shield, () => {
      b.at(-0.1, -0.95, -0.06, 0.28);
      ladderShape(b, 2.3);
      b.end();
    });
    b.on(o + H.hand);
    b.only(2, 9, CHANNEL.shield, () => WEAPONS.mace(b));
  } else {
    b.on(o + H.hand);
    (WEAPONS[spec.weapon] ?? WEAPONS.none)(b);
    if (spec.weapon === "twinaxe") {
      b.on(o + H.off);
      WEAPONS.twinaxe(b);
    }
  }
  if (spec.shield && SHIELDS[spec.shield]) {
    b.on(o + H.off);
    // a big shield is held in front of the body
    const big = spec.shield === "tower" || spec.shield === "pavise" || spec.shield === "kite-large";
    b.at(big ? -0.12 : 0, big ? -0.06 : 0, 0.07);
    SHIELDS[spec.shield](b);
    b.end();
  }
  if (spec.extra && EXTRAS[spec.extra]) EXTRAS[spec.extra](b, o);
  return build.scale;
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
    const horse = HORSEHIDE;
    b.on(HORSE.body);
    b.at(0, 0, 0, PI / 2).loft(horse, [[-0.8, 0.09, 0.1, 0, -0.08], [-0.66, 0.22, 0.24, 0, -0.03], [-0.3, 0.25, 0.27], [0.2, 0.24, 0.27, 0, 0.02], [0.55, 0.2, 0.25, 0, -0.03], [0.72, 0.1, 0.14, 0, -0.1]], 9).end();
    // caparison: long cloth in the team colour
    const drape = (z0, z1, len) => {
      for (const s of [1, -1]) {
        const pts = [0, 0.5, 1].map((v) => [0, 0.33, 0.66, 1].map((u) => [s * (0.27 + v * 0.06 + Math.sin(u * 9) * 0.012), 0.1 - v * len, z0 + (z1 - z0) * u]));
        b.sheet(TEAM("wool"), pts, (r) => 1 - r * 0.16);
      }
    };
    drape(-0.72, 0.62, 0.62);
    b.at(0, 0, 0, PI / 2).loft(TEAM("wool"), [[-0.72, 0.23, 0.2, 0, -0.07], [-0.3, 0.275, 0.24, 0, -0.06], [0.2, 0.275, 0.24, 0, -0.04], [0.6, 0.23, 0.2, 0, -0.08]], 9).end();
    b.at(0, 0.27, -0.05).box(DARK_LEATHER, 0.34, 0.1, 0.5, { taper: 0.8 }).end();
    b.on(HORSE.neck);
    b.at(0, 0, 0, 0.75).loft(TEAM("wool"), [[-0.12, 0.18, 0.25], [0.25, 0.125, 0.185], [0.6, 0.085, 0.125]], 8).end();
    b.at(0, 0.47, 0.42, 2.2);
    b.loft(horse, [[-0.13, 0.05, 0.08], [-0.03, 0.09, 0.13], [0.14, 0.082, 0.1], [0.4, 0.055, 0.062], [0.46, 0.04, 0.045]], 7);
    b.at(0, 0, -0.045).loft(STEEL, [[-0.1, 0.05, 0.06], [0.0, 0.085, 0.1], [0.3, 0.058, 0.05], [0.36, 0.02, 0.02]], 7).end().end();
    for (const s of [1, -1]) b.at(s * 0.055, 0.56, 0.4, 0.1).loft(horse, [[0, 0.028, 0.022], [0.12, 0.006, 0.006]], 4).end();
    b.at(0, 0.27, 0.12, 0.75).box(HAIR, 0.035, 0.62, 0.12).end();
    for (const [up, low] of [[HORSE.fl, HORSE.fl2], [HORSE.fr, HORSE.fr2], [HORSE.bl, HORSE.bl2], [HORSE.br, HORSE.br2]]) {
      b.on(up).loft(horse, [[0.08, 0.1, 0.13], [-0.2, 0.075, 0.09], [-0.5, 0.048, 0.055]], 6);
      b.on(low).loft(horse, [[0.02, 0.048, 0.055], [-0.32, 0.034, 0.038], [-0.4, 0.045, 0.05]], 6).loft(mat("plain", 0x1d1712), [[-0.5, 0.06, 0.07], [-0.4, 0.045, 0.05]], 6);
    }
    b.on(HORSE.tail).at(0, 0, 0, 0.35).loft(HAIR, [[0.02, 0.03, 0.03], [-0.25, 0.06, 0.05], [-0.65, 0.02, 0.02]], 6).end();
    return 1.06;
  },
  ballista(b, spec, k) {
    person(b, 0, { ...spec, body: "medium", weapon: "none" });
    b.on(k);
    b.at(0, 0.36, 0);
    b.box(DARK_WOOD, 0.16, 0.12, 1.3);
    for (const z of [-0.45, 0.45]) b.at(0, -0.1, z).box(WOOD, 0.75, 0.1, 0.12).end();
    for (const s of [1, -1]) b.rod(WOOD, [s * 0.3, -0.3, 0.45], [s * 0.08, 0.35, 0.3], 0.045).rod(WOOD, [s * 0.3, -0.3, -0.45], [s * 0.08, 0.2, -0.2], 0.04);
    b.at(0, 0.42, 0.12).box(PALE_WOOD, 0.13, 0.1, 1.5).end();
    b.at(0, 0.46, 0.5).box(IRON, 0.6, 0.36, 0.14).end();
    b.at(0, 0.7, 0.5).box(TEAM("wood"), 0.66, 0.1, 0.2).end();
    b.at(0, 0.46, 0.585).box(TEAM("wool"), 0.3, 0.24, 0.02).end();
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
    person(b, 0, { ...spec, weapon: "none" });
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
    b.at(0, 0.62, 0.4).box(TEAM("wool"), 0.02, 0.42, 0.5).end();
    b.on(k + 1).rod(PALE_WOOD, [0, 0, 0], [0, 1.15, 0], 0.055, 0.04).at(0, 1.2, 0.03).loft(IRON, [[-0.06, 0.08, 0.08], [0.02, 0.17, 0.17]], 8).end();
    b.on(k + 2).at(0, 0.02, 0.06).ball(STONE, 0.16, 7).end();
    return 1;
  },
  wagon(b, spec, k, humans) {
    for (let h = 0; h < humans; h++) person(b, h * 14, { ...spec, body: "light", weapon: "none" });
    b.on(k);
    b.at(0, 0.62, 0.05).box(DARK_WOOD, 0.95, 0.12, 1.6).end();
    b.at(0, 1.0, 0.05).box(WOOD, 1.0, 0.7, 1.62, { taper: 0.94 }).end();
    // roof of planks and hide
    for (const s of [1, -1]) b.at(s * 0.27, 1.5, 0.05, 0, 0, s * -0.7).box(TEAM("leather"), 0.72, 0.06, 1.72).end();
    b.at(0, 1.71, 0.05).box(DARK_WOOD, 0.08, 0.08, 1.8).end();
    for (const s of [1, -1]) for (const z of [-0.4, 0.4]) {
      b.at(s * 0.52, 1.0, z + 0.05, 0, (s * PI) / 2);
      board(b, round(0.24, 8), TEAM("wood", 1.05), { mark: false }, 0);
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
    for (let h = 0; h < humans; h++) person(b, h * 14, { ...spec, body: "light", weapon: "none" });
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
    const n = b.low ? 14 : 26;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 0.16 + Math.sqrt(i / n) * 0.8;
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
      b.on(H.hips).at(0, -0.93, 1.05, -0.42);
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
