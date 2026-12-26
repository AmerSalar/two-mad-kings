// The in-match interface: card bar, placing, shovel, minimap, alerts, tooltips and hotkeys.
import { MAP, WALL_TILE } from "../config/map.js";
import { NETWORK } from "../config/network.js";
import { CARDS } from "../data/cards.js";
import { isBanned, rechargeOf, withExtras } from "../config/matchRules.js";
import { REASONS, zoneError } from "../engine/rules.js";
import { EMOTES, FLAG } from "../net/protocol.js";
import { TILE } from "../render/layout.js";
import { clock, h } from "./dom.js";
import { ICON } from "./icons.js";
import { keyName } from "./store.js";

const TEAM = ["blue", "red"];
const GROUP_NAME = { economy: "Economy", defence: "Defence", offence: "Offence" };

export class Hud {
  /** app: { renderer, store, sound, portraits }. */
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.el = h("div", { class: "hud", hidden: true });
    root.append(this.el);
    this.active = false;
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, inside: false };
    this.held = new Set();
    this.bindInput();
  }

  // ---- start and stop ----
  start({ view, session, names, online, lesson }) {
    this.stop();
    Object.assign(this, { view, session, names, online, active: true, seq: 0, pending: [], mode: null, muted: this.app.store.settings.muteEmotes, paused: false });
    this.income = 0;
    this.incomeLog = [];
    this.alertLanes = new Map();
    this.lastAlert = null;
    this.lesson = lesson ? { step: 0, base: 0 } : null;
    this.build();
    this.el.hidden = false;
    this.off = view.on((e) => this.event(e));
    this.app.renderer.home();
  }
  stop() {
    this.active = false;
    this.off?.();
    this.off = null;
    this.el.hidden = true;
    this.el.replaceChildren();
    this.held.clear();
    this.setMode(null);
    this.app.renderer.placing = null;
    this.app.renderer.pendingGhosts = null;
    this.app.renderer.hover = null;
  }

  build() {
    const s = this.app.store.settings;
    const { side, tune } = this.view;
    const deck = withExtras(this.view.deck, tune);
    // an extra card takes the key of the first banned one
    const spare = ["defence", "offence"].flatMap((cat) => this.view.deck.filter((c) => CARDS[c].category === cat)).findIndex((c) => isBanned(CARDS[c], tune));
    this.slots = [];
    const groups = { economy: h("div", { class: "group economy" }), defence: h("div", { class: "group defence" }), offence: h("div", { class: "group offence" }) };
    let n = 0;
    for (const cat of ["economy", "defence", "offence"]) {
      for (const id of deck.filter((c) => CARDS[c].category === cat)) {
        const card = CARDS[id];
        const key = cat === "economy" ? s.keys.farmer : this.view.deck.includes(id) ? s.keys.slots[n++] : s.keys.slots[spare];
        if (isBanned(card, tune)) continue; // not in this game mode; the other cards keep their keys
        const sweep = h("i", { class: "sweep" });
        const timer = h("b", { class: "timer" });
        const cost = h("span", { class: "cost" }, card.cost);
        const el = h("button", { class: `card ${cat}`, type: "button", "aria-label": `${card.name}, ${card.cost} wheat, key ${keyName(key)}` },
          h("img", { src: this.app.portraits[id], alt: "", draggable: "false" }), sweep, timer, h("kbd", {}, keyName(key)), cost);
        const slot = { id, card, key, el, sweep, timer };
        el.addEventListener("pointerdown", (e) => this.cardDown(e, slot));
        el.addEventListener("pointerenter", () => this.cardTip(slot));
        el.addEventListener("pointerleave", () => this.tip.hidden = true);
        groups[cat].append(el);
        this.slots.push(slot);
      }
    }
    this.guards = this.slots.some((x) => x.card.category === "defence" && !x.card.tags.includes("instant")); // defenders that stay
    this.shovelBtn = h("button", { class: "card shovel", type: "button", hidden: !this.guards, "aria-label": "Shovel", onpointerdown: (e) => (e.preventDefault(), this.setMode(this.mode?.mode === "shovel" ? null : { mode: "shovel" })) },
      ICON.shovel(), h("kbd", {}, keyName(s.keys.shovel)));
    this.wheat = h("strong", {}, "0");
    this.rate = h("small", {}, "+0.0 /s");
    this.bar = h("div", { class: "cardbar" }, h("div", { class: "wheat" }, ICON.wheat(), h("div", {}, this.wheat, this.rate)), groups.economy, groups.defence.childElementCount > 0 && groups.defence, groups.offence, this.shovelBtn);

    this.hp = [0, 1].map((i) => {
      const fill = h("i");
      const text = h("span");
      const own = i === side;
      const el = h("div", { class: `castle-hp ${TEAM[i]} ${own ? "own" : "foe"}` }, ICON.castle(), h("div", {}, h("b", {}, this.names[i]), h("div", { class: "track" }, fill, text)));
      return { el, fill, text, shown: -1 };
    });
    this.time = h("strong", {}, "0:00");
    this.ping = h("small", { hidden: !this.online }, "");
    this.map = h("canvas", { class: "minimap", width: 420, height: 104, "aria-label": "Minimap" });
    this.map.addEventListener("pointerdown", (e) => {
      this.map.setPointerCapture(e.pointerId);
      this.mapJump(e);
    });
    this.map.addEventListener("pointermove", (e) => e.buttons && this.mapJump(e));
    this.emoteList = h("div", { class: "emotes", hidden: true }, EMOTES.map((t, i) => h("button", { type: "button", onclick: () => (this.session.emote(i), this.say(side, i), (this.emoteList.hidden = true)) }, t)),
      h("button", { type: "button", class: "mute", onclick: (e) => { this.muted = !this.muted; e.target.textContent = this.muted ? "Unmute opponent" : "Mute opponent"; } }, this.muted ? "Unmute opponent" : "Mute opponent"));
    this.tip = h("div", { class: "tip", hidden: true });
    this.toasts = h("div", { class: "toasts", role: "status" });
    this.alerts = Array.from({ length: this.view.rules.lanes }, (_, lane) => {
      const el = h("button", { class: "alert", type: "button", hidden: true, "aria-label": `Enemy in lane ${lane + 1}`, onclick: () => this.jump(this.alertLanes.get(lane)?.x) }, "!");
      return el;
    });
    this.bubbles = h("div", { class: "bubbles" });
    this.lessonBox = h("div", { class: "lesson", hidden: !this.lesson });
    this.el.replaceChildren(
      this.bar, ...this.hp.map((x) => x.el), ...this.alerts, this.toasts, this.bubbles, this.lessonBox,
      h("div", { class: "corner" }, h("div", { class: "clock" }, this.time, this.ping),
        this.online && h("button", { class: "round", type: "button", "aria-label": "Emotes", onclick: () => (this.emoteList.hidden = !this.emoteList.hidden) }, ICON.chat()),
        h("button", { class: "round", type: "button", "aria-label": "Match menu", onclick: () => this.app.matchMenu() }, ICON.gear()), this.emoteList),
      this.map, this.tip);
  }

  // ---- events from the match ----
  event(e) {
    if (e.t === "accepted" || e.t === "refused") {
      const i = this.pending.findIndex((p) => p.seq === e.seq);
      if (i >= 0) this.pending.splice(i, 1);
      if (e.t === "refused") this.toast(REASONS[e.reason] ?? "Refused");
    } else if (e.t === "harvest") {
      this.incomeLog.push([this.view.time, e.amount]);
    } else if (e.t === "castle" && !e.quiet && e.side === this.view.side) {
      const t = performance.now();
      if (t - (this.warned ?? -1e9) > 12000) {
        this.warned = t;
        this.toast("Your castle is under attack!", "danger");
        this.app.sound.ui("alert");
      }
    }
  }
  say(side, id) {
    if (side !== this.view.side && this.muted) return;
    const b = h("div", { class: `bubble ${TEAM[side]} ${side === this.view.side ? "own" : "foe"}` }, EMOTES[id]);
    this.bubbles.append(b);
    setTimeout(() => b.remove(), 3500);
  }
  toast(text, cls = "") {
    if (this.toasts.lastChild?.textContent === text) this.toasts.lastChild.remove();
    const t = h("div", { class: `toast ${cls}` }, text);
    this.toasts.append(t);
    while (this.toasts.childElementCount > 3) this.toasts.firstChild.remove();
    setTimeout(() => t.remove(), 1900);
  }

  // ---- choosing and placing ----
  setMode(mode) {
    this.mode = mode;
    document.body.classList.toggle("placing", !!mode);
    for (const s of this.slots ?? []) s.el.classList.toggle("selected", mode?.id === s.id);
    this.shovelBtn?.classList.toggle("selected", mode?.mode === "shovel");
  }
  cardDown(e, slot) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.target.releasePointerCapture?.(e.pointerId);
    this.select(slot);
    this.drag = this.mode ? { x: e.clientX, y: e.clientY, moved: false } : null;
  }
  select(slot) {
    if (this.mode?.id === slot.id) return this.setMode(null);
    const why = this.cardError(slot.card);
    // a card may be picked up early, while it recharges or the wheat comes in
    if (why === "over") return;
    this.setMode({ mode: "card", id: slot.id });
    this.app.sound.ui("pick");
  }
  spent() {
    return this.pending.reduce((n, p) => n + (p.card ? CARDS[p.card].cost : 0), 0);
  }
  cardError(card) {
    if (this.view.winner !== null) return "over";
    if (this.paused) return "paused";
    if (this.view.rechargeLeft(card.id) > 0.02 || (rechargeOf(card, this.view.tune) > 0 && this.pending.some((p) => p.card === card.id))) return "recharge";
    if (this.view.wheat - this.spent() < card.cost) return "wheat";
    return null;
  }
  tileError(card, spot) {
    if (!spot || spot.side !== this.view.side) return "tile";
    return zoneError(card, spot.tile, this.view.rules.farmCols, this.view.tune.offenceFrom) ?? (card.category !== "offence" && this.taken(spot.lane, spot.tile) ? "taken" : null);
  }
  taken(lane, tile) {
    return this.occupied.has(lane * 64 + tile);
  }
  scan() {
    const o = (this.occupied ??= new Map());
    o.clear();
    if (!this.view) return;
    for (const u of this.view.units.values()) if (u.side === this.view.side && u.tile !== null) o.set(u.lane * 64 + u.tile, u);
    for (const p of this.pending) if (p.card && CARDS[p.card].category !== "offence") o.set(p.lane * 64 + p.tile, p);
  }
  send(cmd) {
    this.seq = Math.max(this.seq, this.view.lastSeq) + 1;
    this.session.command({ v: NETWORK.protocol, seq: this.seq, ...cmd });
  }
  /** Clicking the map while a card or the shovel is held. */
  use(px, py, keep) {
    const spot = this.app.renderer.pick(px, py);
    if (this.mode.mode === "shovel") {
      const unit = spot && spot.side === this.view.side ? this.occupied.get(spot.lane * 64 + spot.tile) : null;
      if (!unit?.kind || unit.kind !== "defence") return this.refuse("empty");
      this.send({ type: "shovel", lane: spot.lane, tile: spot.tile });
      if (!keep) this.setMode(null);
      return;
    }
    const card = CARDS[this.mode.id];
    const why = this.tileError(card, spot) ?? this.cardError(card);
    if (why) return this.refuse(why);
    this.send({ type: "place", card: card.id, lane: spot.lane, tile: spot.tile });
    this.pending.push({ seq: this.seq, card: card.id, lane: spot.lane, tile: spot.tile, at: performance.now() });
    this.app.sound.ui("click");
    if (!keep) this.setMode(null);
  }
  refuse(why) {
    this.toast(REASONS[why] ?? why);
    this.app.sound.ui("deny");
    const slot = this.slots.find((s) => s.id === this.mode?.id);
    if (slot && (why === "wheat" || why === "recharge")) {
      slot.el.classList.remove("shake");
      void slot.el.offsetWidth;
      slot.el.classList.add("shake");
    }
  }

  // ---- mouse, keys, touch ----
  bindInput() {
    const c = this.app.renderer.canvas;
    addEventListener("pointermove", (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.inside = true;
      this.mouse.over = e.target === c;
      if (!this.active) return;
      if (this.drag && Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 14) this.drag.moved = true;
      if (this.pan) {
        const dx = e.clientX - this.pan.x;
        if (Math.abs(dx) > 5) this.pan.moved = true;
        const r = this.app.renderer;
        if (this.pan.moved) r.scrollTo(this.pan.from - (dx * 2 * r.halfWidth) / innerWidth);
      }
    });
    document.addEventListener("pointerleave", () => (this.mouse.inside = false));
    c.addEventListener("pointerdown", (e) => {
      if (!this.active || this.app.blocked()) return;
      if (e.button === 2) return this.setMode(null);
      if (e.button === 1 || !this.mode) this.pan = { x: e.clientX, from: this.app.renderer.goalX, moved: false };
      else if (e.button === 0) this.use(e.clientX, e.clientY, e.shiftKey);
    });
    addEventListener("pointerup", (e) => {
      this.pan = null;
      if (this.active && this.drag?.moved && this.mode && document.elementFromPoint(e.clientX, e.clientY) === c) this.use(e.clientX, e.clientY, e.shiftKey);
      else if (this.active && this.drag?.moved && this.mode) this.setMode(null);
      this.drag = null;
    });
    addEventListener("contextmenu", (e) => {
      if (this.active) e.preventDefault(), this.setMode(null);
    });
    c.addEventListener("wheel", (e) => {
      if (!this.active || this.app.blocked()) return;
      e.preventDefault();
      const r = this.app.renderer;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) r.scrollBy((e.deltaX || e.deltaY) * 0.035);
      else r.zoomBy(Math.exp(-Math.max(-80, Math.min(80, e.deltaY)) * 0.0018));
    }, { passive: false });
    addEventListener("keydown", (e) => {
      if (!this.active || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === "Escape") {
        if (this.mode) return this.setMode(null);
        return this.app.matchMenu();
      }
      if (this.app.blocked()) return;
      const k = this.app.store.settings.keys;
      const slot = this.slots.find((s) => s.key === e.code);
      if (slot) this.select(slot);
      else if (e.code === k.shovel) this.guards && this.setMode(this.mode?.mode === "shovel" ? null : { mode: "shovel" });
      else if (e.code === k.alert) this.jump(this.lastAlert?.x);
      else if (e.code === k.home) this.app.renderer.home();
      else this.held.add(e.code);
      if (slot || [k.shovel, k.alert, k.home, "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    });
    addEventListener("keyup", (e) => this.held.delete(e.code));
    addEventListener("blur", () => {
      this.held.clear();
      this.mouse.inside = false;
      this.pan = this.drag = null;
    });
  }
  jump(x) {
    if (x !== undefined) this.app.renderer.scrollTo(x);
  }
  /** Width of the small map in metres: the lanes, and the farms behind both castles. */
  mapSpan() {
    return (MAP.laneTiles + 4 + 2 * Math.max(2, this.view.rules.farmCols)) * TILE;
  }
  mapJump(e) {
    const r = this.map.getBoundingClientRect();
    const k = (e.clientX - r.left) / r.width;
    this.app.renderer.scrollTo((k - 0.5) * this.mapSpan());
  }
  scroll(dt) {
    const k = this.app.store.settings.keys;
    const r = this.app.renderer;
    let v = 0;
    if (this.held.has(k.left) || this.held.has("ArrowLeft")) v--;
    if (this.held.has(k.right) || this.held.has("ArrowRight")) v++;
    const m = this.mouse;
    if (!v && this.app.store.settings.edgeScroll && m.inside && !this.pan && document.hasFocus() && !this.app.blocked()) {
      if (m.x <= 3) v = -1;
      else if (m.x >= innerWidth - 4) v = 1;
    }
    if (v) r.scrollBy(v * dt * 30);
  }

  // ---- every frame ----
  update(dt) {
    if (!this.active) return;
    const v = this.view;
    const r = this.app.renderer;
    this.scroll(dt);
    const t = performance.now();
    this.pending = this.pending.filter((p) => t - p.at < 4000);
    this.scan();
    const spot = this.mode && (this.mouse.over || this.drag) ? r.pick(this.mouse.x, this.mouse.y) : null;
    if (this.mode?.mode === "card") {
      const card = CARDS[this.mode.id];
      r.placing = { mode: "card", card: card.id, tile: spot, ok: !this.tileError(card, spot) && !this.cardError(card), taken: (l, x) => this.taken(l, x) };
    } else if (this.mode?.mode === "shovel") {
      const u = spot && spot.side === v.side ? this.occupied.get(spot.lane * 64 + spot.tile) : null;
      r.placing = { mode: "shovel", unit: u?.kind === "defence" ? u : null };
    } else r.placing = null;
    r.pendingGhosts = this.pending.filter((p) => p.card);
    this.cards();
    if (t - (this.slowAt ?? 0) > 100) {
      this.slowAt = t;
      this.status();
      this.drawMap();
      this.findAlerts();
      this.hoverTip();
      this.teach();
    }
    this.placeAlerts();
  }
  cards() {
    const v = this.view;
    const money = v.wheat - this.spent();
    for (const s of this.slots) {
      const left = v.rechargeLeft(s.id);
      const k = left > 0 ? Math.min(1, left / rechargeOf(s.card, v.tune)) : 0;
      const poor = money < s.card.cost;
      if (s.k !== k) {
        s.k = k;
        s.sweep.style.transform = `scaleY(${k.toFixed(3)})`;
        const txt = left > 0.05 ? String(Math.ceil(left)) : "";
        if (s.timer.textContent !== txt) s.timer.textContent = txt;
      }
      if (s.poor !== poor) s.el.classList.toggle("poor", (s.poor = poor));
      const ready = !poor && k === 0;
      if (s.ready !== ready) s.el.classList.toggle("ready", (s.ready = ready));
    }
    if (this.shownWheat !== money) this.wheat.textContent = this.shownWheat = Math.max(0, money);
  }
  status() {
    const v = this.view;
    this.time.textContent = clock(v.winner === null ? Math.max(0, v.time) : v.duration);
    this.incomeLog = this.incomeLog.filter(([at]) => v.time - at < 12);
    let perSecond = 0;
    for (const u of v.units.values()) {
      if (u.side !== v.side) continue;
      for (const a of u.card.abilities) if (a.type === "produce") perSecond += a.amount / a.every;
    }
    perSecond *= v.tune.wheat;
    this.rate.textContent = `+${perSecond.toFixed(1)} /s`;
    if (this.online) this.ping.textContent = this.session.rtt ? `${Math.round(this.session.rtt)} ms` : "";
    this.hp.forEach((x, i) => {
      if (x.shown === v.castles[i]) return;
      if (x.shown > v.castles[i]) x.el.classList.remove("hurt"), void x.el.offsetWidth, x.el.classList.add("hurt");
      x.shown = v.castles[i];
      x.fill.style.transform = `scaleX(${Math.max(0, v.castles[i] / v.tune.castleHp)})`;
      x.text.textContent = `${Math.max(0, v.castles[i]).toLocaleString("en")} / ${v.tune.castleHp.toLocaleString("en")}`;
    });
  }
  drawMap() {
    const g = this.map.getContext("2d");
    const W = this.map.width, H = this.map.height;
    const span = this.mapSpan();
    const { lanes } = this.view.rules;
    const X = (x) => (x / span + 0.5) * W;
    const r = this.app.renderer;
    const lane = H / lanes;
    const own = this.view.side;
    const color = (s, a = 1) => (s === 0 ? `rgba(98,152,232,${a})` : `rgba(226,84,68,${a})`);
    g.fillStyle = "#39402a";
    g.fillRect(0, 0, W, H);
    for (let l = 0; l < lanes; l += 2) {
      g.fillStyle = "rgba(255,240,200,.05)";
      g.fillRect(0, l * lane, W, lane);
    }
    const edge = (MAP.laneTiles / 2) * TILE;
    g.fillStyle = color(own, 0.35);
    g.fillRect(0, 0, X(-edge - TILE), H);
    g.fillStyle = color(1 - own, 0.35);
    g.fillRect(X(edge + TILE), 0, W, H);
    g.fillStyle = "#a79c86";
    g.fillRect(X(-edge - TILE), 0, X(-edge) - X(-edge - TILE), H);
    g.fillRect(X(edge), 0, X(edge + TILE) - X(edge), H);
    g.fillStyle = "#5f7a7c";
    g.fillRect(W / 2 - 1.5, 0, 3, H);
    for (const u of this.view.units.values()) {
      if (!u.p) continue;
      const row = own === 0 ? u.lane : lanes - 1 - u.lane;
      const y = (row + 0.5) * lane;
      g.fillStyle = color(u.side);
      if (u.kind === "offence") {
        g.beginPath();
        g.arc(X(u.p.x), y, 4.3, 0, 7);
        g.fill();
        g.strokeStyle = "rgba(0,0,0,.55)";
        g.lineWidth = 1;
        g.stroke();
      } else {
        g.globalAlpha = u.kind === "economy" ? 0.55 : 0.9;
        g.fillRect(X(u.p.x) - 2.5, y - 2.5, 5, 5);
        g.globalAlpha = 1;
      }
    }
    g.strokeStyle = "rgba(255,240,205,.95)";
    g.lineWidth = 2.5;
    g.strokeRect(X(r.x - r.halfWidth) + 1, 1.5, X(r.x + r.halfWidth) - X(r.x - r.halfWidth) - 2, H - 3);
  }
  // ---- lane alerts ----
  findAlerts() {
    const v = this.view;
    const r = this.app.renderer;
    const now = performance.now();
    const threat = Array.from({ length: v.rules.lanes }, () => null);
    const guarded = new Set();
    for (const u of v.units.values()) {
      if (u.side === v.side) {
        if (u.card.tags.includes("ranger")) guarded.add(u.lane);
      } else if (u.kind === "offence" && u.p && u.p.x < 4) {
        if (!threat[u.lane] || u.p.x < threat[u.lane].x) threat[u.lane] = { x: u.p.x };
      }
    }
    threat.forEach((t, lane) => {
      const unseen = t && Math.abs(t.x - r.x) > r.halfWidth * 0.98;
      const show = v.winner === null && t && (unseen || (!guarded.has(lane) && t.x < -4));
      if (!show) return void this.alertLanes.delete(lane);
      const old = this.alertLanes.get(lane);
      if (!old && now - (this.lastBell ?? 0) > 5000) {
        this.lastBell = now;
        this.app.sound.ui("alert");
      }
      const a = { x: t.x, unseen, side: t.x < r.x ? "left" : "right", bare: !guarded.has(lane) };
      this.alertLanes.set(lane, a);
      if (!old) this.lastAlert = a;
      else if (this.lastAlert === old) this.lastAlert = a;
    });
  }
  placeAlerts() {
    const r = this.app.renderer;
    this.alerts.forEach((el, lane) => {
      const a = this.alertLanes.get(lane);
      el.hidden = !a;
      if (!a) return;
      const y = r.screenY(lane);
      el.style.transform = `translateY(${y.toFixed(0)}px)`;
      const cls = `alert ${a.side} ${a.bare ? "bare" : ""}`;
      if (el.className !== cls) el.className = cls;
    });
  }

  // ---- tooltips ----
  cardTip(slot) {
    const c = slot.card;
    const wait = rechargeOf(c, this.view.tune);
    const box = slot.el.getBoundingClientRect();
    this.tip.replaceChildren(h("b", {}, c.name), h("em", { class: c.category }, GROUP_NAME[c.category]), h("p", {}, c.text), h("small", {}, `${c.cost} wheat, ${wait ? `${wait} s` : "no"} recharge`));
    this.tip.hidden = false;
    this.tip.style.left = `${Math.max(8, Math.min(innerWidth - 268, box.left + box.width / 2 - 130))}px`;
    this.tip.style.top = `${box.bottom + 10}px`;
    this.tipFor = "card";
  }
  hoverTip() {
    if (this.mode || this.pan || !this.mouse.over) {
      this.app.renderer.hover = null;
      if (this.tipFor === "unit") this.tip.hidden = true;
      return;
    }
    const u = this.app.renderer.unitAt(this.mouse.x, this.mouse.y);
    this.app.renderer.hover = u;
    if (!u) return void (this.tip.hidden = true);
    this.tipFor = "unit";
    const marks = [];
    if (u.wall) marks.push("On the wall: cannot be killed");
    if (u.flags & FLAG.slowed) marks.push("Slowed");
    if (u.flags & FLAG.buffed) marks.push("Rallied");
    if (u.flags & FLAG.enraged) marks.push("Enraged");
    if (u.flags & FLAG.ladder) marks.push("Has a ladder against it");
    if (u.flags & FLAG.armed) marks.push("Armed");
    else if (u.card.abilities.some((a) => a.type === "mine")) marks.push("Not armed yet");
    const hp = u.kind === "economy" ? "" : `${Math.max(0, u.hp).toLocaleString("en")} / ${u.maxHp.toLocaleString("en")} HP${u.shield > 0 ? ` + ${u.shield} shield` : ""}`;
    this.tip.replaceChildren(h("b", {}, u.card.name), h("em", { class: TEAM[u.side] }, u.side === this.view.side ? "Yours" : "Enemy"), hp && h("small", {}, hp), marks.map((m) => h("p", {}, m)));
    this.tip.hidden = false;
    this.tip.style.left = `${Math.max(8, Math.min(innerWidth - 268, this.mouse.x + 18))}px`;
    this.tip.style.top = `${Math.min(innerHeight - 120, this.mouse.y + 18)}px`;
  }

  // ---- the guided first match ----
  teach() {
    if (!this.lesson) return;
    const v = this.view;
    const mine = [...v.units.values()].filter((u) => u.side === v.side);
    const n = (f) => mine.filter(f).length;
    const k = this.app.store.settings.keys;
    const enemy = `Scroll to see the enemy castle: use ${keyName(k.left)} and ${keyName(k.right)}, drag the ground, or click the small map.`;
    const farewell = () => (this.lesson.done ??= v.time) && v.time - this.lesson.done > 14;
    const steps = [
      ["Your farmers feed the war. Pick the Farmer card, then click a field behind your castle.", () => n((u) => u.kind === "economy") >= 1],
      ["Each farmer brings in wheat by itself. Plant at least 4 farmers as the wheat comes in.", () => n((u) => u.kind === "economy") >= 4],
      ...(this.guards ? [["Now defend. Put a ranger, such as the Archer, on one of the lit tiles in front of your castle.", () => n((u) => u.card.tags.includes("ranger")) >= 1],
      ["Time to attack! Pick a red-edged card and place it on your 4 front tiles, near the stream.", () => n((u) => u.kind === "offence") >= 1],
      [enemy, () => this.app.renderer.x > 8],
      [`Rangers can also stand on the castle wall, where nobody can hurt them. Guard all ${v.rules.lanes} lanes, then break the enemy castle. Good luck!`, farewell],
      ] : [
        ["Time to fight! Pick a red-edged card and place it on any lit tile in front of your castle.", () => n((u) => u.kind === "offence") >= 1],
        [enemy, () => this.app.renderer.x > 8],
        ["There are no defenders in this mode. When enemies come, place troops in front of them, close to your castle if you must. Good luck!", farewell],
      ]),
    ];
    const step = steps[this.lesson.step];
    if (!step) return;
    if (step[1]()) {
      this.lesson.step++;
      this.lesson.shown = null;
      this.app.sound.ui("coin");
      if (this.lesson.step >= steps.length) {
        this.lessonBox.hidden = true;
        this.app.store.settings.taught = true;
        this.app.store.saveSettings();
      }
      return;
    }
    if (this.lesson.shown !== this.lesson.step) {
      this.lesson.shown = this.lesson.step;
      this.lessonBox.replaceChildren(h("b", {}, `${this.lesson.step + 1} of ${steps.length}`), h("p", {}, step[0]),
        h("button", { type: "button", onclick: () => ((this.lesson = null), (this.lessonBox.hidden = true)) }, "Skip lesson"));
    }
  }
}
export { WALL_TILE };
