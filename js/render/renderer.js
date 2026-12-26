// Puts the 3D picture together: scene, light, camera, quality and what each game event looks like.
import * as THREE from "three";
import { MAP, WALL_TILE } from "../config/map.js";
import { STANDARD } from "../config/matchRules.js";
import { AUTO_SCALE, QUALITY } from "../config/quality.js";
import { CASTLE } from "../config/castle.js";
import { SIM } from "../config/sim.js";
import { FLAG } from "../net/protocol.js";
import { CARDS, CARD_LIST } from "../data/cards.js";
import { zoneError, shownTiles } from "../engine/rules.js";
import { CASTLE_FRONT, Castles } from "./castle.js";
import { Effects } from "./effects.js";
import { FARM_SHIFT, LANE, Layout, TILE, WALL_TOP, VISIBLE_TILES } from "./layout.js";
import { materialArray } from "./textures.js";
import { UnitRenderer } from "./units.js";
import { World, plot } from "./world.js";

const PITCH = (50 * Math.PI) / 180;
const FOV = 24;
const HALF = (MAP.laneTiles / 2) * TILE;
const farmCard = CARD_LIST.find((c) => c.category === "economy");
const harvest = farmCard.abilities.find((a) => a.type === "produce");

export class GameRenderer {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa99c7c);
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 4, 140);
    this.layout = new Layout(0);
    this.quality = QUALITY[settings.quality] ?? QUALITY.medium;
    this.layers = materialArray();
    this.fields = new Map(); // battlefields already built, by size
    this.setField(STANDARD);
    this.units = new UnitRenderer(this.scene, this.layers);
    this.effects = new Effects(this.scene, this.quality);
    this.units.onSwing = (u, x) => this.swing(u, x);
    this.lights();
    this.x = -HALF + 11;
    this.goalX = this.x;
    this.zoom = 1;
    this.goalZoom = 1;
    this.scale = 1;
    this.step = 0; // how far down AUTO_SCALE.steps
    this.frames = [];
    this.view = null;
    this.sounds = null;
    this.placing = null;
    this.time = 0;
    this.ray = new THREE.Raycaster();
    this.lastHarvest = new Map();
    this.fps = 60;
    this.stand = null;
    this.setQuality(settings.quality);
    this.castles.setView(0);
    addEventListener("resize", () => this.resize());
  }

  /**
   * Shows the battlefield for these rules. Building one takes a moment, so the standard field
   * (also used behind the menus) and the last other one are kept.
   */
  setField(rules) {
    const key = `${rules.lanes}x${rules.farmCols}`;
    if (this.fieldKey === key) return;
    let f = this.fields.get(key);
    if (!f) {
      for (const [k, old] of this.fields) {
        if (k === `${STANDARD.lanes}x${STANDARD.farmCols}`) continue;
        this.scene.remove(old.group);
        old.world.dispose();
        old.castles.dispose();
        this.fields.delete(k);
      }
      const land = new THREE.Group();
      const group = new THREE.Group().add(land);
      f = { group, world: new World(land, this.layers, this.quality, rules), castles: new Castles(group, this.layers, this.quality.detail === "low", rules) };
      this.fields.set(key, f);
      this.scene.add(group);
    }
    for (const o of this.fields.values()) o.group.visible = o === f;
    this.fieldKey = key;
    this.world = f.world;
    this.castles = f.castles;
    if (this.world.grass.count !== this.quality.grass) this.world.makeGrass(this.quality.grass);
  }

  lights() {
    this.sky = new THREE.HemisphereLight(0xcdd6e6, 0x6d5a3e, 1.45);
    this.sun = new THREE.DirectionalLight(0xffdfb0, 3.25); // late afternoon, always over the player's left shoulder
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 70;
    // Shadows are drawn from the simple models. Three.js asks for this matrix just before it draws them,
    // when it has already noted the full models for the picture itself.
    const { shadow } = this.sun;
    shadow.updateMatrices = (light) => {
      Object.getPrototypeOf(shadow).updateMatrices.call(shadow, light);
      this.units.forShadows(true);
    };
    this.scene.add(this.sky, this.sun, this.sun.target);
    this.scene.fog = new THREE.Fog(0xb9a884, 44, 105);
  }
  setQuality(name) {
    this.quality = QUALITY[name] ?? QUALITY.medium;
    const q = this.quality;
    this.gl.shadowMap.enabled = q.shadows > 0;
    this.sun.castShadow = q.shadows > 0;
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    if (this.world.grass.count !== q.grass) this.world.makeGrass(q.grass);
    this.setStep(0);
    this.resize();
  }
  resize() {
    const w = Math.max(320, innerWidth);
    const h = Math.max(240, innerHeight);
    const ratio = Math.min(devicePixelRatio || 1, this.quality.pixelRatio) * this.scale;
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.fit();
    this.effects.setScale((h * ratio) / (2 * Math.tan((FOV * Math.PI) / 360)));
  }
  /** Moves the camera back until all lanes and enough tiles fit. Fewer lanes: a little closer. */
  fit() {
    const t = Math.tan((FOV * Math.PI) / 360);
    const wide = (VISIBLE_TILES * TILE) / 2 / (t * this.camera.aspect);
    const high = 13.4 / (2 * t) / 0.7; // lanes must fit between the card bar and the bottom edge
    this.distance = (Math.max(high, Math.min(wide, high * 1.35)) * (0.52 + 0.06 * this.layout.lanes)) / this.zoom;
    this.halfWidth = this.distance * t * this.camera.aspect;
    this.camera.updateProjectionMatrix();
  }
  limits() {
    const edge = HALF + 9.5 + Math.max(0, this.layout.farmCols - 2) * TILE;
    const room = Math.max(0, edge - this.halfWidth * 0.93);
    return [-room, room];
  }
  home() {
    this.goalX = this.limits()[0];
  }
  scrollTo(x) {
    const [lo, hi] = this.limits();
    this.goalX = Math.min(hi, Math.max(lo, x));
  }
  scrollBy(dx) {
    this.scrollTo(this.goalX + dx);
  }
  zoomBy(k) {
    this.goalZoom = Math.min(1.75, Math.max(0.88, this.goalZoom * k));
  }

  // ---- matches ----
  setView(view) {
    this.unsubscribe?.();
    this.view = view;
    this.units.reset();
    this.effects.reset();
    const rules = view?.rules ?? STANDARD;
    this.setField(rules);
    this.castles.reset();
    this.castles.maxHp = view?.tune.castleHp ?? CASTLE.hp;
    this.lastHarvest.clear();
    this.layout = new Layout(view?.side ?? 0, rules);
    this.fit();
    this.effects.setHarvest(harvest.amount * (view?.tune.wheat ?? 1));
    this.castles.setView(this.layout.side);
    if (view) this.unsubscribe = view.on((e) => this.event(e));
  }
  now() {
    return this.view ? Math.max(0, this.view.drawTick()) / SIM.tickRate : this.time;
  }
  play(name, x, options) {
    this.sounds?.at(name, (x - this.x) / this.halfWidth, options);
  }
  event(e) {
    const now = this.now();
    const fx = this.effects;
    switch (e.t) {
      case "reset":
        this.units.reset();
        fx.reset();
        return;
      case "spawn": {
        if (e.quiet) return;
        const p = this.spot(e.unit);
        fx.dust(p.x, p.y + 0.15, p.z, 6, 0.8);
        if (!e.unit.parent) this.play(`place:${e.unit.card.sound.place}`, p.x, { pitch: e.unit.card.sound.pitch });
        return;
      }
      case "die": {
        const p = e.unit.p ?? this.spot(e.unit);
        this.units.die(e.unit, e.cause, now, p);
        if (e.cause === "shovel") fx.dust(p.x, p.y + 0.2, p.z, 9, 0.9), this.play("dig", p.x);
        else if (e.cause === "wrecked") {
          fx.chips(p.x, 0.6, p.z, 24, 0.4, 0.28, 0.17);
          fx.dust(p.x, 0.3, p.z, 12, 1.3);
          this.play("crush", p.x);
        } else if (e.cause !== "used") {
          fx.dust(p.x, p.y + 0.15, p.z, 3, 0.7);
          const heavy = e.unit.card.tags.includes("wagon") || e.unit.card.tags.includes("engine");
          this.play(heavy ? "crush" : "fall", p.x, { pitch: 0.85 + Math.random() * 0.3 });
        }
        return;
      }
      case "shot":
        e.shot.tar = e.unit?.card.tags.includes("tar");
        this.units.shot(e.unit, now);
        fx.shot(e.shot, e.unit, this.layout, now);
        if (e.unit && e.shot.lane === e.shot.fromLane) this.play(e.unit.card.sound.attack, this.layout.x(e.shot.x), { pitch: e.unit.card.sound.pitch });
        return;
      case "shotEnd":
        fx.shotEnd(e.shot.id, e.x, e.hit, this.layout, now);
        return;
      case "lit":
        return;
      case "blast": {
        const x = this.layout.x(e.x);
        fx.blast(x, this.layout.z(e.lane), e.radius * TILE * 0.75, e.kind, now);
        this.play("explosion", x, { pitch: e.kind === "firepot" ? 1 : 0.8 });
        return;
      }
      case "castle": {
        const before = this.castles.level[e.side];
        const stage = this.castles.setHp(e.side, e.hp, e.quiet);
        if (e.quiet) return;
        const x = (e.side === this.layout.side ? -1 : 1) * (HALF - 0.1);
        fx.chips(x, 0.8, (Math.random() - 0.5) * 6, 3, 0.55, 0.5, 0.42);
        if (stage > before) {
          for (let i = 0; i < 8; i++) fx.dust(x + (Math.random() - 0.5) * 2, 1.4, (Math.random() - 0.5) * 1.82 * this.castles.half, 4, 1.8);
          this.play(stage >= 4 ? "collapse" : "crumble", x);
          fx.shake = Math.max(fx.shake, 0.35);
        }
        if (stage >= 4) this.castles.collapse(e.side);
        return;
      }
      case "motion":
        this.units.motion(e.unit, e.kind, now);
        if (e.kind === "tunnel" || (e.kind === "end" && e.unit.card.abilities.some((a) => a.type === "tunnel"))) {
          const p = e.unit.p ?? this.spot(e.unit);
          fx.dust(p.x, 0.2, p.z, 10, 1.1);
          fx.chips(p.x, 0.2, p.z, 8, 0.32, 0.24, 0.16);
          this.play("dig", p.x);
        } else if (e.kind === "vault") this.play("shout", (e.unit.p ?? this.spot(e.unit)).x, { pitch: 1.2 });
        return;
      case "enraged":
      case "summon":
        this.units.shout(e.unit, now);
        this.play(e.t === "summon" ? "horn" : "roar", (e.unit.p ?? this.spot(e.unit)).x);
        return;
      case "shieldBreak": {
        const p = e.unit.p ?? this.spot(e.unit);
        fx.chips(p.x, 1, p.z, 14, 0.45, 0.32, 0.2);
        this.play("crack", p.x);
        return;
      }
      case "strike":
        this.units.shot(e.unit, now);
        this.play(e.unit.card.sound.attack, (e.unit.p ?? this.spot(e.unit)).x, { pitch: e.unit.card.sound.pitch });
        return;
      case "ladder":
        this.play("wood", (e.unit.p ?? this.spot(e.unit)).x);
        return;
      case "crush":
        this.play("crush", (e.unit.p ?? this.spot(e.unit)).x);
        return;
      case "harvest": {
        const p = e.unit.p ?? this.spot(e.unit);
        fx.float(p.x, 2.2, p.z, now);
        this.lastHarvest.set(e.unit.id, now);
        return;
      }
      case "end":
        if (e.winner !== "draw") this.castles.collapse(1 - e.winner);
        else (this.castles.collapse(0), this.castles.collapse(1));
    }
  }
  spot(u) {
    if (u.kind === "offence") return { x: this.layout.x(u.x1), y: 0, z: this.layout.z(u.lane) };
    return this.layout.tile(u.side, u.lane, u.tile ?? 0);
  }
  /** A melee blow has landed (picture and sound only). */
  swing(u, x) {
    const s = u.card.sound;
    const front = x + this.layout.facing(u.side) * 1.1;
    const fx = this.effects;
    if (u.state === "castle") {
      const big = (u.card.attack.castle ?? u.card.attack.damage) > 100;
      fx.chips(front, 0.9, u.p.z, big ? 10 : 3, 0.55, 0.5, 0.42);
      if (big) {
        fx.dust(front, 0.8, u.p.z, 6, 1.1);
        fx.shake = Math.max(fx.shake, 0.1);
      }
      this.play(big ? "ram" : "stone", x, { pitch: s.pitch });
    } else {
      fx.impact(front, 1, u.p.z);
      if (u.card.attack.damage > 500) (fx.dust(front, 0.2, u.p.z, 10, 1.3), (fx.shake = Math.max(fx.shake, 0.15)));
      this.play(s.attack, x, { pitch: s.pitch * (0.92 + Math.random() * 0.16) });
    }
  }

  // ---- pointing at the map ----
  /** The tile under a screen point: { side, lane, tile } or null. Wall tiles are checked first. */
  pick(px, py) {
    this.ray.setFromCamera({ x: (px / innerWidth) * 2 - 1, y: -(py / innerHeight) * 2 + 1 }, this.camera);
    const { origin: o, direction: d } = this.ray.ray;
    const at = (h) => {
      const t = (h - o.y) / d.y;
      return { x: o.x + d.x * t, z: o.z + d.z * t };
    };
    const laneAt = (z) => {
      const l = Math.floor(z / LANE + this.layout.lanes / 2);
      return l >= 0 && l < this.layout.lanes ? (this.layout.side === 0 ? l : this.layout.lanes - 1 - l) : null;
    };
    const top = at(WALL_TOP);
    for (const own of [true, false]) {
      const v = (own ? 1 : -1) * top.x + HALF;
      if (v < 0 && v > -TILE && laneAt(top.z) !== null) {
        return { side: own ? this.layout.side : 1 - this.layout.side, lane: laneAt(top.z), tile: WALL_TILE };
      }
    }
    const g = at(0);
    const lane = laneAt(g.z);
    if (lane === null) return null;
    const own = g.x < 0;
    const v = ((own ? 1 : -1) * g.x + HALF) / TILE;
    const side = own ? this.layout.side : 1 - this.layout.side;
    if (v >= 0) return { side, lane, tile: Math.min(MAP.sideTiles - 1, Math.floor(v)) };
    const col = Math.floor(-(v + 1 + FARM_SHIFT));
    return col >= 0 && col < this.layout.farmCols ? { side, lane, tile: -2 - col } : null;
  }
  /** Screen height (pixels) of the middle of a lane. */
  screenY(lane) {
    const v = (this.tmp ??= new THREE.Vector3()).set(this.x, 0.4, this.layout.z(lane)).project(this.camera);
    return ((1 - v.y) / 2) * innerHeight;
  }
  /** The unit nearest to a screen point, for tooltips. */
  unitAt(px, py) {
    if (!this.view) return null;
    let best = null;
    let bestD = 34;
    const v = new THREE.Vector3();
    for (const u of this.view.units.values()) {
      if (!u.p || (u.flags & FLAG.hidden)) continue;
      v.set(u.p.x, u.p.y + 0.95, u.p.z).project(this.camera);
      const d = Math.hypot(((v.x + 1) / 2) * innerWidth - px, (((1 - v.y) / 2) * innerHeight - py) * 0.7);
      if (d < bestD) (best = u), (bestD = d);
    }
    return best;
  }

  /** placing: { mode: "card"|"shovel", card, tile, ok, taken(lane, tile) } or null. */
  drawMarkers(now) {
    const t = this.effects.tiles;
    t.begin();
    const side = this.layout.side;
    const add = (lane, tile, r, g, b, a, grow = 0.94) => {
      const p = this.layout.tile(side, lane, tile);
      const edge = tile === WALL_TILE ? 0.62 : 1;
      t.add(p.x - (tile === WALL_TILE ? 0.32 : 0), p.y + 0.045, p.z, TILE * grow * edge, r, g, b, a, LANE * grow);
    };
    const pl = this.placing;
    let ghost = null;
    if (pl?.mode === "card") {
      const card = CARDS[pl.card];
      for (const [lane, tile] of shownTiles(card, pl.taken, this.layout)) add(lane, tile, 0.93, 0.85, 0.58, 0.5);
      if (pl.tile && pl.tile.side === side && !zoneError(card, pl.tile.tile, this.layout.farmCols, this.layout.offenceFrom)) {
        const { lane, tile } = pl.tile;
        add(lane, tile, pl.ok ? 0.45 : 0.95, pl.ok ? 0.95 : 0.25, pl.ok ? 0.35 : 0.15, 1, 0.98);
        const range = card.attack?.shot && card.category === "defence" ? card.attack.range : 0;
        if (range) {
          for (const dl of card.attack.lanes ?? [0]) {
            if (lane + dl < 0 || lane + dl >= this.layout.lanes) continue;
            const a = this.layout.tile(side, lane, tile);
            const end = Math.min(HALF, a.x + (range + 0.5) * TILE);
            const start = tile === WALL_TILE ? -HALF : a.x + TILE / 2;
            t.add((start + end) / 2, 0.05, this.layout.z(lane + dl), end - start, 0.55, 0.78, 1, 0.5, LANE * 0.7);
          }
        }
        ghost = { card: pl.card, pos: this.layout.tile(side, lane, tile), ok: pl.ok };
      }
    } else if (pl?.mode === "shovel" && pl.unit) {
      add(pl.unit.lane, pl.unit.tile, 1, 0.35, 0.15, 1, 0.98);
    }
    for (const w of this.pendingGhosts ?? []) add(w.lane, w.tile, 0.8, 0.9, 1, 0.9, 0.9);
    if (this.hover && this.view?.units.has(this.hover.id)) {
      const p = this.hover.p;
      t.add(p.x, p.y + 0.05, p.z, 1.5, 1, 0.95, 0.75, 0.5, 1.5);
    }
    t.end();
    if (ghost) this.units.showGhost(ghost.card, ghost.pos, side, Math.PI / 2, now, ghost.ok);
    else {
      const w = this.pendingGhosts?.[0];
      if (w) this.units.showGhost(w.card, this.layout.tile(side, w.lane, w.tile), side, Math.PI / 2, now, true);
      else this.units.showGhost(null);
    }
  }
  drawBars() {
    const b = this.effects.bars;
    b.begin();
    if (this.view) {
      for (const u of this.view.units.values()) {
        if (!u.p || u.kind === "economy" || (u.flags & FLAG.hidden)) continue;
        const shielded = u.maxShield > 0 && u.shield < u.maxShield && u.shield > 0;
        if (u.hp >= u.maxHp && !shielded) continue;
        const big = u.maxHp > 2000 ? 1.5 : 1.05;
        const top = u.card.model.body === "horse" ? 3.0 : u.card.model.body === "giant" ? 2.9 : 2.35;
        b.add(u.p.x, u.p.y + top, u.p.z, big, u.hp / u.maxHp, u.maxShield ? u.shield / u.maxShield : 0, u.side, 0);
      }
    }
    b.end();
  }

  farms(now) {
    const seen = (this.farmSeen ??= new Set());
    seen.clear();
    if (this.view) {
      for (const u of this.view.units.values()) {
        if (u.kind !== "economy") continue;
        const own = u.side === this.layout.side;
        const row = this.layout.side === 0 ? u.lane : this.layout.lanes - 1 - u.lane;
        const index = plot(own ? 0 : 1, -2 - u.tile, row);
        seen.add(index);
        // own farmers cut in step with the wheat that arrives; the enemy's on their own time
        const last = this.lastHarvest.get(u.id);
        const born = u.bornTick / SIM.tickRate;
        const since = last !== undefined ? now - last : (now - born) % harvest.every;
        this.world.setFarm(index, 1, since / (harvest.every * 0.8));
      }
    }
    for (let i = 0; i < this.world.plots; i++) if (!seen.has(i)) this.world.setFarm(i, this.view ? 0.32 : 0.95, 9);
  }
  ambience(dt) {
    // smoke from burning castles, dust under hooves and wheels, moving earth above tunnels
    this.puffClock = (this.puffClock ?? 0) + dt;
    if (this.puffClock < 0.11) return;
    this.puffClock = 0;
    const fx = this.effects;
    for (const s of this.castles.sets) {
      const level = this.castles.level[s.side];
      const sx = s === this.castles.sets[0] ? 1 : -1;
      if (level >= 2 && s.fall < 0) {
        const spots = level === 2 ? 2 : 4;
        const i = Math.floor(Math.random() * spots);
        const [back, y, z] = this.castles.smoke[i];
        fx.smokeColumn(sx * (CASTLE_FRONT - back), y, z, 0.7, true);
      }
      if (s.fall >= 0 && s.fall < 1) {
        for (let i = 0; i < 3; i++) fx.dust(sx * (CASTLE_FRONT - Math.random() * 11), 0.8, (Math.random() - 0.5) * 2.27 * this.castles.half, 3, 3);
        fx.shake = Math.max(fx.shake, 0.25);
      }
    }
    if (!this.view || this.view.frozenAt !== null) return;
    for (const u of this.view.units.values()) {
      if (!u.p) continue;
      if (u.flags & FLAG.hidden) fx.chips(u.p.x, 0.1, u.p.z, 1, 0.34, 0.25, 0.16), fx.dust(u.p.x, 0.05, u.p.z, 1, 0.8);
      else if (u.state === "walk" && u.card.speed > 0.65 && Math.random() < 0.5) fx.dust(u.p.x, 0.08, u.p.z, 1, 0.8);
      else if (u.flags & FLAG.enraged && Math.random() < 0.15) fx.sparks(u.p.x, 1.4, u.p.z, 1);
      else if (u.card.model.extra === "brazier") {
        const f = this.layout.facing(u.side);
        fx.fire.add(u.p.x + f * 0.56, 0.95, u.p.z, 0.1, 1.1, 0, 0.55, 0.6, 0.12, 1, 0.5, 0.14, 0.8);
      }
    }
  }

  frame(dt) {
    this.time += dt;
    const now = this.now();
    const ease = 1 - Math.exp(-dt * 11);
    if (Math.abs(this.goalZoom - this.zoom) > 0.0005) {
      this.zoom += (this.goalZoom - this.zoom) * ease;
      this.fit();
      this.scrollTo(this.goalX);
    }
    this.x += (this.goalX - this.x) * ease;
    const shake = this.settings.reducedMotion ? 0 : this.effects.shake;
    const sx = Math.sin(this.time * 47) * shake * 0.5;
    const sy = Math.cos(this.time * 41) * shake * 0.35;
    // keeps the lanes between the card bar and the minimap
    const zc = 0.05 / this.zoom;
    this.camera.position.set(this.x + sx, Math.sin(PITCH) * this.distance + sy, Math.cos(PITCH) * this.distance + zc);
    this.camera.lookAt(this.x + sx, sy, zc);
    this.camera.updateMatrixWorld();
    this.scene.fog.near = this.distance * 1.02;
    this.scene.fog.far = this.distance * 2.1;
    this.fitShadow();
    this.world.update(this.time);
    this.castles.update(dt);
    this.farms(now);
    if (!this.menu) this.units.update(this.view, this.layout, now);
    const many = this.quality.crowd * (this.units.lowDetail ? 0.8 : 1); // no flicker around the limit
    this.units.setDetail(this.zoom < 0.95 || (this.view?.units.size ?? 0) > many || AUTO_SCALE.steps[this.step].simple);
    this.drawMarkers(this.time);
    this.drawBars();
    this.ambience(dt);
    this.effects.update(this.view?.frozenAt != null ? 0 : dt, now);
    this.gl.info.reset();
    if (this.stand) this.drawStand(dt);
    this.gl.setScissorTest(false);
    this.gl.render(this.scene, this.camera);
    this.units.forShadows(false);
    this.adapt(dt);
  }
  /** The shadow map covers just what the camera can see. */
  fitShadow() {
    if (!this.sun.castShadow) return;
    const c = this.sun.shadow.camera;
    const w = this.halfWidth * 1.2 + 2;
    if (c.right !== w) {
      c.left = -w;
      c.right = w;
      c.top = 17;
      c.bottom = -15;
      c.updateProjectionMatrix();
    }
    const step = (w * 2) / this.sun.shadow.mapSize.x; // move in whole texels, so edges do not crawl
    const x = Math.round(this.x / step) * step;
    this.sun.position.set(x - 13, 22, 13);
    this.sun.target.position.set(x, 0, -1);
  }
  /** Goes down the ladder of AUTO_SCALE.steps before the game may fall under 60 fps, and up again. */
  adapt(dt) {
    const ms = dt * 1000;
    if (ms > 250) return void (this.frames.length = 0);
    this.frames.push(ms);
    if (this.frames.length < AUTO_SCALE.sampleFrames) return;
    const sorted = this.frames.slice().sort((a, b) => a - b);
    const mid = sorted[sorted.length >> 1];
    const mean = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.fps = 1000 / mean;
    this.frames.length = 0;
    if (!this.settings.autoScale) return;
    if (mean > AUTO_SCALE.targetMs * 1.06 && this.step < AUTO_SCALE.steps.length - 1) {
      // far too slow: two steps at once
      this.setStep(this.step + (mean > AUTO_SCALE.targetMs * 1.5 ? 2 : 1));
      this.smoothFor = 0;
    } else if (mid <= AUTO_SCALE.targetMs * 1.02 && this.step > 0) {
      // steady again: try one step up, but wait longer each time that fails
      this.smoothFor = (this.smoothFor ?? 0) + 1;
      if (this.smoothFor >= (this.patience ?? 8)) {
        this.patience = Math.min(120, (this.patience ?? 8) * 2);
        this.smoothFor = 0;
        this.setStep(this.step - 1);
      }
    }
  }
  setStep(n) {
    this.step = Math.min(AUTO_SCALE.steps.length - 1, n);
    const step = AUTO_SCALE.steps[this.step];
    const { shadow } = this.sun;
    if (this.quality.shadows) {
      // Without shadows the empty map stays in use, so no shader has to be built during a match.
      shadow.intensity = step.shadows ? 1 : 0;
      shadow.autoUpdate = step.shadows > 0;
      const size = Math.round(this.quality.shadows * (step.shadows || 0.67));
      if (shadow.mapSize.x !== size) {
        shadow.mapSize.set(size, size);
        shadow.map?.dispose();
        shadow.map = null;
        shadow.needsUpdate = true;
      }
    }
    if (this.scale !== step.scale) {
      this.scale = step.scale;
      this.resize();
    }
  }

  // ---- portraits and the preview stand ----
  studio() {
    if (this.studioScene) return this.studioScene;
    const scene = new THREE.Scene();
    const units = Object.create(UnitRenderer.prototype);
    Object.assign(units, this.units, { scene, kinds: new Map(), corpses: [], lowDetail: false });
    for (const [id, k] of this.units.kinds) {
      const copy = { ...k, mesh: null, data: null };
      units.kinds.set(id, copy);
      units.makeMesh(copy, 2);
    }
    const key = new THREE.DirectionalLight(0xffe6c8, 3.3);
    key.position.set(-3, 5, 6);
    const rim = new THREE.DirectionalLight(0x9fb6e0, 1.8);
    rim.position.set(4, 4, -5);
    scene.add(key, rim, new THREE.HemisphereLight(0xdde3ee, 0x6a5640, 1.5));
    const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
    return (this.studioScene = { scene, units, camera });
  }
  /** Draws a picture of every card once, for the card bar and the library. */
  portraits(size = 132) {
    const { scene, units, camera } = this.studio();
    const target = new THREE.WebGLRenderTarget(size, size, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    const pixels = new Uint8Array(size * size * 4);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");
    const out = {};
    const shadows = this.gl.shadowMap.enabled;
    this.gl.shadowMap.enabled = false;
    const old = this.gl.getClearAlpha();
    this.gl.setClearColor(0x000000, 0);
    for (const card of CARD_LIST) {
      const frame = framing(card.model);
      units.clear();
      units.pose(card.id, { turn: frame.turn, clip: frame.clip, t: frame.t, side: this.layout.side });
      units.finish();
      camera.aspect = 1;
      camera.updateProjectionMatrix();
      camera.position.set(0, frame.y + frame.d * 0.3, frame.d);
      camera.lookAt(frame.x ?? 0, frame.y, 0);
      this.gl.setRenderTarget(target);
      this.gl.clear();
      this.gl.render(scene, camera);
      this.gl.readRenderTargetPixels(target, 0, 0, size, size, pixels);
      const img = g.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        const from = (size - 1 - y) * size * 4;
        for (let x = 0; x < size * 4; x += 4) {
          const a = pixels[from + x + 3];
          const o = y * size * 4 + x;
          for (let k = 0; k < 3; k++) img.data[o + k] = a ? Math.min(255, (pixels[from + x + k] * 255) / a) : 0;
          img.data[o + 3] = a;
        }
      }
      g.putImageData(img, 0, 0);
      out[card.id] = canvas.toDataURL();
    }
    this.gl.setRenderTarget(null);
    this.gl.setClearColor(0x000000, old);
    this.gl.shadowMap.enabled = shadows;
    units.clear();
    units.finish();
    target.dispose();
    return out;
  }
  /** Shows one unit, turning slowly, inside a page element (deck builder and library). */
  showStand(cardId, element) {
    this.stand = cardId && element ? { card: cardId, element, turn: this.stand?.turn ?? 0.6, t: 0 } : null;
  }
  drawStand(dt) {
    const s = this.stand;
    const r = s.element.getBoundingClientRect();
    if (r.width < 8 || r.bottom < 0) return;
    s.turn += this.settings.reducedMotion ? 0 : dt * 0.5;
    s.t += dt;
    const { scene, units, camera } = this.studio();
    const card = CARDS[s.card];
    const cycle = s.t % 7;
    const clip = cycle < 2.6 ? "idle" : card.category === "offence" && cycle < 4.8 ? "move" : "attack";
    const span = clip === "attack" ? Math.min(2.2, card.attack?.every ?? 2.5) : clip === "move" ? 1.25 / Math.max(0.5, (card.speed ?? 1) * 1.6) : 2.8;
    units.clear();
    units.pose(card.id, { turn: s.turn, clip, t: s.t / span, side: s.side ?? 0 });
    units.finish();
    const f = framing(card.model);
    camera.aspect = r.width / r.height;
    camera.position.set(0, 1.0 + f.d * 0.42, f.d * 1.3);
    camera.lookAt(0, f.d > 9 ? 0.8 : 1.0, 0);
    camera.updateProjectionMatrix();
    // drawn beside the game canvas and read back, because the menu panel lies on top of that canvas
    const w = Math.floor(r.width);
    const h = Math.floor(r.height);
    let p = this.standPicture;
    if (p?.w !== w || p?.h !== h) {
      p?.target.dispose();
      const target = new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace });
      this.standPicture = p = { w, h, target, pixels: new Uint8Array(w * h * 4), image: new ImageData(w, h) };
    }
    const { gl } = this;
    gl.setClearColor(0x2a2118, 1);
    gl.setRenderTarget(p.target);
    gl.clear();
    gl.render(scene, camera);
    gl.readRenderTargetPixels(p.target, 0, 0, w, h, p.pixels);
    gl.setRenderTarget(null);
    for (let y = 0; y < h; y++) p.image.data.set(p.pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    let out = s.element.firstElementChild;
    if (!out) s.element.append((out = document.createElement("canvas")));
    if (out.width !== w || out.height !== h) (out.width = w), (out.height = h);
    out.getContext("2d").putImageData(p.image, 0, 0);
  }
}
/** How a portrait is framed for each kind of body. */
function framing(model) {
  const wide = { ballista: 8.8, catapult: 9.4, wagon: 11, ram: 11.6, caltrops: 8.4, horse: 9.6 }[model.body];
  if (wide) return { d: wide, y: 0.95, turn: 0.85, clip: "idle", t: 0 };
  if (model.body === "giant") return { d: 7.4, y: 1.45, turn: 0.55, clip: "idle", t: 0 };
  const bow = /bow$|repeater/.test(model.weapon);
  if (model.weapon === "banner") return { d: 8.4, y: 1.55, turn: 0.5, clip: "idle", t: 0, x: -0.15 };
  if (model.weapon === "scythe" || model.weapon === "shovel") return { d: 6.6, y: 1.05, turn: 0.4, clip: "attack", t: 0.4 };
  return { d: 5.2, y: 1.3, turn: bow ? 0.9 : 0.5, clip: bow ? "attack" : "idle", t: bow ? 0.9 : 0 };
}
