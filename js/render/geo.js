// Builds low-polygon models out of a few simple shapes. Each vertex remembers its bone, its
// material layer, whether it wears the team colour, and at which damage stages it is visible.
import * as THREE from "three";
import { LAYER } from "./textures.js";

const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const n3 = new THREE.Vector3();
const e3 = new THREE.Euler();
const q4 = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);

/** CHANNEL picks which damage counter hides or shows a part. */
export const CHANNEL = { health: 0, shield: 1, flag: 2 };

export class MeshBuilder {
  constructor(low = false) {
    this.low = low;
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.data = []; // bone, layer, team, shine
    this.stage = []; // from, to, channel
    this.chunk = []; // centre of the piece this vertex belongs to (for collapsing castles)
    this.bone = 0;
    this.stack = [new THREE.Matrix4()];
    this.range = [0, 9, 0];
    this.chunkAt = null;
    this.flip = false;
  }
  // ---- placement helpers ----
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    m4.compose(v3.set(x, y, z), q4.setFromEuler(e3.set(rx, ry, rz)), typeof s === "number" ? n3.set(s, s, s) : n3.set(...s));
    this.stack.push(this.stack.at(-1).clone().multiply(m4));
    return this;
  }
  end() {
    this.stack.pop();
    return this;
  }
  on(bone) {
    this.bone = bone;
    return this;
  }
  /** Parts made inside fn are visible only while from <= stage < to. */
  only(from, to, channel, fn) {
    const old = this.range;
    this.range = [from, to, channel];
    fn();
    this.range = old;
    return this;
  }
  piece(x, y, z, fn) {
    const old = this.chunkAt;
    this.chunkAt = [x, y, z];
    fn();
    this.chunkAt = old;
    return this;
  }
  style(mat) {
    return {
      layer: LAYER[mat.m] ?? LAYER.plain,
      color: mat.c ?? [1, 1, 1],
      team: mat.team ?? 0,
      shine: mat.shine ?? 0,
      scale: mat.scale ?? 1.6,
    };
  }
  tri(a, b, c, s, shade = null, normals = null) {
    const M = this.stack.at(-1);
    const flip = M.determinant() < 0;
    const p = [a, b, c].map((q) => v3.set(...q).applyMatrix4(M).toArray());
    let N;
    if (normals) {
      const nm = new THREE.Matrix3().getNormalMatrix(M);
      N = normals.map((q) => n3.set(...q).applyMatrix3(nm).normalize().toArray());
    } else {
      const u = p[1].map((v, i) => v - p[0][i]);
      const w = p[2].map((v, i) => v - p[0][i]);
      n3.set(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]).normalize();
      if (flip) n3.negate();
      const n = n3.toArray();
      N = [n, n, n];
    }
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) {
      const q = p[i];
      const n = N[i];
      const k = shade ? shade[i] : 1;
      this.pos.push(...q);
      this.nor.push(...n);
      // Box mapping: the texture follows the surface without any hand-made UVs.
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
      const uvs = ax > ay && ax > az ? [q[2], q[1]] : ay > az ? [q[0], q[2]] : [q[0], q[1]];
      this.uv.push(uvs[0] * s.scale, uvs[1] * s.scale);
      this.col.push(s.color[0] * k, s.color[1] * k, s.color[2] * k);
      this.data.push(this.bone, s.layer, s.team, s.shine);
      this.stage.push(...this.range);
      this.chunk.push(...(this.chunkAt ?? [0, 0, 0]));
    }
  }
  quad(a, b, c, d, s, shade, normals) {
    this.tri(a, b, c, s, shade && [shade[0], shade[1], shade[2]], normals && [normals[0], normals[1], normals[2]]);
    this.tri(a, c, d, s, shade && [shade[0], shade[2], shade[3]], normals && [normals[0], normals[2], normals[3]]);
  }

  // ---- shapes ----
  /**
   * A tube through rings along Y. Each ring is [y, rx, rz, offsetX, offsetZ, shade].
   * Good for limbs, bodies, helmets, towers and poles.
   */
  loft(mat, rings, sides = 7, { capTop = true, capBottom = true, flat = false, arc = 1, turn = 0 } = {}) {
    const s = this.style(mat);
    if (rings[0][0] > rings.at(-1)[0]) rings = rings.slice().reverse();
    sides = this.low ? Math.max(3, Math.round(sides * 0.5)) : Math.max(4, Math.round(sides * 0.76));
    const open = arc < 1;
    const ang = (i) => turn + (i / sides) * Math.PI * 2 * arc;
    const pt = (r, i) => [Math.sin(ang(i)) * r[1] + (r[3] ?? 0), r[0], Math.cos(ang(i)) * r[2] + (r[4] ?? 0)];
    for (let k = 0; k < rings.length - 1; k++) {
      const a = rings[k];
      const b = rings[k + 1];
      const slope = (r0, r1) => -(((r1[1] + r1[2]) - (r0[1] + r0[2])) / 2) / Math.max(0.0001, Math.abs(r1[0] - r0[0]));
      const slopeAt = (j) => {
        const lo = Math.max(0, j - 1);
        const hi = Math.min(rings.length - 1, j + 1);
        return Math.max(-3, Math.min(3, slope(rings[lo], rings[hi])));
      };
      const sa = slopeAt(k);
      const sb = slopeAt(k + 1);
      for (let i = 0; i < sides; i++) {
        const n = (j, sl) => [Math.sin(ang(j)), sl, Math.cos(ang(j))];
        const shade = [a[5] ?? 1, a[5] ?? 1, b[5] ?? 1, b[5] ?? 1];
        this.quad(pt(a, i), pt(a, i + 1), pt(b, i + 1), pt(b, i), s, shade, flat ? null : [n(i, sa), n(i + 1, sa), n(i + 1, sb), n(i, sb)]);
        if (open) this.quad(pt(b, i), pt(b, i + 1), pt(a, i + 1), pt(a, i), s, shade.map((v) => v * 0.6));
      }
    }
    const cap = (r, top) => {
      for (let i = 1; i < sides - 1; i++) {
        const t = [pt(r, 0), pt(r, i), pt(r, i + 1)];
        this.tri(...(top ? t : [t[0], t[2], t[1]]), s, [r[5] ?? 1, r[5] ?? 1, r[5] ?? 1]);
      }
    };
    if (!open && capTop && rings.at(-1)[1] > 0.004) cap(rings.at(-1), true);
    if (!open && capBottom && rings[0][1] > 0.004) cap(rings[0], false);
    return this;
  }
  /** A box around the origin. `low` darkens the bottom a little, like dirt and soft shadow. */
  box(mat, w, h, d, { taper = 1, shadeLow = 0.78 } = {}) {
    const s = this.style(mat);
    const x = w / 2, y = h / 2, z = d / 2;
    const X = x * taper, Z = z * taper;
    const p = [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [-X, y, -Z], [X, y, -Z], [X, y, Z], [-X, y, Z]];
    const f = (a, b, c, e, k) => this.quad(p[a], p[b], p[c], p[e], s, k);
    const L = shadeLow;
    f(3, 2, 6, 7, [L, L, 1, 1]);
    f(1, 0, 4, 5, [L, L, 1, 1]);
    f(2, 1, 5, 6, [L, L, 1, 1]);
    f(0, 3, 7, 4, [L, L, 1, 1]);
    f(7, 6, 5, 4, [1, 1, 1, 1]);
    f(0, 1, 2, 3, [L, L, L, L]);
    return this;
  }
  /** A round pole from one point to another. */
  rod(mat, from, to, r0, r1 = r0, sides = 5) {
    const a = new THREE.Vector3(...from);
    const d = new THREE.Vector3(...to).sub(a);
    const len = d.length();
    q4.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.stack.push(this.stack.at(-1).clone().multiply(new THREE.Matrix4().compose(a, q4, ONE)));
    this.loft(mat, [[0, r0, r0], [len, r1, r1]], sides);
    return this.end();
  }
  ball(mat, r, sides = 7, squash = 1, rows = 4) {
    const rings = [];
    for (let i = 0; i <= rows; i++) {
      const a = -Math.PI / 2 + (i / rows) * Math.PI;
      rings.push([Math.sin(a) * r * squash, Math.cos(a) * r, Math.cos(a) * r, 0, 0, 0.8 + 0.2 * (i / rows)]);
    }
    return this.loft(mat, rings, sides, { capTop: false, capBottom: false });
  }
  /** A flat outline (points in XY, counter-clockwise) with thickness and an optional bulge. */
  plate(mat, points, thick, { bulge = 0, back = null } = {}) {
    const s = this.style(mat);
    const b = this.style(back ?? mat);
    const cx = points.reduce((n, p) => n + p[0], 0) / points.length;
    const cy = points.reduce((n, p) => n + p[1], 0) / points.length;
    const t = thick / 2;
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      this.tri([cx, cy, t + bulge], [...p, t], [...q, t], s, [1.06, 0.9, 0.9]);
      this.tri([cx, cy, -t + bulge * 0.7], [...q, -t], [...p, -t], b, [0.8, 0.7, 0.7]);
      this.quad([...p, -t], [...q, -t], [...q, t], [...p, t], b, [0.7, 0.7, 0.7, 0.7]);
    });
    return this;
  }
  /** Cloth: a grid sheet seen from both sides. pts[row][col] are positions. */
  sheet(mat, pts, shadeFn = null) {
    const s = this.style(mat);
    for (let r = 0; r < pts.length - 1; r++) {
      for (let c = 0; c < pts[r].length - 1; c++) {
        const k = shadeFn ? [shadeFn(r, c), shadeFn(r, c + 1), shadeFn(r + 1, c + 1), shadeFn(r + 1, c)] : [1, 1, 1, 1];
        this.quad(pts[r][c], pts[r][c + 1], pts[r + 1][c + 1], pts[r + 1][c], s, k);
        this.quad(pts[r + 1][c], pts[r + 1][c + 1], pts[r][c + 1], pts[r][c], s, [k[3], k[2], k[1], k[0]].map((v) => v * 0.85));
      }
    }
    return this;
  }
  get triangles() {
    return this.pos.length / 9;
  }
  build(target = new THREE.BufferGeometry()) {
    const set = (name, list, n) => target.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), n));
    set("position", this.pos, 3);
    set("normal", this.nor, 3);
    set("uv", this.uv, 2);
    set("color", this.col, 3);
    set("aData", this.data, 4);
    set("aStage", this.stage, 3);
    set("aChunk", this.chunk, 3);
    return target;
  }
}

/** sRGB hex to the linear colour used by vertices. */
export const rgb = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
