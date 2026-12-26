// The two castles: wall, gate, towers and keep. Every stone block group is a "piece", so the
// graphics card can crack it, drop it and finally collapse the whole castle.
import * as THREE from "three";
import { MAP } from "../config/map.js";
import { CASTLE } from "../config/castle.js";
import { createRng } from "../engine/rng.js";
import { MeshBuilder, rgb } from "./geo.js";
import { LANE, TILE, WALL_TOP } from "./layout.js";
import { TEAM_COLORS } from "./units.js";

const STONE = { m: "stone", c: rgb(0xa09783), scale: 0.62 };
const PALE = { m: "stone", c: rgb(0xb5ab94), scale: 0.62 };
const DARK = { m: "stone", c: rgb(0x7d7668), scale: 0.62 };
const FLOOR = { m: "stone", c: rgb(0x938a76), scale: 0.5 };
const WOOD = { m: "wood", c: rgb(0x6a4c30), scale: 0.6 };
const IRON = { m: "iron", c: rgb(0x3a3c3e), shine: 0.4 };
const ROOF = { m: "roof", c: [0.85, 0.85, 0.85], team: 1, scale: 0.55 };
const CLOTH = { m: "wool", c: [1.05, 1.05, 1.05], team: 1 };
const HOLE = { m: "plain", c: rgb(0x14110d) };

const FRONT = (-MAP.laneTiles / 2) * TILE; // outer face of the left castle's wall
const DEPTH = TILE * 0.98;
// Where the keep, its towers, the hut and the barrels stand (Z) behind a wall of so many lanes.
const YARD = {
  8: { tower: -7.4, keep: -3.6, deep: 6, tower2: 0.2, hut: 5.2, barrels: 7.2 },
  6: { tower: -5.2, keep: -1.9, deep: 5, tower2: 1.4, hut: 4.0, barrels: 5.7 },
  4: { tower: -3.2, keep: -0.8, deep: 3.6, tower2: 1.6, hut: null, barrels: 3.0 },
};
/** The third farm column needs room: the keep then stands further back. */
const yardShift = (farmCols) => Math.max(0, farmCols - 2) * TILE;

