// Draws every unit. One instanced mesh per card; the graphics card poses them from baked clips.
import * as THREE from "three";
import { FLAG } from "../net/protocol.js";
import { SIM } from "../config/sim.js";
import { CARD_LIST } from "../data/cards.js";
import { STRIDE as GAIT, STYLE, bakeAnimations } from "./anim.js";
import { buildModel } from "./models.js";
import { TILE } from "./layout.js";

const MAX = 256; // instances per card; grows when needed
const STRIDE = 16;
export const TEAM_COLORS = [0x365c98, 0xa02c28];

const VERTEX_HEAD = /* glsl */ `
uniform highp sampler2D uBones;
attribute vec4 aData;
attribute vec3 aStage;
attribute vec4 iPlace; // x, y, z, turn
attribute vec4 iAnim;  // first texel of pose A, pose B, blend, team
attribute vec4 iStage; // health, shield and flag stages, flash
attribute vec4 iLook;  // scale, slowed, enraged, buffed
varying vec4 vData;
varying vec4 vLook;
varying vec2 vMapUv2;
varying float vFlash;
varying float vTeamSide;
mat4 boneAt(float start) {
  int i = int(start + 0.5) + int(aData.x + 0.5) * 3;
  int w = 1024;
  vec4 a = texelFetch(uBones, ivec2(i % w, i / w), 0);
  vec4 b = texelFetch(uBones, ivec2((i + 1) % w, (i + 1) / w), 0);
  vec4 c = texelFetch(uBones, ivec2((i + 2) % w, (i + 2) / w), 0);
  return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.);
}
`;
const VERTEX_NORMAL = /* glsl */ `
mat4 pose = boneAt(iAnim.x) * (1.0 - iAnim.z) + boneAt(iAnim.y) * iAnim.z;
float sy = sin(iPlace.w), cy = cos(iPlace.w);
mat3 turn = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
vec3 objectNormal = turn * (mat3(pose) * normal);
`;
const VERTEX_BEGIN = /* glsl */ `
float stageNow = aStage.z < 0.5 ? iStage.x : aStage.z < 1.5 ? iStage.y : iStage.z;
bool shown = stageNow >= aStage.x - 0.01 && stageNow < aStage.y - 0.01;
vec3 transformed = turn * ((pose * vec4(shown ? position : vec3(0.0), 1.0)).xyz * iLook.x) + iPlace.xyz;
if (!shown) transformed = iPlace.xyz - vec3(0.0, 50.0, 0.0);
vData = aData;
vLook = iLook;
vFlash = iStage.w;
vTeamSide = iAnim.w;
vMapUv2 = uv;
`;
const FRAGMENT_HEAD = /* glsl */ `
uniform highp sampler2DArray uLayers;
uniform vec3 uTeams[2];
uniform float uPattern;
varying vec4 vData;
varying vec4 vLook;
varying vec2 vMapUv2;
varying float vFlash;
varying float vTeamSide;
`;
const FRAGMENT_COLOR = /* glsl */ `
float grain = texture(uLayers, vec3(vMapUv2, floor(vData.y + 0.5))).r * 1.4;
diffuseColor.rgb *= vColor;
if (vData.z > 0.5) {
  diffuseColor.rgb *= uTeams[int(vTeamSide + 0.5)];
  // Optional pattern: Red wears pale stripes, so the teams differ without relying on colour.
  if (uPattern > 0.5 && vTeamSide > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.7, 0.6), step(0.5, fract((vMapUv2.x + vMapUv2.y) * 2.5)));
}
diffuseColor.rgb *= grain;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), vLook.y * 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.9, 0.75, 0.6), vLook.z);
`;

function patch(material, uniforms, depthOnly = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <beginnormal_vertex>", VERTEX_NORMAL)
      .replace("#include <begin_vertex>", (depthOnly ? VERTEX_NORMAL : "") + VERTEX_BEGIN);
    if (depthOnly) return;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", FRAGMENT_COLOR)
      .replace("#include <specularmap_fragment>", "float specularStrength = max(vData.w, 0.0) * grain;")
      .replace("#include <emissivemap_fragment>", `
        if (vData.w < -0.5) totalEmissiveRadiance += vColor * 1.6;
        totalEmissiveRadiance += vec3(0.5, 0.42, 0.34) * vFlash + vec3(0.10, 0.07, 0.01) * vLook.w;`);
  };
  material.customProgramCacheKey = () => `units-${depthOnly}`;
  return material;
}

