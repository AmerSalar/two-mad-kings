// The battlefield: ground, stream, farms, grass, trees and rocks. All painted and built by code.
import * as THREE from "three";
import { MAP } from "../config/map.js";
import { MAX_FARM_COLS } from "../config/matchRules.js";
import { createRng } from "../engine/rng.js";
import { MeshBuilder, rgb } from "./geo.js";
import { FARM_SHIFT, LANE, TILE } from "./layout.js";
import { clamp, fbm, mix, noise, smooth } from "./noise.js";
import { canvasTexture } from "./textures.js";

const W = 150; // ground size in metres
const D = 66;
const HALF_LEN = (MAP.laneTiles / 2) * TILE;
const farmX = (col) => -HALF_LEN - (1.5 + col + FARM_SHIFT) * TILE;

/** Number of a farm tile in the wheat shader: side on the screen, column behind the wall, row. */
const PLOTS = 2 * MAX_FARM_COLS * MAP.lanes;
export const plot = (right, col, row) => (right * MAX_FARM_COLS + col) * MAP.lanes + row;

const streamX = (z) => Math.sin(z * 0.33) * 0.5 + Math.sin(z * 0.81 + 1) * 0.18;

function groundTexture(size, { lanes, farmCols }) {
  const HALF_Z = (lanes * LANE) / 2;
  const w = size * 2;
  const h = size;
  const palette = {
    grass: [98, 102, 60], dry: [131, 124, 72], dark: [70, 80, 46], earth: [124, 99, 66], mud: [84, 66, 45], sand: [140, 122, 88], soil: [92, 68, 45], cobble: [128, 120, 104],
  };
  return canvasTexture(w, h, (g) => {
    const img = g.createImageData(w, h);
    let o = 0;
    const c = [0, 0, 0];
    const blend = (p, k) => { for (let i = 0; i < 3; i++) c[i] += (p[i] - c[i]) * k; };
    for (let py = 0; py < h; py++) {
      const z = (py / h - 0.5) * D;
      const laneF = z / LANE + lanes / 2;
      const inLane = laneF > 0 && laneF < lanes;
      const across = Math.abs(laneF - Math.floor(laneF) - 0.5) * 2; // 0 middle of a lane, 1 edge
      for (let px = 0; px < w; px++) {
        const x = (px / w - 0.5) * W;
        const n1 = fbm(x * 0.09 + 40, z * 0.09 + 11, 4);
        const n2 = noise(x * 1.3, z * 1.3);
        const n3 = noise(x * 4.1 + 7, z * 4.1);
        c[0] = palette.grass[0]; c[1] = palette.grass[1]; c[2] = palette.grass[2];
        blend(palette.dry, smooth(0.48, 0.72, n1) * 0.75);
        blend(palette.dark, smooth(0.55, 0.32, n1) * 0.6);
        if (inLane && Math.abs(x) < HALF_LEN) {
          // worn paths down the middle of each lane, with two faint furrows
          const wander = (noise(x * 0.22, Math.floor(laneF) * 9.7) - 0.5) * 0.5;
          const a = Math.abs(laneF - Math.floor(laneF) - 0.5 + wander * 0.35) * 2;
          const wear = noise(x * 0.35 + 90, Math.floor(laneF) * 13.1 + z * 0.2);
          blend(palette.earth, smooth(0.62, 0.12, a + (n2 - 0.5) * 0.4) * (0.42 + wear * 0.5));
          blend(palette.mud, smooth(0.08, 0.0, Math.abs(a - 0.24) - 0.02) * 0.28 * wear);
          blend(palette.dark, smooth(0.86, 1.0, across) * 0.32 * (0.6 + n2 * 0.6));
        }
        // stream bed and banks
        const s = Math.abs(x - streamX(z));
        blend(palette.sand, smooth(2.6, 1.5, s + n2 * 0.7) * 0.75);
        blend(palette.mud, smooth(1.6, 0.9, s + n2 * 0.3));
        // trampled ground at the walls, packed yard behind them, farm soil in rows
        const ax = Math.abs(x);
        if (inLane) blend(palette.mud, smooth(HALF_LEN - 2.6, HALF_LEN, ax + n2 * 1.2) * smooth(HALF_LEN + 1, HALF_LEN - 0.5, ax) * 0.75);
        if (ax > HALF_LEN && ax < HALF_LEN + 13 + Math.max(0, farmCols - 2) * TILE && Math.abs(z) < HALF_Z + 1.2) {
          blend(palette.earth, 0.72 + n2 * 0.2);
          const f0 = HALF_LEN + (1 + FARM_SHIFT) * TILE;
          if (ax > f0 && ax < f0 + farmCols * TILE && inLane) {
            const inset = Math.min(ax - f0, f0 + farmCols * TILE - ax, (0.5 - across / 2) * LANE);
            const row = Math.sin(z * ((Math.PI * 2 * 5) / LANE));
            c[0] = mix(palette.soil[0], 62, row * 0.5 + 0.5); c[1] = mix(palette.soil[1], 45, row * 0.5 + 0.5); c[2] = mix(palette.soil[2], 30, row * 0.5 + 0.5);
            blend(palette.earth, smooth(0.16, 0.02, inset));
          }
        }
        // mud and battle wear in patches, fine grain everywhere
        blend(palette.mud, smooth(0.68, 0.82, fbm(x * 0.2 + 3, z * 0.2 + 77, 3)) * 0.6);
        const k = 0.8 + n3 * 0.22 + n2 * 0.16;
        const edge = smooth(D / 2, D / 2 - 10, Math.abs(z));
        img.data[o++] = c[0] * k * mix(0.75, 1, edge);
        img.data[o++] = c[1] * k * mix(0.8, 1, edge);
        img.data[o++] = c[2] * k * mix(0.8, 1, edge);
        img.data[o++] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}

/** Instanced plants that sway in the wind. `grow` lets wheat be cut and grow again. */
function swayMaterial(uniforms, wheat) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        uniform float uTime; uniform float uWind;
        ${wheat ? `attribute vec2 aTile; uniform float uGrow[${PLOTS}]; uniform float uCut[${PLOTS}];` : ""}`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
      .replace("#include <begin_vertex>", `
        vec3 transformed = position;
        vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        ${wheat ? `
        int tile = int(aTile.x + 0.5);
        // the scythe passes over the tile from one side to the other, then the wheat grows back
        float tall = uGrow[tile];
        float cut = uCut[tile];
        float here = aTile.y;
        float since = cut - here * 0.35;
        tall *= since < 0.0 ? 1.0 : clamp(0.22 + since * 0.95, 0.22, 1.0);
        transformed.y *= max(tall, 0.02);` : ""}
        float bend = position.y * position.y * uWind * (${wheat ? "0.55" : "0.9"});
        transformed.x += bend * (sin(uTime * 1.7 + root.x * 0.5 + root.z * 0.35) * 0.35 + 0.25 + sin(uTime * 4.1 + root.x * 2.0) * 0.08);
        transformed.z += bend * cos(uTime * 1.3 + root.x * 0.8) * 0.14;`);
  };
  const shade = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    shade(sh);
    // light both faces of a blade the same way
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  m.customProgramCacheKey = () => (wheat ? "wheat" : "grass");
  return m;
}

export class World {
  /** rules: { lanes, farmCols } of the match. */
  constructor(scene, layers, quality, { lanes, farmCols }) {
    this.scene = scene;
    this.lanes = lanes;
    this.farmCols = farmCols;
    this.halfZ = (lanes * LANE) / 2;
    this.uniforms = { uTime: { value: 0 }, uWind: { value: 1 }, uGrow: { value: new Float32Array(PLOTS) }, uCut: { value: new Float32Array(PLOTS).fill(9) } };
    this.rng = createRng(4242);
    this.makeGround();
    this.makeStream();
    this.makeWheat();
    this.makeGrass(quality.grass);
    this.makeProps(layers);
  }
  makeGround() {
    const g = new THREE.PlaneGeometry(W, D, 100, 44).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      // flat where people fight, rolling hills outside
      const out = Math.max(0, Math.abs(z) - this.halfZ - 2.5);
      const hill = z < 0 ? out * out * 0.03 : out * 0.02;
      const bed = smooth(1.35, 0.5, Math.abs(x - streamX(z))) * -0.14;
      p.setY(i, Math.min(5, hill * (0.4 + fbm(x * 0.06, z * 0.1, 3))) + bed);
    }
    g.computeVertexNormals();
    const detail = this.detail = canvasTexture(256, 256, (c) => {
      const img = c.createImageData(256, 256);
      for (let i = 0, y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const v = 128 + (noise(x * 0.5, y * 0.5) - 0.5) * 80 + (noise(x * 0.125, y * 0.125) - 0.5) * 60;
        img.data[i++] = v; img.data[i++] = v; img.data[i++] = v; img.data[i++] = 255;
      }
      c.putImageData(img, 0, 0);
    }, { srgb: false, repeat: true });
    const mat = new THREE.MeshLambertMaterial({ map: groundTexture(1024, this) });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = { value: detail };
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uDetail;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          diffuseColor.rgb *= 0.35 + 1.3 * texture2D(uDetail, vMapUv * vec2(${(W / 4).toFixed(1)}, ${(D / 4).toFixed(1)})).r;`);
    };
    this.ground = new THREE.Mesh(g, mat);
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
  }
  makeStream() {
    const rows = 60;
    const pos = [];
    const uv = [];
    const index = [];
    for (let i = 0; i <= rows; i++) {
      const z = (i / rows - 0.5) * D;
      const wide = 0.95 + noise(z * 0.6, 4) * 0.35;
      pos.push(streamX(z) - wide, -0.035, z, streamX(z) + wide, -0.035, z);
      uv.push(0, z, 1, z);
      if (i < rows) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uniforms.uTime },
      transparent: true,
      depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 vUv; uniform float uTime;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 p = vec2(vUv.x * 3.0, vUv.y * 1.5 - uTime * 0.7);
          float a = n(p * 1.6) * 0.6 + n(p * 3.7 + 4.0) * 0.4;
          float side = min(vUv.x, 1.0 - vUv.x);
          vec3 c = mix(vec3(0.10, 0.13, 0.115), vec3(0.24, 0.30, 0.28), a);
          c += vec3(0.75, 0.68, 0.52) * smoothstep(0.70, 0.86, a) * 0.55;
          c = mix(c, vec3(0.62, 0.62, 0.56), smoothstep(0.13, 0.0, side + (a - 0.5) * 0.14) * 0.5);
          gl_FragColor = vec4(c, smoothstep(0.0, 0.08, side) * 0.88);
          #include <colorspace_fragment>
        }`,
    });
    this.stream = new THREE.Mesh(g, m);
    this.stream.renderOrder = 1;
    this.scene.add(this.stream);
  }
  blades(count, height, spread, colors, wide) {
    const pos = [];
    const col = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.4;
      const r = spread * (0.4 + 0.6 * ((i * 0.618) % 1));
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = height * (0.75 + 0.35 * ((i * 0.37) % 1));
      const dx = Math.cos(a + 1.5) * wide;
      const dz = Math.sin(a + 1.5) * wide;
      pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + Math.cos(a) * r * 0.7, h, z + Math.sin(a) * r * 0.7);
      col.push(...colors[0], ...colors[0], ...colors[1]);
    }
    return { pos, col };
  }
  makeWheat() {
    const { pos, col } = this.blades(5, 0.72, 0.13, [rgb(0x6e6a2e), rgb(0xcaa550)], 0.02);
    // ears of wheat at the top of each stalk
    for (let i = 0; i < 5; i++) {
      const [x, y, z] = pos.slice(i * 9 + 6, i * 9 + 9);
      const gold = rgb(i % 2 ? 0xd8b35c : 0xc2973f);
      pos.push(x - 0.045, y - 0.16, z, x + 0.045, y - 0.16, z, x, y + 0.09, z, x, y - 0.16, z - 0.045, x, y - 0.16, z + 0.045, x, y + 0.09, z);
      for (let k = 0; k < 6; k++) col.push(...gold);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const per = 9 * 7;
    const count = 2 * this.farmCols * this.lanes * per;
    const mesh = new THREE.InstancedMesh(g, swayMaterial(this.uniforms, true), count);
    const tile = new Float32Array(count * 2);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let s = 0; s < 2; s++) {
      for (let col2 = 0; col2 < this.farmCols; col2++) {
        for (let lane = 0; lane < this.lanes; lane++) {
          for (let k = 0; k < per; k++, i++) {
            const u = ((k % 9) + 0.5) / 9 - 0.5 + (this.rng.next() - 0.5) * 0.06;
            const v = (Math.floor(k / 9) + 0.5) / 7 - 0.5 + (this.rng.next() - 0.5) * 0.05;
            const x = farmX(col2) * (s ? -1 : 1) + u * TILE * 0.9;
            const z = (lane - (this.lanes - 1) / 2) * LANE + v * LANE * 0.86;
            m.makeRotationY(this.rng.next() * 6.28).scale(new THREE.Vector3(1, 0.85 + this.rng.next() * 0.35, 1)).setPosition(x, 0, z);
            mesh.setMatrixAt(i, m);
            tile[i * 2] = plot(s, col2, lane);
            tile[i * 2 + 1] = v + 0.5;
          }
        }
      }
    }
    g.setAttribute("aTile", new THREE.InstancedBufferAttribute(tile, 2));
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.wheat = mesh;
    this.scene.add(mesh);
  }
  makeGrass(count) {
    if (this.grass) {
      this.scene.remove(this.grass);
      this.grass.geometry.dispose();
    }
    const rng = createRng(99);
    const { pos, col } = this.blades(5, 0.3, 0.12, [rgb(0x47532a), rgb(0x8a8f4c)], 0.028);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const mesh = new THREE.InstancedMesh(g, swayMaterial(this.uniforms, false), count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      let x, z;
      const onField = i % 3 !== 0;
      do {
        x = (rng.next() - 0.5) * (onField ? HALF_LEN * 2 : 100);
        z = onField
          ? (rng.int(this.lanes + 1) - this.lanes / 2) * LANE + (rng.next() - 0.5) * 0.75 // along the lane edges
          : (rng.next() < 0.6 ? -1 : 1) * (this.halfZ + 0.8 + rng.next() * 9);
      } while (Math.abs(x - streamX(z)) < 1.4 || (Math.abs(x) > HALF_LEN - 0.5 && Math.abs(z) < this.halfZ + 1.5));
      const s = 0.6 + rng.next() * 0.9;
      m.makeRotationY(rng.next() * 6.28).scale(new THREE.Vector3(s * 1.2, s, s * 1.2)).setPosition(x, onField ? 0 : this.heightAt(x, z), z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new THREE.Color().setScalar(0.75 + rng.next() * 0.5));
    }
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.grass = mesh;
    this.scene.add(mesh);
  }
  heightAt(x, z) {
    const out = Math.max(0, Math.abs(z) - this.halfZ - 2.5);
    return Math.min(5, (z < 0 ? out * out * 0.03 : out * 0.02) * (0.4 + fbm(x * 0.06, z * 0.1, 3)));
  }
  makeProps(layers) {
    const rng = this.rng;
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uLayers = { value: layers };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aData; varying float vLayer; varying vec2 vMapUv2;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLayer = aData.y; vMapUv2 = uv;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform highp sampler2DArray uLayers; varying float vLayer; varying vec2 vMapUv2;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= texture(uLayers, vec3(vMapUv2, floor(vLayer + 0.5))).r * 1.4;");
    };
    const place = (build, spots, shadow = true) => {
      const b = new MeshBuilder(false);
      build(b);
      const mesh = new THREE.InstancedMesh(b.build(), material, spots.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      spots.forEach(([x, z, s, turn, tint = 1, y = null], i) => {
        m.compose(new THREE.Vector3(x, y ?? this.heightAt(x, z), z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(s, s, s));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, new THREE.Color().setScalar(tint));
      });
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return mesh;
    };
    const BARK = { m: "wood", c: rgb(0x54402c), scale: 0.8 };
    const PINE = { m: "fur", c: rgb(0x3d4d2c), scale: 0.9 };
    const LEAF = { m: "wool", c: rgb(0x5e6a31), scale: 1.2 };
    const GOLD = { m: "wool", c: rgb(0x8a7434), scale: 1.2 };
    const ROCK = { m: "brick", c: rgb(0x837d70), scale: 0.6 };
    const far = (n, z0, z1, s0, s1) => Array.from({ length: n }, () => {
      const x = (rng.next() - 0.5) * 118;
      return [x, -(this.halfZ + z0 + rng.next() * (z1 - z0)), s0 + rng.next() * (s1 - s0), rng.next() * 6, 0.75 + rng.next() * 0.45];
    }).filter(([x, z]) => Math.abs(x - streamX(z)) > 2 && !(Math.abs(x) > HALF_LEN - 1 && Math.abs(x) < HALF_LEN + 15 + Math.max(0, this.farmCols - 2) * TILE && z > -this.halfZ - 3.4));
    place((b) => {
      b.loft(BARK, [[0, 0.16, 0.16], [1.2, 0.1, 0.1]], 6);
      for (let i = 0; i < 4; i++) b.at(0, 0.7 + i * 0.72, 0, 0, i * 0.9).loft(PINE, [[0, 1.05 - i * 0.21, 1.05 - i * 0.21, 0, 0, 0.5], [1.15, 0.04, 0.04]], 9, { flat: true }).end();
    }, far(70, 3, 16, 0.8, 1.5));
    const crown = (m) => (b) => {
      b.loft(BARK, [[0, 0.2, 0.2], [1.1, 0.12, 0.12], [1.7, 0.08, 0.08]], 6);
      for (const [x, y, z, r] of [[0, 2.2, 0, 0.95], [0.65, 1.8, 0.2, 0.65], [-0.6, 1.9, -0.2, 0.7], [0.1, 1.8, -0.6, 0.62], [-0.1, 1.75, 0.6, 0.6]]) b.at(x, y, z, x, y).ball(m, r, 7, 0.85, 4).end();
    };
    place(crown(LEAF), far(34, 2.6, 13, 0.8, 1.35));
    place(crown(GOLD), far(16, 2.8, 11, 0.75, 1.2));
    const rocks = [];
    for (let i = 0; i < 60; i++) {
      const near = rng.next() < 0.45;
      const x = (rng.next() - 0.5) * 100;
      const z = near ? this.halfZ + 1 + rng.next() * 6 : -(this.halfZ + 0.9 + rng.next() * 8);
      if (Math.abs(x) < HALF_LEN - 1) rocks.push([x, z, 0.15 + rng.next() ** 2 * 0.5, rng.next() * 6, 0.8 + rng.next() * 0.4]);
    }
    // stones along the stream, and flat ones to cross on in every lane
    for (let i = 0; i < 56; i++) {
      const z = (rng.next() - 0.5) * 40;
      rocks.push([streamX(z) + (rng.next() < 0.5 ? -1 : 1) * (1.05 + rng.next() * 0.5), z, 0.12 + rng.next() * 0.2, rng.next() * 6, 0.7 + rng.next() * 0.5, -0.03]);
    }
    for (let l = 0; l < this.lanes; l++) for (let k = -1; k <= 1; k++) {
      const z = (l - (this.lanes - 1) / 2) * LANE + k * 0.12;
      rocks.push([streamX(z) + k * 0.62, z, 0.36, rng.next() * 6, 1.05, -0.2]);
    }
    place((b) => {
      const r = [];
      for (let i = 0; i <= 3; i++) r.push([-0.3 + i * 0.33, [0.75, 1, 0.75, 0.25][i], [0.62, 0.8, 0.62, 0.2][i], i * 0.05, 0, 0.7 + i * 0.12]);
      b.loft(ROCK, r, 9, { flat: true });
    }, rocks);
    // posts with cord mark the border on both banks
    const posts = [];
    for (let l = 0; l <= this.lanes; l++) for (const s of [-1, 1]) {
      const z = (l - this.lanes / 2) * LANE;
      posts.push([streamX(z) + s * 1.75, z, 1, rng.next(), 0.9 + rng.next() * 0.2, 0]);
    }
    place((b) => {
      b.loft(BARK, [[0, 0.075, 0.075, 0, 0, 0.6], [0.72, 0.06, 0.06], [0.82, 0.01, 0.01]], 6);
      b.loft({ m: "straw", c: rgb(0xa08a60), scale: 5 }, [[0.5, 0.082, 0.082], [0.58, 0.08, 0.08]], 6, { capTop: false, capBottom: false });
    }, posts);
    // hay, fence and bushes in the foreground, all lower than a man
    const bushes = [];
    for (let i = 0; i < 46; i++) bushes.push([(rng.next() - 0.5) * 100, this.halfZ + 2.2 + rng.next() * 6, 0.35 + rng.next() * 0.4, rng.next() * 6, 0.75 + rng.next() * 0.4]);
    place((b) => { for (const [x, z, r] of [[0, 0, 0.8], [0.7, 0.2, 0.55], [-0.6, 0.3, 0.6], [0.1, -0.5, 0.5]]) b.at(x, r * 0.6, z).ball(LEAF, r, 7, 0.85, 4).end(); }, bushes.filter(([x]) => Math.abs(x) > 2.5));
    const fence = [];
    for (let i = 0; i < 26; i++) if (rng.next() > 0.2) fence.push([-26 + i * 2.05 + (i > 12 ? 1.5 : 0), this.halfZ + 0.85, 1, 0, 0.85 + rng.next() * 0.3, 0]);
    place((b) => {
      const F = { m: "wood", c: rgb(0x7d654a), scale: 1 };
      b.at(-0.95, 0.3, 0).box(F, 0.1, 0.62, 0.1).end().at(0, 0.42, 0.03, 0, 0, 0.03).box(F, 2.0, 0.08, 0.05).end().at(0, 0.2, 0.03, 0, 0, -0.02).box(F, 2.0, 0.08, 0.05).end();
    }, fence.filter(([x]) => Math.abs(x) > 2.4 && Math.abs(x) < HALF_LEN - 1.5));
  }
  /** Which farm tiles have a farmer, and how long ago each one was cut (seconds). */
  setFarm(index, grown, cut) {
    const g = this.uniforms.uGrow.value;
    g[index] += (grown - g[index]) * 0.04;
    this.uniforms.uCut.value[index] = cut;
  }
  /** How many farm tiles setFarm knows. */
  get plots() {
    return PLOTS;
  }
  dispose() {
    this.detail.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
  }
  update(time) {
    this.uniforms.uTime.value = time;
  }
}
