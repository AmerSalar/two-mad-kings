// Projectiles, smoke, dust, sparks, health bars, tile markers and floating wheat.
// Everything here is pooled: nothing is created while a match is running.
import * as THREE from "three";
import { SIM } from "../config/sim.js";
import { MeshBuilder, rgb } from "./geo.js";
import { LANE, TILE, WALL_TOP } from "./layout.js";
import { canvasTexture, puffTexture } from "./textures.js";

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const vec = new THREE.Vector3();
const dir = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const FORWARD = new THREE.Vector3(0, 0, 1);

/** Smoke, dust, sparks and fire. Two draw calls whatever happens. */
class Particles {
  constructor(scene, max, texture, additive) {
    this.max = max;
    this.next = 0;
    this.p = new Float32Array(max * 3);
    this.v = new Float32Array(max * 3);
    this.look = new Float32Array(max * 4); // r g b a
    this.shape = new Float32Array(max * 2); // size, spin
    this.life = new Float32Array(max);
    this.span = new Float32Array(max).fill(1);
    this.info = new Float32Array(max * 4); // size0, size1, gravity, alpha
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aLook", new THREE.BufferAttribute(this.look, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aShape", new THREE.BufferAttribute(this.shape, 2).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture }, uScale: { value: 1000 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 aLook; attribute vec2 aShape; uniform float uScale; varying vec4 vLook; varying float vSpin;
        void main(){ vLook = aLook; vSpin = aShape.y; vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p; gl_PointSize = aLook.a > 0.003 ? min(256.0, aShape.x * uScale / -p.z) : 0.0; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec4 vLook; varying float vSpin;
        void main(){ vec2 q = gl_PointCoord - 0.5; float c = cos(vSpin), s = sin(vSpin); q = mat2(c, -s, s, c) * q + 0.5;
          vec4 t = texture2D(uMap, q); gl_FragColor = vec4(vLook.rgb * t.rgb, vLook.a * t.a); if (gl_FragColor.a < 0.004) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 9 : 8;
    scene.add(this.points);
  }
  add(x, y, z, vx, vy, vz, life, size0, size1, r, g, b, alpha, gravity = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.look.set([r, g, b, alpha], i * 4);
    this.info.set([size0, size1, gravity, alpha], i * 4);
    this.life[i] = this.span[i] = life;
    this.shape[i * 2 + 1] = x * 7 + z * 3;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.span[i]);
      const j = i * 3;
      const n = i * 4;
      this.v[j + 1] -= this.info[n + 2] * dt;
      const drag = 1 - Math.min(1, dt * 1.4);
      this.v[j] *= drag;
      this.v[j + 2] *= drag;
      this.p[j] += this.v[j] * dt;
      this.p[j + 1] = Math.max(0.03, this.p[j + 1] + this.v[j + 1] * dt);
      this.p[j + 2] += this.v[j + 2] * dt;
      this.look[n + 3] = this.info[n + 3] * Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 9 + 0.25);
      this.shape[i * 2] = this.info[n] + (this.info[n + 1] - this.info[n]) * (1 - k);
      this.shape[i * 2 + 1] += dt * 0.5;
      if (this.life[i] <= 0) this.look[n + 3] = 0;
    }
    for (const a of Object.values(this.points.geometry.attributes)) a.needsUpdate = true;
  }
  clear() {
    this.life.fill(0);
    for (let i = 0; i < this.max; i++) this.look[i * 4 + 3] = 0;
  }
}

/** A row of flat quads drawn in one call. Used for bars, tiles and marks on the ground. */
class Quads {
  constructor(scene, max, material, { flat = true, order = 2 } = {}) {
    const g = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    if (flat) plane.rotateX(-Math.PI / 2);
    g.index = plane.index;
    g.setAttribute("position", plane.attributes.position);
    g.setAttribute("uv", plane.attributes.uv);
    this.a = new Float32Array(max * 4);
    this.b = new Float32Array(max * 4);
    this.c = new Float32Array(max * 4);
    ["iA", "iB", "iC"].forEach((n, i) => g.setAttribute(n, new THREE.InstancedBufferAttribute([this.a, this.b, this.c][i], 4).setUsage(THREE.DynamicDrawUsage)));
    this.max = max;
    this.count = 0;
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }
  begin() {
    this.count = 0;
  }
  add(a0, a1, a2, a3, b0, b1, b2, b3, c0 = 0, c1 = 0, c2 = 0, c3 = 0) {
    if (this.count >= this.max) return;
    const i = this.count++ * 4;
    this.a[i] = a0; this.a[i + 1] = a1; this.a[i + 2] = a2; this.a[i + 3] = a3;
    this.b[i] = b0; this.b[i + 1] = b1; this.b[i + 2] = b2; this.b[i + 3] = b3;
    this.c[i] = c0; this.c[i + 1] = c1; this.c[i + 2] = c2; this.c[i + 3] = c3;
  }
  end() {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count) for (const n of ["iA", "iB", "iC"]) this.geometry.attributes[n].needsUpdate = true;
  }
}