/** Builds the left-hand castle. The right-hand one is the same, turned round and mirrored in Z. */
function buildCastle(low, { lanes, farmCols }) {
  const HALF = (lanes * LANE) / 2;
  const yard = YARD[lanes];
  const shift = yardShift(farmCols);
  const b = new MeshBuilder(low);
  const rng = createRng(77);
  const vary = (m) => ({ ...m, c: m.c.map((v) => v * (0.88 + rng.next() * 0.2)) });
  const block = (m, x, y, z, w, h, d, opt) => b.piece(x, y, z, () => b.at(x, y, z).box(vary(m), w, h, d, opt).end());
  const mid = FRONT - DEPTH / 2;

  // the wall, one stretch per lane, in courses
  for (let l = 0; l < lanes; l++) {
    const z = (l + 0.5) * LANE - HALF;
    for (let i = 0; i < 2; i++) {
      const zz = z + (i - 0.5) * LANE * 0.5;
      block(STONE, FRONT - 0.3, WALL_TOP * 0.25, zz, 0.62, WALL_TOP * 0.5, LANE * 0.5);
      block(PALE, FRONT - 0.33, WALL_TOP * 0.72, zz, 0.54, WALL_TOP * 0.5, LANE * 0.5);
      block(DARK, FRONT - DEPTH + 0.18, WALL_TOP * 0.5, zz, 0.36, WALL_TOP, LANE * 0.5);
    }
    block(FLOOR, mid, WALL_TOP - 0.08, z, DEPTH - 0.2, 0.16, LANE);
    // battlements on the outside, a low kerb inside
    for (const dz of [-0.33, 0.33]) {
      block(PALE, FRONT - 0.16, WALL_TOP + 0.25, z + dz * LANE * 0.76, 0.3, 0.52, LANE * 0.27);
      b.piece(FRONT - 0.16, WALL_TOP + 0.5, z + dz * LANE * 0.76, () => b.at(FRONT - 0.16, WALL_TOP + 0.54, z + dz * LANE * 0.76).box(vary(DARK), 0.38, 0.07, LANE * 0.31, { taper: 0.85 }).end());
    }
    block(STONE, FRONT - 0.16, WALL_TOP + 0.06, z, 0.26, 0.14, LANE);
    // a buttress between lanes
    if (l > 0 && l !== lanes / 2) block(DARK, FRONT + 0.1, WALL_TOP * 0.42, z - LANE / 2, 0.34, WALL_TOP * 0.85, 0.34, { taper: 0.6 });
  }
  // the gate in the middle
  for (const s of [1, -1]) {
    b.piece(FRONT, 1, s * 0.95, () => b.at(FRONT - 0.05, 0, s * 0.95).loft(vary(STONE), [[0, 0.44, 0.44, 0, 0, 0.7], [1.75, 0.38, 0.38], [1.8, 0.46, 0.46], [2.15, 0.46, 0.46]], 9).end());
    for (let i = 0; i < 4; i++) block(PALE, FRONT - 0.05 + Math.sin(i * 1.57 + 0.78) * 0.34, 2.25, s * 0.95 + Math.cos(i * 1.57 + 0.78) * 0.34, 0.2, 0.26, 0.2);
  }
  block(HOLE, FRONT + 0.015, 0.55, 0, 0.05, 1.1, 1.05);
  for (let i = -2; i <= 2; i++) block(IRON, FRONT + 0.05, 0.55, i * 0.2, 0.05, 1.1, 0.05);
  for (let i = 0; i < 3; i++) block(IRON, FRONT + 0.055, 0.25 + i * 0.33, 0, 0.05, 0.05, 1.05);
  block(DARK, FRONT + 0.05, 1.2, 0, 0.2, 0.22, 1.3);
  // banners hanging on the outer face
  for (const z of [-3, -1.5, 1.5, 3].filter((k) => Math.abs(k) < lanes / 2).map((k) => k * LANE)) {
    b.piece(FRONT + 0.1, 0.8, z, () => b.at(FRONT + 0.05, 0.72, z, 0, Math.PI / 2).plate(CLOTH, [[-0.24, 0.55], [-0.24, -0.4], [0, -0.58], [0.24, -0.4], [0.24, 0.55]], 0.03).end());
  }

  const tower = (x, z, r, h, { roof = true, roofH = 2.1, sides = 12 } = {}) => {
    const courses = Math.max(2, Math.round(h / 1.1));
    for (let i = 0; i < courses; i++) {
      const y0 = (i / courses) * h;
      const y1 = ((i + 1) / courses) * h;
      const k0 = 1 - 0.12 * (i / courses);
      const k1 = 1 - 0.12 * ((i + 1) / courses);
      b.piece(x, (y0 + y1) / 2, z, () => b.at(x, 0, z).loft(vary(i % 2 ? PALE : STONE), [[y0, r * k0, r * k0, 0, 0, i ? 1 : 0.65], [y1, r * k1, r * k1]], sides, { flat: true }).end());
    }
    b.piece(x, h, z, () => b.at(x, h, z).loft(vary(DARK), [[0, r * 0.9, r * 0.9, 0, 0, 0.7], [0.18, r * 1.1, r * 1.1], [0.5, r * 1.1, r * 1.1]], sides, { flat: true }).end());
    const n = Math.max(6, Math.round(r * 5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      b.piece(px, h + 0.7, pz, () => b.at(px, h + 0.7, pz, 0, a).box(vary(PALE), r * 0.42, 0.42, 0.24).end());
    }
    for (let i = 0; i < 3; i++) {
      const a = 0.6 + i * 1.1;
      b.piece(x, h * 0.6, z, () => b.at(x + Math.sin(a) * r * 0.93, h * (0.4 + (i % 2) * 0.28), z + Math.cos(a) * r * 0.93, 0, a).box(HOLE, 0.12, 0.5, 0.1).end());
    }
    if (roof) {
      b.piece(x, h + 1.2, z, () => b.at(x, h + 0.62, z).loft(ROOF, [[0, r * 1.06, r * 1.06, 0, 0, 0.7], [roofH * 0.5, r * 0.5, r * 0.5], [roofH, 0.03, 0.03]], sides, { flat: true }).end());
      const top = h + 0.62 + roofH;
      b.piece(x, top, z, () => {
        b.rod(WOOD, [x, top - 0.2, z], [x, top + 1.0, z], 0.035, 0.025);
        b.at(x, top + 0.5, z).sheet(CLOTH, [0, 1].map((v) => [0, 1, 2, 3].map((u) => [u * 0.32, v * 0.42 * (1 - u * 0.18) + u * 0.04, Math.sin(u * 1.7) * 0.09]))).end();
      });
    }
  };
  // The tall tower stands on the far side; the near corner stays low so it never hides a lane.
  tower(FRONT - DEPTH * 0.55, -HALF - 1.05, 1.35, 4.1);
  tower(FRONT - DEPTH * 0.55, HALF + 0.95, 1.05, 1.55, { roof: false });

  // the keep, behind the farm
  const kx = FRONT - 9.6 - shift;
  const keep = (x, z, w, h, d, roofH) => {
    const n = Math.round(h / 1.2);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) block(i % 2 ? PALE : STONE, x, (i + 0.5) * (h / n), z + (s * d) / 4, w, h / n, d / 2, { shadeLow: i ? 0.92 : 0.6 });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) block(PALE, x + s * (w / 2 - 0.12), h + 0.22, z - d / 2 + ((i + 0.5) * d) / 5, 0.26, 0.46, d / 9);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) block(PALE, x - w / 2 + ((i + 0.5) * w) / 3, h + 0.22, z + s * (d / 2 - 0.12), w / 6, 0.46, 0.26);
    for (let i = 0; i < 3; i++) block(HOLE, x + w / 2 + 0.01, h * 0.66, z - d / 2 + ((i + 0.5) * d) / 3, 0.05, 0.7, 0.26);
    if (roofH) {
      b.piece(x, h + 0.8, z, () => {
        const m = { ...ROOF };
        const X = w * 0.42, Z = d * 0.42;
        b.at(x, h + 0.1, z);
        b.quad([X, 0, Z], [X, 0, -Z], [0, roofH, -Z * 0.8], [0, roofH, Z * 0.8], b.style(m), [0.8, 0.8, 1, 1]);
        b.quad([-X, 0, -Z], [-X, 0, Z], [0, roofH, Z * 0.8], [0, roofH, -Z * 0.8], b.style(m), [0.8, 0.8, 1, 1]);
        b.tri([-X, 0, Z], [X, 0, Z], [0, roofH, Z * 0.8], b.style(m));
        b.tri([X, 0, -Z], [-X, 0, -Z], [0, roofH, -Z * 0.8], b.style(m));
        b.end();
      });
    }
  };
  keep(kx, yard.keep, 4.4, 4.6, yard.deep, 2.0);
  tower(kx + 2.1, yard.tower, 1.2, 5.6, { roofH: 2.3 });
  tower(kx + 2.1, yard.tower2, 1.1, 4.6, { roofH: 2.0 });
  // outer wall of the yard: tall behind, low in front
  for (let i = 0; i < 6 + shift / 1.5; i++) block(STONE, FRONT - 2.6 - i * 1.5, 0.85, -HALF - 1.2, 1.5, 1.7, 0.5);
  for (let i = 0; i < 6 + shift / 1.5; i++) block(PALE, FRONT - 2.6 - i * 1.5, 1.9, -HALF - 1.2, 0.75, 0.4, 0.5);
  for (let i = 0; i < 7 + shift / 1.5; i++) block(STONE, FRONT - 2.2 - i * 1.5, 0.35, HALF + 1.0, 1.5, 0.7, 0.45);
  // yard clutter: a store hut, barrels
  if (yard.hut !== null) b.piece(kx, 0.7, yard.hut, () => {
    b.at(kx + 0.4, 0.6, yard.hut).box({ m: "wood", c: rgb(0x8a6b47), scale: 0.6 }, 2.6, 1.2, 2.6).end();
    for (const s of [1, -1]) b.at(kx + 0.4 + s * 0.72, 1.62, yard.hut, 0, 0, s * -0.62).box({ m: "straw", c: rgb(0xa98a4e), scale: 1.4 }, 1.9, 0.14, 3.1).end();
  });
  for (let i = 0; i < 4; i++) {
    const z = yard.barrels + (i % 2) * 0.7, x = kx + 1.4 + (i >> 1) * 0.72;
    b.piece(x, 0.4, z, () => b.at(x, 0, z).loft(WOOD, [[0, 0.24, 0.24, 0, 0, 0.6], [0.35, 0.31, 0.31], [0.7, 0.24, 0.24]], 9).end());
  }
  return b.build();
}