export class UnitRenderer {
  constructor(scene, layers) {
    this.scene = scene;
    this.uniforms = {
      uBones: { value: null },
      uLayers: { value: layers },
      uTeams: { value: TEAM_COLORS.map((c) => new THREE.Color(c)) },
      uPattern: { value: 0 },
    };
    this.material = patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x8a8478, shininess: 38 }), this.uniforms);
    this.ghostMaterial = patch(new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: true }), this.uniforms);
    this.depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.uniforms, true);
    this.kinds = new Map();
    this.corpses = [];
    this.lowDetail = false;
    this.onSwing = null;
    this.triangles = 0;
    const entries = [];
    for (const card of CARD_LIST) {
      const high = buildModel(card, false);
      const low = buildModel(card, true);
      const kind = { card, model: card.model, rig: high.rig, scale: high.scale, triangles: high.triangles, geometries: [high.geometry, low.geometry], count: 0 };
      this.kinds.set(card.id, kind);
      entries.push(kind);
    }
    this.uniforms.uBones.value = bakeAnimations(entries);
    for (const kind of entries) this.makeMesh(kind, MAX / 4);
    this.ghost = this.makeGhost();
    this.view = null;
  }

  instanced(source, capacity, buffer) {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(source.index);
    for (const name of ["position", "normal", "uv", "color", "aData", "aStage"]) g.setAttribute(name, source.attributes[name]);
    ["iPlace", "iAnim", "iStage", "iLook"].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
    g.instanceCount = 0;
    return g;
  }
  makeMesh(kind, capacity) {
    if (kind.mesh) {
      this.scene.remove(kind.mesh);
      kind.sets.forEach((g) => g.dispose());
    }
    kind.capacity = capacity;
    const old = kind.data;
    kind.data = new Float32Array(capacity * STRIDE);
    if (old) kind.data.set(old);
    kind.buffer = new THREE.InstancedInterleavedBuffer(kind.data, STRIDE).setUsage(THREE.DynamicDrawUsage);
    kind.sets = kind.geometries.map((g) => this.instanced(g, capacity, kind.buffer));
    kind.mesh = new THREE.Mesh(kind.sets[this.lowDetail ? 1 : 0], this.material);
    kind.mesh.customDepthMaterial = this.depth;
    kind.mesh.castShadow = kind.mesh.receiveShadow = true;
    kind.mesh.frustumCulled = false;
    kind.mesh.visible = false;
    this.scene.add(kind.mesh);
  }
  makeGhost() {
    const data = new Float32Array(STRIDE);
    const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE).setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMaterial);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    return { mesh, data, buffer, cache: new Map() };
  }
  setDetail(low) {
    if (low === this.lowDetail) return;
    this.lowDetail = low;
    for (const k of this.kinds.values()) k.mesh.geometry = k.sets[low ? 1 : 0];
  }

  /** Swaps in the simple models while the shadow map is drawn. */
  forShadows(on) {
    if (this.lowDetail) return;
    for (const k of this.kinds.values()) k.mesh.geometry = k.sets[on ? 1 : 0];
  }

  // ---- animation choice ----
  /** Writes texel numbers for a clip at time t (0..1) to out: [poseA, poseB, blend]. */
  sample(kind, clip, t, loop, out) {
    const c = kind.clips[clip];
    let f = loop ? (t - Math.floor(t)) * c.count : Math.min(1, Math.max(0, t)) * (c.count - 1);
    const a = Math.floor(f);
    const b = loop ? (a + 1) % c.count : Math.min(c.count - 1, a + 1);
    out[0] = kind.base + (c.start + a) * kind.stride;
    out[1] = kind.base + (c.start + b) * kind.stride;
    out[2] = f - a;
  }

  state(u) {
    return (u.r ??= { clip: "", since: 0, from: 0, shot: -99, hit: -99, attackFrom: 0, swings: 0, motion: null, motionAt: 0, hp: u.hp, flash: -99, seed: (u.id * 0.6180339) % 1, y: 0, shout: -99 });
  }
  shot(u, now) {
    if (u) this.state(u).shot = now;
  }
  motion(u, kind, now) {
    const r = this.state(u);
    r.motion = kind === "end" ? null : kind;
    r.motionAt = now;
  }
  shout(u, now) {
    this.state(u).shout = now;
  }
  die(u, cause, now, pos) {
    if (cause === "used" || cause === "shovel") return;
    if (this.corpses.length > 90) this.corpses.shift();
    this.corpses.push({ u, at: now, pos: { ...pos }, crushed: cause === "crushed" });
  }

  choose(u, kind, now, x, out) {
    const r = this.state(u);
    const attack = u.card.attack;
    let clip = "idle";
    let t = now / 2.8 + r.seed;
    let loop = true;
    const striking = u.state === "attack" || u.state === "castle";
    if (r.motion === "vault") {
      clip = "special";
      t = (now - r.motionAt) / 0.7;
      loop = false;
    } else if (r.motion === "tunnel") {
      clip = "special";
      t = now * 1.4;
    } else if (now - r.shout < 1.1) {
      clip = "special";
      t = (now - r.shout) / 1.1;
      loop = false;
    } else if (u.kind === "offence") {
      if (striking) {
        const every = (u.state === "castle" ? attack.castleEvery ?? attack.every : attack.every) / (u.flags & FLAG.enraged ? 2 : 1) / (u.flags & FLAG.slowed ? 0.6 : 1) / (this.tune?.offence ?? 1);
        if (!r.striking) {
          r.striking = true;
          r.phase = 0.6;
          r.last = now;
        }
        r.phase += (now - r.last) / every;
        r.last = now;
        if (r.phase >= 1) {
          r.phase %= 1;
          this.onSwing?.(u, x);
        }
        clip = "attack";
        t = r.phase;
      } else {
        r.striking = false;
        clip = "move";
        const stride = kind.scale * (GAIT[kind.model.body] ?? GAIT[kind.model.gait] ?? GAIT.walk);
        t = Math.abs(x) / stride + r.seed;
      }
    } else if (u.kind === "economy") {
      clip = "attack";
      t = now / 3 + r.seed;
    } else {
      const span = attack ? Math.min(attack.every, attack.shot === "melee" ? 1.3 : 9) : 0;
      if (attack && now - r.shot < span) {
        clip = "attack";
        t = (now - r.shot) / span;
        loop = false;
        if (attack.count > 1 && kind.model.weapon !== "repeater") t = Math.max(0, t - 0.08);
      } else if (!attack && now - r.hit < 0.45) {
        clip = STYLE[kind.model.weapon] === "none" ? "attack" : "hit";
        t = (now - r.hit) / 0.45;
        loop = false;
      }
    }
    if (clip !== r.clip) {
      r.from = r.pose ?? -1;
      r.clip = clip;
      r.since = now;
    }
    this.sample(kind, clip, t, loop, out);
    const k = (now - r.since) / 0.14;
    const nearest = out[2] > 0.5 ? out[1] : out[0];
    if (k < 1 && k >= 0 && r.from >= 0) {
      out[1] = nearest;
      out[0] = r.from;
      out[2] = k;
    } else r.pose = nearest;
  }

  stages(u, now, d, o) {
    const m = u.card.model;
    const hp = u.hp / u.maxHp;
    d[o + 8] = m.stages === 3 ? (hp > 0.66 ? 0 : hp > 0.33 ? 1 : 2) : m.stages === 2 ? (hp > 0.5 ? 0 : 1) : 0;
    d[o + 9] = u.maxShield ? (u.shield > u.maxShield * 0.5 ? 0 : u.shield > 0 ? 1 : 2) : 0;
    d[o + 10] = u.flags & (FLAG.armed | FLAG.ladder) || (m.body === "caltrops" && now - u.bornTick / SIM.tickRate > 1.7) ? 1 : 0;
  }

  /** Draws all units of a view. `now` is match time in seconds, so a paused match stands still. */
  update(view, layout, now) {
    const out = [0, 0, 0];
    for (const k of this.kinds.values()) k.count = 0;
    if (view) {
      this.tune = view.tune; // the numbers of the game modes
      const tick = view.drawTick();
      for (const u of view.units.values()) {
        const kind = this.kinds.get(u.card.id);
        const r = this.state(u);
        const p = (u.p ??= { x: 0, y: 0, z: 0 });
        const own = u.side === view.side;
        if (u.kind === "offence") {
          p.x = layout.x(view.xAt(u, tick)) + (r.seed - 0.5) * 0.35;
          p.z = layout.z(u.lane) + (((u.id * 0.381966) % 1) - 0.5) * 0.95;
          p.y = 0;
        } else if (!u.placed) {
          u.placed = true;
          Object.assign(p, layout.tile(u.side, u.lane, u.tile ?? 0));
          if (u.kind === "economy") p.x -= own ? 0.35 : -0.35;
        }
        if (u.hp < r.hp) {
          r.hit = now;
          if (now - r.flash > 0.25) r.flash = now;
        }
        r.hp = u.hp;
        let y = p.y;
        if (r.motion === "tunnel") {
          y -= Math.min(1.7, (now - r.motionAt) * 3);
          r.y = y;
        } else if (r.y < -0.01) y = r.y = Math.min(0, r.y + 0.12);
        const age = now - u.bornTick / SIM.tickRate;
        const grow = age < 0.22 ? 0.55 + 0.45 * Math.max(0, age / 0.22) : 1;
        if (kind.count >= kind.capacity) this.makeMesh(kind, kind.capacity * 2);
        const d = kind.data;
        const o = kind.count++ * STRIDE;
        d[o] = p.x;
        d[o + 1] = y;
        d[o + 2] = p.z;
        d[o + 3] = (own ? Math.PI / 2 : -Math.PI / 2) + (r.seed - 0.5) * 0.16;
        this.choose(u, kind, now, p.x, out);
        d[o + 4] = out[0];
        d[o + 5] = out[1];
        d[o + 6] = out[2];
        d[o + 7] = u.side;
        this.stages(u, now, d, o);
        const f = 1 - (now - r.flash) / 0.16;
        d[o + 11] = f > 0 && f <= 1 ? f * 0.55 : 0;
        d[o + 12] = kind.scale * grow;
        d[o + 13] = u.flags & FLAG.slowed ? 1 : 0;
        d[o + 14] = u.flags & FLAG.enraged ? 1 : 0;
        d[o + 15] = u.flags & FLAG.buffed ? 1 : 0;
      }
    }
    let live = 0;
    for (const c of this.corpses) {
      const age = now - c.at;
      if (age > 4.5 || age < -1) continue;
      this.corpses[live++] = c;
      const { u } = c;
      const kind = this.kinds.get(u.card.id);
      if (kind.count >= kind.capacity) this.makeMesh(kind, kind.capacity * 2);
      const d = kind.data;
      const o = kind.count++ * STRIDE;
      this.sample(kind, "death", c.crushed ? 1 : age / 0.85, false, out);
      d[o] = c.pos.x;
      d[o + 1] = c.pos.y - Math.max(0, age - 3) * 0.45;
      d[o + 2] = c.pos.z;
      d[o + 3] = (u.side === (view?.side ?? 0) ? Math.PI / 2 : -Math.PI / 2) + (u.r.seed - 0.5) * 0.5;
      d[o + 4] = out[0];
      d[o + 5] = out[1];
      d[o + 6] = out[2];
      d[o + 7] = u.side;
      this.stages(u, now, d, o);
      d[o + 11] = 0;
      d[o + 12] = kind.scale;
      d[o + 13] = d[o + 14] = d[o + 15] = 0;
    }
    this.corpses.length = live;
    this.finish();
  }
  finish() {
    for (const k of this.kinds.values()) {
      k.mesh.visible = k.count > 0;
      if (!k.count) continue;
      k.sets[0].instanceCount = k.sets[1].instanceCount = k.count;
      k.buffer.clearUpdateRanges();
      k.buffer.addUpdateRange(0, k.count * STRIDE);
      k.buffer.needsUpdate = true;
    }
  }

  /** One unit in a fixed pose, for portraits, the preview stand and the menu. */
  pose(cardId, { x = 0, y = 0, z = 0, turn = 0, side = 0, clip = "idle", t = 0, stage = 0, shield = 0, flag = 0 }) {
    const kind = this.kinds.get(cardId);
    if (kind.count >= kind.capacity) this.makeMesh(kind, kind.capacity * 2);
    const out = [0, 0, 0];
    this.sample(kind, clip, t, clip === "idle" || clip === "move" || clip === "attack", out);
    kind.data.set([x, y, z, turn, out[0], out[1], out[2], side, stage, shield, flag, 0, kind.scale, 0, 0, 0], kind.count++ * STRIDE);
  }
  clear() {
    for (const k of this.kinds.values()) k.count = 0;
  }
  reset() {
    this.corpses.length = 0;
  }

  showGhost(cardId, pos, side, turn, now, ok) {
    const g = this.ghost;
    g.mesh.visible = !!cardId;
    if (!cardId) return;
    const kind = this.kinds.get(cardId);
    let geo = g.cache.get(cardId);
    if (!geo) g.cache.set(cardId, (geo = this.instanced(kind.geometries[0], 1, g.buffer)));
    geo.instanceCount = 1;
    g.mesh.geometry = geo;
    const out = [0, 0, 0];
    this.sample(kind, "idle", now / 2.8, true, out);
    g.data.set([pos.x, pos.y, pos.z, turn, out[0], out[1], out[2], side, 0, 0, 0, ok ? 0.25 : 0, kind.scale, ok ? 0 : 1, 0, 0]);
    g.buffer.needsUpdate = true;
  }
}
export { TILE };