const SHOT_MAX = 128;
const AMMO_LOOK = {
  arrow: (b) => shaft(b, 0.72, 0.014, 0xb59a6a, 0.05, true),
  bolt: (b) => shaft(b, 0.5, 0.018, 0x7a5a36, 0.055, true),
  javelin: (b) => shaft(b, 1.25, 0.018, 0x8a6640, 0.065, false),
  greatbolt: (b) => shaft(b, 1.35, 0.034, 0xa98856, 0.1, true),
  stone: (b) => b.ball({ m: "brick", c: rgb(0x9a9486) }, 0.09, 6),
  boulder: (b) => b.ball({ m: "brick", c: rgb(0x858072) }, 0.24, 8),
};
function shaft(b, len, r, color, tip, feathers) {
  b.at(0, 0, 0, Math.PI / 2);
  b.rod({ m: "wood", c: rgb(color) }, [0, -len / 2, 0], [0, len / 2, 0], r, r, 4);
  b.at(0, len / 2, 0).loft({ m: "steel", c: rgb(0xb4babf) }, [[0, tip * 0.6, tip * 0.6], [tip * 3, 0.002, 0.002]], 4).end();
  if (feathers) for (const t of [0, Math.PI / 2]) b.at(0, -len / 2 + 0.07, 0, 0, t, 0).box({ m: "plain", c: rgb(0xe4dcc8) }, tip * 1.8, 0.14, 0.008).end();
  b.end();
}