const VERTEX = /* glsl */ `
attribute vec4 aData;
attribute vec3 aChunk;
uniform float uDamage;
uniform float uFall;
varying vec4 vData;
varying vec2 vMapUv2;
varying vec3 vWorld;
varying float vScar;
float h1(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
`;
const VERTEX_NORMAL = /* glsl */ `
float r1 = h1(aChunk), r2 = h1(aChunk + 3.1), r3 = h1(aChunk + 7.7);
// Damage knocks out the upper stones first; the collapse takes everything else.
float high = clamp(aChunk.y / 5.0, 0.0, 1.0);
float gone = smoothstep(0.0, 0.08, uDamage * (0.1 + high * 0.08) - r1) * step(0.5, uDamage) * step(1.5, aChunk.y);
float ft = max(0.0, uFall * 3.2 - r2 * 1.1 - (1.0 - high) * 0.7);
float drop = max(gone * aChunk.y, min(4.9 * ft * ft, aChunk.y * (0.88 + r3 * 0.1)));
float tilt = (gone * 1.4 + min(1.0, ft) * 1.1) * (r3 - 0.5) * 2.4;
float ct = cos(tilt), st = sin(tilt);
mat3 lean = mat3(ct, st, 0., -st, ct, 0., 0., 0., 1.);
vec3 objectNormal = lean * normal;
`;
const VERTEX_BEGIN = /* glsl */ `
vec3 transformed = lean * (position - aChunk) + aChunk;
transformed.y -= drop;
transformed.xz += (vec2(r2, r3) - 0.5) * (gone * 1.2 + min(1.0, ft) * 1.8);
vData = aData;
vMapUv2 = uv;
vWorld = position;
vScar = r1;
`;
const FRAGMENT = /* glsl */ `
uniform highp sampler2DArray uLayers;
uniform vec3 uTeam;
uniform float uDamage;
varying vec4 vData;
varying vec2 vMapUv2;
varying vec3 vWorld;
varying float vScar;
`;
const FRAGMENT_COLOR = /* glsl */ `
float grain = texture(uLayers, vec3(vMapUv2, floor(vData.y + 0.5))).r * 1.4;
float grime = texture(uLayers, vec3(vWorld.xz * 0.11 + vWorld.y * 0.07, 15.0)).r * 1.4;
diffuseColor.rgb *= vColor * grain * mix(0.8, 1.15, grime);
if (vData.z > 0.5) diffuseColor.rgb *= uTeam;
// cracks, then soot
vec2 q = vWorld.zy * 1.7 + vWorld.x * 0.9;
float crack = abs(texture(uLayers, vec3(q * 0.075, 15.0)).r - 0.70 + sin(q.x * 3.0) * 0.01);
diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0, 0.009 * uDamage, crack)) * 0.7 * step(0.5, uDamage);
float soot = smoothstep(0.8, 3.0, uDamage) * smoothstep(0.35, 0.8, vScar * 0.6 + grime * 0.4);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.026, 0.022), soot * 0.82);
`;

