// Start-up and screen flow.
import { TITLE } from "./config/title.js";
import { SIM } from "./config/sim.js";
import { READY_DECKS } from "./data/decks.js";
import { STYLES, LEVELS } from "./ai/bot.js";
import { Sound } from "./audio/audio.js";
import { MatchServer } from "./net/server.js";
import { ClientView } from "./net/view.js";
import { GuestSession, HostSession, PracticeSession } from "./net/session.js";
import { joinRoom, openRoom } from "./net/peer.js";
import { NETWORK } from "./config/network.js";
import { h } from "./ui/dom.js";
import { Hud } from "./ui/hud.js";
import * as screens from "./ui/screens.js";
import { Store, ticket } from "./ui/store.js";

document.title = TITLE;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const makeWorker = () => new Worker(new URL("./net/matchWorker.js", import.meta.url), { type: "module" });
const later = (ms) => new Promise((r) => setTimeout(r, ms));

class App {
  async start() {
    this.root = document.getElementById("ui");
    this.canvas = document.getElementById("game");
    this.screen = h("div", { class: "screen" });
    this.over = h("div", { class: "overlay", hidden: true });
    this.banner = h("div", { class: "banner", role: "status", hidden: true });
    this.notes = h("div", { class: "toasts notes", role: "status" });
    this.root.append(this.screen);
    this.screen.append(screens.loading());
    await later(30); // let the loading screen appear before the heavy work
    this.store = new Store();
    const s = this.store.settings;
    document.body.classList.toggle("still", s.reducedMotion);
    this.sound = new Sound(s);
    const { GameRenderer } = await import("./render/renderer.js");
    this.renderer = new GameRenderer(this.canvas, s);
    this.renderer.sounds = this.sound;
    this.portraits = this.renderer.portraits();
    this.applySettings("patterns");
    this.hud = new Hud(this, this.root);
    this.root.append(this.over, this.banner, this.notes);
    for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => this.sound.unlock());
    addEventListener("beforeunload", () => {
      const back = this.session?.ticket?.();
      if (!back) return this.session?.close();
      ticket.save({ ...back, code: this.room.code });
      this.session.away();
    });
    const query = new URLSearchParams(location.search);
    if (query.has("bench")) {
      const { startBench } = await import("./bench.js");
      this.screen.replaceChildren();
      this.screen.hidden = true;
      this.bench = startBench(this, query);
    } else {
      const back = ticket.take(NETWORK.reconnectSeconds * 1000);
      if (back) this.joinRoom(back.code, back);
      else this.menu();
    }
    let last = performance.now();
    const loop = (t) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0.001, (t - last) / 1000));
      last = t;
      this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  frame(dt) {
    if (this.demo) this.stepDemo(dt);
    this.bench?.before(dt);
    this.hud.update(dt);
    this.renderer.frame(dt);
    this.bench?.after();
    const v = this.view;
    if (v && this.session && v.unknown > 60) {
      // we keep hearing about troops we do not know: ask for the full picture
      v.unknown = 0;
      this.session.resync();
    }
  }

  // ---- screens ----
  show(el) {
    this.renderer.showStand(null);
    this.screen.replaceChildren(el);
    this.screen.hidden = false;
    this.canvas.parentElement.classList.toggle("dim", !el.classList.contains("menu"));
  }
  hide() {
    this.renderer.showStand(null);
    this.screen.replaceChildren();
    this.screen.hidden = true;
    this.canvas.parentElement.classList.remove("dim");
  }
  overlay(el) {
    this.renderer.showStand(null);
    this.over.replaceChildren(el);
    this.over.hidden = false;
  }
  closeMenu() {
    this.over.hidden = true;
    this.over.replaceChildren();
    if (this.session instanceof PracticeSession && this.view?.winner === null) this.session.setPause(false);
  }
  /** True while a menu covers the match, so the map must not react. */
  blocked() {
    return !this.over.hidden;
  }
  matchMenu(force = false) {
    if (!this.view || this.view.winner !== null) return;
    if (this.blocked() && !force) return this.closeMenu();
    const online = !(this.session instanceof PracticeSession);
    if (!online) this.session.setPause(true);
    this.hud.setMode(null);
    this.overlay(screens.matchMenu(this, { online }));
  }
  notice(text) {
    this.notes.replaceChildren(h("div", { class: "toast" }, text));
    clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => this.notes.replaceChildren(), 2600);
  }
  setBanner(text) {
    this.banner.hidden = !text;
    this.banner.textContent = text ?? "";
  }
  applySettings(key) {
    const s = this.store.settings;
    if (key === "sound" || key === "music") this.sound.apply();
    else if (key === "quality" || key === "autoScale") this.renderer.setQuality(s.quality);
    else if (key === "patterns") this.renderer.units.uniforms.uPattern.value = s.patterns ? 1 : 0;
    else if (key === "reducedMotion") document.body.classList.toggle("still", s.reducedMotion);
    else if (key === "keys" && this.hud.active) this.hud.build();
    else if (key === "muteEmotes") this.hud.muted = s.muteEmotes;
  }

  menu() {
    this.endSession();
    this.sound.mood = "menu";
    this.startDemo();
    this.show(screens.menu(this));
  }
  // A real battle between two bots plays behind the menus.
  startDemo() {
    if (this.demo) return;
    const decks = [pick(READY_DECKS).cards, pick(READY_DECKS).cards];
    const styles = Object.keys(STYLES);
    const view = new ClientView({ side: 0, deck: decks[0], delayMs: 60, now: () => this.demo?.ms ?? 0 });
    const server = new MatchServer({
      seed: Math.floor(Math.random() * 1e9), decks,
      bot: [0, 1].map((side) => ({ side, level: "hard", style: pick(styles) })),
      send: (side, m) => side === 0 && view.apply(m),
      sendSnapshot: (side, b) => side === 0 && view.applySnapshot(b),
    });
    this.demo = { server, view, ms: 0, lag: 0 };
    server.sync(0);
    for (let i = 0; i < 230 * SIM.tickRate && !server.ended; i++) this.tickDemo();
    this.renderer.setView(view);
    this.renderer.x = this.renderer.goalX = 14;
    this.renderer.castles.setHp(0, view.castles[0], true);
    this.renderer.castles.setHp(1, view.castles[1], true);
  }
  tickDemo() {
    this.demo.ms += 1000 / SIM.tickRate;
    this.demo.server.step();
  }
  stepDemo(dt) {
    const d = this.demo;
    d.lag += dt;
    while (d.lag >= 1 / SIM.tickRate) {
      d.lag -= 1 / SIM.tickRate;
      this.tickDemo();
    }
    if (!this.store.settings.reducedMotion) this.renderer.goalX = 14 + Math.sin(this.renderer.time * 0.045) * 9;
    if (d.server.ended && (d.after = (d.after ?? 0) + dt) > 7) {
      this.demo = null;
      this.startDemo();
    }
  }

  // ---- matches ----
  practice(level, lesson) {
    this.endSession();
    this.lesson = lesson;
    this.names = [this.store.settings.name || "You", `${LEVELS[level].name} bot`];
    this.level = level;
    this.newPractice();
  }
  newPractice() {
    const deck = this.store.current().cards;
    this.wire(new PracticeSession({ makeWorker, deck, rules: this.store.settings.rules, botDeck: pick(READY_DECKS).cards, level: this.level, style: this.level === "easy" ? "economy" : pick(Object.keys(STYLES)) }));
    this.session.start();
  }
  host() {
    this.show(screens.hostWait(this));
  }
  join(message) {
    this.show(screens.join(this, message));
  }
  async openRoom() {
    this.endSession();
    this.show(screens.waiting(this, "Opening your room..."));
    const session = new HostSession({ name: this.store.settings.name, makeWorker, rules: this.store.settings.rules });
    this.wire(session);
    try {
      const room = await openRoom((link) => session.accept(link));
      if (this.session !== session) return room.close();
      this.room = { ...room, session, isHost: true };
      this.showLobby();
    } catch (e) {
      if (this.session === session) this.fail(e.code ?? "broker");
    }
  }
  /** back: the ticket of a guest who reloaded the page during a match. */
  async joinRoom(code, back = null) {
    this.endSession();
    this.show(screens.waiting(this, back ? "Returning to your match..." : "Looking for the room..."));
    const session = new GuestSession({ name: this.store.settings.name, connect: () => joinRoom(code), resume: back });
    this.wire(session);
    this.room = { code, session, isHost: false };
    try {
      await session.join();
    } catch (e) {
      if (this.session !== session) return;
      this.endSession();
      this.join(screens.netText(e.code));
    }
  }
  showLobby() {
    this.startDemo();
    this.lobby = screens.lobby(this, this.room);
    this.show(this.lobby);
  }
  wire(session) {
    this.session = session;
    const live = (fn) => (...a) => this.session === session && fn(...a);
    const isHost = session instanceof HostSession;
    session
      .on("joined", live((name, back) => {
        if (back || this.view) return;
        if (!isHost) this.showLobby();
        else this.lobby?.update({ present: true });
        this.sound.ui("horn");
      }))
      .on("lobby", live((s) => {
        this.lobbyState = s;
        this.lobby?.update(s);
      }))
      .on("start", live((info) => this.begin(info)))
      .on("message", live((m) => this.view?.apply(m)))
      .on("snapshot", live((b) => this.view?.applySnapshot(b)))
      .on("pause", live((on, seconds) => {
        this.view?.freeze(on);
        this.hud.paused = on;
        if (session instanceof PracticeSession) return;
        this.setBanner(on ? (seconds ? `Connection lost. Waiting ${seconds} s for ${isHost ? "your opponent" : "the host"} to come back...` : "The match is paused.") : null);
      }))
      .on("emote", live((id) => this.hud.active && this.hud.say(1 - this.view.side, id)))
      .on("badDeck", live(() => this.notice("The host could not accept that deck.")))
      .on("left", live((during) => {
        this.setBanner(null);
        if (during && this.view?.winner === null) return this.fail("lost", "Your opponent left the match.");
        if (this.over.querySelector(".ending")) this.notice("Your opponent has left.");
      }))
      .on("ended", live((why) => {
        if (this.view?.winner != null && this.over.querySelector(".ending")) {
          this.notice("The host has left.");
          this.session = null;
          this.room = null;
          return;
        }
        if (this.view || why === "lost" || why === "hostLeft") this.fail(why);
        else (this.endSession(), this.join(screens.netText(why)));
      }))
      .on("error", live((text) => {
        console.error(text);
        this.fail("lost");
      }));
  }
  begin({ side, deck, rules }) {
    this.demo = null;
    this.lobby = null;
    this.closeOver();
    this.hide();
    const online = !(this.session instanceof PracticeSession);
    if (online) {
      const me = this.store.settings.name || "You";
      this.names = side === 0 ? [me, this.session.peerName] : [this.session.peerName, me];
    }
    this.view = new ClientView({ side, deck, rules, delayMs: side === 1 ? NETWORK.interpolationMs : 75 });
    this.renderer.setView(this.view);
    this.renderer.home();
    this.renderer.x = this.renderer.goalX;
    this.view.on((e) => e.t === "end" && this.finish());
    this.hud.start({ view: this.view, session: this.session, names: this.names, online, lesson: this.lesson && !online });
    this.sound.mood = "battle";
    this.sound.ui("horn");
  }
  async finish() {
    const view = this.view;
    this.hud.setMode(null);
    this.closeOver();
    const side = view.side;
    const loser = view.winner === "draw" ? side : 1 - view.winner;
    this.renderer.scrollTo(loser === side ? -99 : 99);
    this.sound.mood = "menu";
    await later(700);
    if (this.view !== view) return;
    this.sound.ui(view.winner === side ? "victory" : "defeat");
    await later(3600);
    if (this.view !== view) return;
    const online = !(this.session instanceof PracticeSession);
    this.overlay(screens.ending(this, { view, names: this.names, online }));
  }
  rematch() {
    if (!this.session) return this.fail("hostLeft");
    this.closeOver();
    this.lesson = false;
    if (this.session instanceof PracticeSession) {
      this.session.close();
      this.stopView();
      return this.newPractice();
    }
    this.stopView();
    this.showLobby();
    if (this.lobbyState) this.lobby.update({ ...this.lobbyState, me: false });
  }
  closeOver() {
    this.over.hidden = true;
    this.over.replaceChildren();
  }
  stopView() {
    this.hud.stop();
    this.view = null;
    this.renderer.setView(null);
  }
  fail(code, text) {
    this.endSession();
    this.startDemo();
    const el = screens.problem(this, code);
    if (text) el.querySelector(".error").textContent = text;
    this.show(el);
  }
  endSession() {
    const s = this.session;
    this.session = null;
    s?.close();
    const room = this.room;
    this.room = null;
    if (room?.close) setTimeout(() => room.close(), 400);
    this.lobby = this.lobbyState = null;
    this.setBanner(null);
    this.closeOver();
    if (this.view) this.stopView();
  }
  leave() {
    this.menu();
  }
}

const app = new App();
if (new URLSearchParams(location.search).has("debug")) globalThis.tmk = app;
app.start().catch((e) => {
  console.error(e);
  const box = h("div", { class: "panel" }, h("h2", {}, `${TITLE} could not start`), h("p", {}, "This game needs WebGL 2 and an internet connection for its two code libraries. Try a current version of Chrome, Edge, Firefox or Safari."));
  document.getElementById("ui").replaceChildren(h("div", { class: "screen" }, box));
});