export class Effects {
  constructor(scene, quality) {
    this.scene = scene;
    this.puff = puffTexture();
    this.smoke = new Particles(scene, quality.particles, this.puff, false);
    this.fire = new Particles(scene, Math.round(quality.particles * 0.6), this.puff, true);
    this.shots = new Map();
    this.spent = [];
    this.meshes = {};
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const [name, make] of Object.entries(AMMO_LOOK)) {
      const b = new MeshBuilder(false);
      make(b);
      const mesh = new THREE.InstancedMesh(b.build(), mat, SHOT_MAX);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = name === "boulder" || name === "javelin" || name === "greatbolt";
      mesh.count = 0;
      scene.add(mesh);
      this.meshes[name] = mesh;
    }
    this.makeBars();
    this.makeTiles();
    this.makeMarks();
    this.makeFloats();
    this.emitters = [];
    this.shake = 0;
    this.fires = [0, 0];
    this.clock = 0;
  }

  // ---- shots ----
  shot(shot, unit, layout, now) {
    const p = unit?.p;
    const v = {
      shot,
      x0: layout.x(shot.x) + layout.facing(shot.side) * 0.5,
      y0: (p?.y ?? 0) + (shot.ammo === "greatbolt" ? 0.95 : shot.ammo === "boulder" ? 2.0 : 1.5),
      z0: p && shot.fromLane === shot.lane ? p.z : layout.z(shot.fromLane),
      z1: layout.z(shot.lane),
      f: layout.facing(shot.side),
      start: now,
      lob: shot.aim !== null,
      x1: shot.aim !== null ? layout.x(shot.aim) : 0,
      x: 0, y: 0, z: 0,
      end: null,
    };
    v.time = v.lob ? shot.left : 9;
    v.arc = v.lob ? Math.max(1.6, Math.abs(v.x1 - v.x0) * 0.22) : 0;
    this.shots.set(shot.id, v);
  }
  shotEnd(id, x, hit, layout, now) {
    const v = this.shots.get(id);
    if (!v) return null;
    v.end = { x: layout.x(x), hit, at: now };
    return v;
  }
  /** Places a shot in the air. Straight shots rise and dip a little: they fly in real arcs. */
  fly(v, now) {
    const t = now - v.start;
    if (v.lob) {
      const k = Math.min(1, t / v.time);
      v.x = v.x0 + (v.x1 - v.x0) * k;
      v.z = v.z0 + (v.z1 - v.z0) * k;
      v.y = v.y0 + (0.6 - v.y0) * k + v.arc * 4 * k * (1 - k);
      dir.set((v.x1 - v.x0) / v.time, (0.6 - v.y0) / v.time + (v.arc * 4 * (1 - 2 * k)) / v.time, (v.z1 - v.z0) / v.time);
      return k >= 1;
    }
    const speed = SIM.projectileSpeed * TILE;
    const far = t * speed;
    const reach = v.shot.left * TILE;
    const k = Math.min(1, far / reach);
    v.x = v.x0 + v.f * far;
    const turn = Math.min(1, far / (TILE * 2.4));
    v.z = v.z0 + (v.z1 - v.z0) * turn * turn * (3 - 2 * turn);
    const h = Math.min(0.9, reach * 0.028);
    v.y = v.y0 + (0.75 - v.y0) * k * k + h * 4 * k * (1 - k);
    dir.set(v.f * speed, (h * 4 * (1 - 2 * k) + (0.75 - v.y0) * 2 * k) * (speed / reach), 0);
    if (v.end) return (v.x - v.end.x) * v.f >= -0.25;
    return k >= 1;
  }
  drawShots(now) {
    for (const m of Object.values(this.meshes)) m.count = 0;
    const put = (v, d) => {
      const mesh = this.meshes[v.shot.ammo];
      if (!mesh || mesh.count >= SHOT_MAX) return;
      const i = mesh.count++;
      quat.setFromUnitVectors(FORWARD, vec.copy(d).normalize());
      m4.compose(vec.set(v.x, v.y, v.z), quat, one);
      mesh.setMatrixAt(i, m4);
      const lit = v.shot.lit;
      const tar = v.shot.tar;
      mesh.instanceColor.setXYZ(i, lit ? 2.4 : tar ? 0.25 : 1, lit ? 1.3 : tar ? 0.22 : 1, lit ? 0.5 : tar ? 0.2 : 1);
    };
    for (const [id, v] of this.shots) {
      const done = this.fly(v, now);
      put(v, dir);
      if (v.shot.lit && Math.random() < 0.55) this.fire.add(v.x, v.y, v.z, 0, 0.4, 0, 0.25, 0.4, 0.1, 1, 0.5, 0.12, 0.7);
      if (done || now - v.start > 6) {
        this.shots.delete(id);
        this.land(v, now);
      }
    }
    // arrows that missed stay in the ground for a moment
    let live = 0;
    for (const s of this.spent) {
      if (now - s.at > 3 || now < s.at - 1) continue;
      this.spent[live++] = s;
      put(s, s.d);
    }
    this.spent.length = live;
    for (const m of Object.values(this.meshes)) {
      m.visible = m.count > 0;
      if (m.count) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
  }
  land(v, now) {
    const { ammo } = v.shot;
    const hit = v.end?.hit;
    if (ammo === "boulder") {
      this.dust(v.x, 0.2, v.z, 12, 1.5);
      this.chips(v.x, 0.3, v.z, 10, 0.5, 0.47, 0.42);
      this.mark(v.x, v.z, 1.0, now);
      this.shake = Math.max(this.shake, 0.12);
      this.onLand?.(ammo, v.x, hit);
    } else {
      if (hit) this.impact(v.x, v.y, v.z);
      else if (ammo !== "stone" && this.spent.length < 60) this.spent.push({ shot: v.shot, x: v.x, y: 0.2, z: v.z, at: now, d: new THREE.Vector3(v.f, -0.9, 0) });
      this.onLand?.(ammo, v.x, hit);
    }
    if (v.shot.lit) this.sparks(v.x, v.y, v.z, 5);
  }

  // ---- bursts ----
  impact(x, y, z) {
    for (let i = 0; i < 3; i++) this.smoke.add(x, y, z, rnd(1.2), 0.5 + rnd(0.5), rnd(1), 0.35, 0.16, 0.5, 0.78, 0.7, 0.56, 0.5);
  }
  dust(x, y, z, n = 5, size = 0.8) {
    for (let i = 0; i < n; i++) this.smoke.add(x + rnd(0.5), y, z + rnd(0.5), rnd(1.6), 0.35 + Math.random() * 0.6, rnd(1.3), 0.7 + Math.random() * 0.6, size * 0.4, size * 1.3, 0.55, 0.46, 0.33, 0.42);
  }
  chips(x, y, z, n, r, g, b) {
    for (let i = 0; i < n; i++) this.smoke.add(x, y, z, rnd(3.4), 2 + Math.random() * 2.6, rnd(3), 0.7, 0.13, 0.08, r, g, b, 1, 9);
  }
  sparks(x, y, z, n) {
    for (let i = 0; i < n; i++) this.fire.add(x, y, z, rnd(3), 1 + Math.random() * 2, rnd(3), 0.35, 0.14, 0.03, 1, 0.75, 0.35, 1, 6);
  }
  blast(x, z, radius, kind, now) {
    const big = kind === "mine" ? 1.2 : radius;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28;
      const r = Math.random() * big * 1.5;
      this.fire.add(x + Math.cos(a) * r * 0.5, 0.4, z + Math.sin(a) * r * 0.5, Math.cos(a) * 3.4, 1.5 + Math.random() * 3.4, Math.sin(a) * 3.4, 0.35 + Math.random() * 0.35, 1.5, 0.5, 1, 0.5, 0.16, 0.85);
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 6.28;
      const s = 1 + Math.random() * 2.4;
      this.smoke.add(x, 0.5, z, Math.cos(a) * s, 0.8 + Math.random() * 1.8, Math.sin(a) * s, 1.4 + Math.random(), 1.0, 2.8, 0.2, 0.18, 0.16, 0.6);
    }
    this.chips(x, 0.3, z, 18, 0.32, 0.24, 0.16);
    this.sparks(x, 0.6, z, 18);
    this.mark(x, z, radius * 1.5, now);
    this.shake = Math.max(this.shake, 0.3);
  }
  smokeColumn(x, y, z, size, heat) {
    this.smoke.add(x + rnd(0.3), y, z + rnd(0.3), 0.5 + rnd(0.3), 1.3 + Math.random() * 0.6, rnd(0.3), 2.6 + Math.random(), size, size * 3.2, 0.13, 0.12, 0.11, 0.42);
    if (heat) for (let i = 0; i < 2; i++) this.fire.add(x + rnd(0.5), y - 0.1, z + rnd(0.5), rnd(0.3), 1.1 + Math.random(), rnd(0.3), 0.5, size * 1.1, size * 0.3, 1, 0.42, 0.12, 0.8);
  }

  // ---- health bars ----
  makeBars() {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `attribute vec4 iA; attribute vec4 iB; varying vec2 vUv; varying vec4 vB;
        void main(){ vUv = uv; vB = iB; vec4 p = viewMatrix * vec4(iA.xyz, 1.0); p.xy += position.xy * vec2(iA.w, 0.13); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vB;
        void main(){ vec3 c = vec3(0.045, 0.04, 0.035); float e = 0.045;
          if (vUv.x > e && vUv.x < 1.0 - e && vUv.y > 0.2 && vUv.y < 0.8) {
            float x = (vUv.x - e) / (1.0 - 2.0 * e);
            vec3 team = vB.z < 0.5 ? vec3(0.32, 0.56, 0.92) : vec3(0.90, 0.30, 0.22);
            if (vB.y > 0.0 && vUv.y > 0.58) c = x < vB.y ? vec3(0.86, 0.84, 0.76) : c;
            else c = x < vB.x ? team * (0.75 + 0.4 * vUv.y) : c + 0.07; }
          gl_FragColor = vec4(c, 0.92);
        }`,
    });
    this.bars = new Quads(this.scene, 420, mat, { flat: false, order: 10 });
  }
  // ---- tile markers ----
  makeTiles() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec2 vUv; varying vec4 vB; varying vec2 vSize;
        void main(){ vUv = uv; vB = iB; vSize = vec2(iA.w, iC.x);
          gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + position * vec3(iA.w, 1.0, iC.x), 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec4 vB; varying vec2 vSize;
        void main(){ vec2 d = min(vUv, 1.0 - vUv) * vSize; float e = min(d.x, d.y);
          float edge = 1.0 - smoothstep(0.03, 0.075, e); float glow = 1.0 - smoothstep(0.0, 0.55, e);
          float a = vB.a * (0.16 + 0.75 * edge + 0.2 * glow) * (0.9 + 0.1 * sin(uTime * 4.0));
          gl_FragColor = vec4(vB.rgb, a);
          #include <colorspace_fragment>
        }`,
    });
    this.tileMaterial = mat;
    this.tiles = new Quads(this.scene, 160, mat, { order: 3 });
  }
  // ---- scorch marks ----
  makeMarks() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.puff } },
      transparent: true,
      depthWrite: false,
      vertexShader: "attribute vec4 iA; attribute vec4 iB; varying vec2 vUv; varying float vK; void main(){ vUv = uv; vK = iB.x; gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + position * iA.w, 1.0); }",
      fragmentShader: "uniform sampler2D uMap; varying vec2 vUv; varying float vK; void main(){ gl_FragColor = vec4(vec3(0.035, 0.028, 0.02), texture2D(uMap, vUv).a * vK); }",
    });
    this.markQuads = new Quads(this.scene, 48, mat, { order: 1 });
    this.marks = [];
  }
  mark(x, z, r, now) {
    if (this.marks.length >= 48) this.marks.shift();
    this.marks.push({ x, z, r, at: now });
  }
  // ---- floating "+10" ----
  /** The "+10" above a farmer. All farmers of a match give the same amount. */
  floatPicture(amount) {
    return canvasTexture(256, 128, (g) => {
      g.font = "bold 74px Georgia, 'Times New Roman', serif";
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.lineWidth = 12;
      g.lineJoin = "round";
      g.strokeStyle = "rgba(28,20,8,.9)";
      g.fillStyle = "#f3d27a";
      const text = `+${amount}`;
      g.strokeText(text, 84, 68);
      g.fillText(text, 84, 68);
      drawWheat(g, 44, 66, 46);
    });
  }
  setHarvest(amount) {
    if (this.harvest === amount) return;
    this.harvest = amount;
    this.floatMap.value?.dispose();
    this.floatMap.value = this.floatPicture(amount);
  }
  makeFloats() {
    this.floatMap = { value: null };
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: this.floatMap },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: "attribute vec4 iA; attribute vec4 iB; varying vec2 vUv; varying float vK; void main(){ vUv = uv; vK = iB.x; vec4 p = viewMatrix * vec4(iA.xyz, 1.0); p.xy += position.xy * vec2(iA.w, iA.w * 0.5); gl_Position = projectionMatrix * p; }",
      fragmentShader: "uniform sampler2D uMap; varying vec2 vUv; varying float vK; void main(){ vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(t.rgb, t.a * vK);\n#include <colorspace_fragment>\n}",
    });
    this.floatQuads = new Quads(this.scene, 32, mat, { flat: false, order: 11 });
    this.floats = [];
  }
  float(x, y, z, now) {
    if (this.floats.length >= 32) this.floats.shift();
    this.floats.push({ x, y, z, at: now });
  }

  update(dt, now) {
    this.clock += dt;
    this.drawShots(now);
    this.smoke.update(dt);
    this.fire.update(dt);
    this.tileMaterial.uniforms.uTime.value = this.clock;
    this.markQuads.begin();
    this.marks = this.marks.filter((m) => now - m.at < 14 && now >= m.at - 1);
    for (const m of this.marks) this.markQuads.add(m.x, 0.03, m.z, m.r * 2, Math.min(0.8, (14 - (now - m.at)) * 0.2), 0, 0, 0);
    this.markQuads.end();
    this.floatQuads.begin();
    this.floats = this.floats.filter((f) => now - f.at < 1.3 && now >= f.at - 1);
    for (const f of this.floats) {
      const k = (now - f.at) / 1.3;
      this.floatQuads.add(f.x, f.y + k * 1.1, f.z, 1.45, 1 - k * k, 0, 0, 0);
    }
    this.floatQuads.end();
    this.shake = Math.max(0, this.shake - dt * 0.9);
  }
  reset() {
    this.shots.clear();
    this.spent.length = this.marks.length = this.floats.length = 0;
    this.smoke.clear();
    this.fire.clear();
    this.shake = 0;
  }
  setScale(pixels) {
    this.smoke.material.uniforms.uScale.value = this.fire.material.uniforms.uScale.value = pixels;
  }
}
const rnd = (s) => (Math.random() - 0.5) * 2 * s;

/** A small ear of wheat, also used by the interface. */
export function drawWheat(g, x, y, size) {
  g.save();
  g.translate(x, y);
  g.rotate(0.25);
  g.strokeStyle = "#8a6a26";
  g.lineWidth = size * 0.09;
  g.beginPath();
  g.moveTo(0, size * 0.75);
  g.quadraticCurveTo(size * 0.08, 0, 0, -size * 0.6);
  g.stroke();
  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      g.save();
      g.translate(0, -size * 0.5 + i * size * 0.2);
      g.rotate(s * 0.65);
      g.fillStyle = i % 2 ? "#f0c95e" : "#dcae45";
      g.strokeStyle = "#7a5a1c";
      g.lineWidth = size * 0.035;
      g.beginPath();
      g.ellipse(0, -size * 0.12, size * 0.085, size * 0.18, 0, 0, 7);
      g.fill();
      g.stroke();
      g.restore();
    }
  }
  g.restore();
}
export { LANE, WALL_TOP };