export class Castles {
  constructor(scene, layers, low, rules) {
    this.scene = scene;
    const yard = YARD[rules.lanes];
    const half = (rules.lanes * LANE) / 2;
    const back = yardShift(rules.farmCols);
    this.half = half;
    /** Where smoke rises from a burning castle: distance behind the wall, height, Z. */
    this.smoke = [[7.6 + back, 5.6, yard.tower + 0.2], [1.1, 4.4, -half - 0.8], [9.6 + back, 4.8, yard.keep + 0.6], [1.2, 1.6, half - 4.8]];
    this.level = [0, 0];
    this.maxHp = CASTLE.hp;
    const geometry = (this.geometry = buildCastle(low, rules));
    this.sets = [0, 1].map((right) => {
      const uniforms = {
        uLayers: { value: layers },
        uTeam: { value: new THREE.Color() },
        uDamage: { value: 0 },
        uFall: { value: 0 },
      };
      const patch = (m, depth) => {
        m.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, uniforms);
          sh.vertexShader = sh.vertexShader
            .replace("#include <common>", `#include <common>\n${VERTEX}`)
            .replace("#include <beginnormal_vertex>", VERTEX_NORMAL)
            .replace("#include <begin_vertex>", (depth ? VERTEX_NORMAL : "") + VERTEX_BEGIN);
          if (!depth) {
            sh.fragmentShader = sh.fragmentShader
              .replace("#include <common>", `#include <common>\n${FRAGMENT}`)
              .replace("#include <color_fragment>", FRAGMENT_COLOR);
          }
        };
        m.customProgramCacheKey = () => `castle-${depth}`;
        return m;
      };
      const mesh = new THREE.Mesh(geometry, patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: right ? THREE.BackSide : THREE.FrontSide }), false));
      mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), true);
      if (right) {
        // mirrored along X, so the tall tower is on the far side for this player too
        mesh.material.side = THREE.FrontSide;
        mesh.scale.x = -1;
      }
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, uniforms, damage: 0, target: 0, fall: -1, side: right };
    });
  }
  /** Which side stands on the left: always the player's own. */
  setView(side) {
    this.sets.forEach((s, i) => {
      s.side = i === 0 ? side : 1 - side;
      s.uniforms.uTeam.value.set(TEAM_COLORS[s.side]);
    });
  }
  of(side) {
    return this.sets.find((s) => s.side === side);
  }
  /** Returns the damage stage 0..4 (4 = fallen). */
  setHp(side, hp, quiet = false) {
    const s = this.of(side);
    const k = hp / this.maxHp;
    const stage = hp <= 0 ? 4 : CASTLE.stages.filter((v) => k <= v).length;
    s.target = Math.min(3, stage);
    if (quiet) s.damage = s.target;
    if (quiet) s.fall = -1;
    return (this.level[side] = stage);
  }
  collapse(side) {
    const s = this.of(side);
    if (s.fall < 0) s.fall = 0;
  }
  dispose() {
    this.geometry.dispose();
    for (const s of this.sets) s.mesh.material.dispose(), s.mesh.customDepthMaterial.dispose();
  }
  reset() {
    for (const s of this.sets) (s.damage = s.target = 0), (s.fall = -1);
    this.level = [0, 0];
  }
  update(dt) {
    for (const s of this.sets) {
      s.damage += (s.target - s.damage) * Math.min(1, dt * 1.6);
      if (s.fall >= 0) s.fall = Math.min(1.3, s.fall + dt * 0.42);
      s.uniforms.uDamage.value = s.damage;
      s.uniforms.uFall.value = Math.max(0, s.fall);
    }
  }
}
export const CASTLE_FRONT = FRONT;
