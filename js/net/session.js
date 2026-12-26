// Host and Guest sessions. They talk through a "link" (see peer.js), so tests can use a fake one.
//   link.send(text)  link.sendBinary(buffer)  link.close()  link.onText  link.onBinary  link.onClose
import { NETWORK } from "../config/network.js";
import { cleanRules } from "../config/matchRules.js";
import { SIM } from "../config/sim.js";
import { CARDS, CARD_VERSION } from "../data/cards.js";
import { deckProblems } from "../engine/rules.js";
import { EMOTES, RateLimit, cleanDeck, cleanName, parse } from "./protocol.js";

const token = () => {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
};
const nowS = () => performance.now() / 1000;

class Session {
  constructor() {
    this.handlers = {};
    this.rtt = 0;
    this.peerName = "";
    this.link = null;
    this.lastHeard = 0;
    this.closed = false;
  }
  on(name, fn) {
    this.handlers[name] = fn;
    return this;
  }
  fire(name, ...args) {
    this.handlers[name]?.(...args);
  }
  tell(msg, link = this.link) {
    try {
      link?.send(JSON.stringify(msg));
    } catch { /* the close handler deals with a dead link */ }
  }
  beat() {
    if (!this.link) return;
    this.tell({ k: "ping", at: performance.now() });
    if (performance.now() - this.lastHeard > NETWORK.silenceMs) this.link.close();
  }
  common(msg) {
    if (msg.k === "ping") this.tell({ k: "pong", at: Number(msg.at) || 0 });
    else if (msg.k === "pong") {
      const ms = performance.now() - Number(msg.at);
      if (ms >= 0 && ms < 10000) this.rtt = this.rtt ? this.rtt * 0.8 + ms * 0.2 : ms;
      this.fire("ping", this.rtt);
    } else if (msg.k === "emote") {
      if (Number.isInteger(msg.id) && EMOTES[msg.id] && this.emoteLimit.take(nowS())) this.fire("emote", msg.id);
    } else return false;
    return true;
  }
  emote(id) {
    this.tell({ k: "emote", id });
  }
}

export class HostSession extends Session {
  /** worker: anything with postMessage and onmessage, such as the match worker. */
  constructor({ name, makeWorker, rules = null }) {
    super();
    this.name = cleanName(name);
    this.makeWorker = makeWorker;
    this.rules = cleanRules(rules);
    this.rulesNo = 1; // goes up with every change, so nobody is ready for rules they have not seen
    this.token = null;
    this.ready = [false, false];
    this.decks = [null, null];
    this.playing = false;
    this.emoteLimit = new RateLimit(0.7, 3);
    this.timer = setInterval(() => this.beat(), NETWORK.heartbeatMs);
  }
  /** A new connection. Only one guest may stay; a returning guest shows its token. */
  accept(link) {
    const limit = new RateLimit(40, 80);
    link.onText = (raw) => {
      if (!limit.take(nowS())) return;
      const msg = parse(raw);
      if (!msg) return;
      if (link === this.link) this.receive(msg);
      else if (msg.k === "hello") this.greet(link, msg);
    };
    link.onClose = () => link === this.link && this.dropped();
  }
  greet(link, msg) {
    const refuse = (reason) => {
      this.tell({ k: "refuse", reason }, link);
      setTimeout(() => link.close(), 500);
    };
    if (msg.v !== NETWORK.protocol || msg.cards !== CARD_VERSION) return refuse("version");
    const back = this.token !== null && msg.token === this.token;
    if (this.token !== null && !back) return refuse("full");
    const old = this.link;
    this.link = link;
    this.lastHeard = performance.now();
    if (old) old.close();
    if (!back) this.token = token();
    this.peerName = cleanName(msg.name);
    this.tell({ k: "welcome", token: this.token, name: this.name, playing: this.playing, rules: this.rules });
    clearInterval(this.countdown);
    if (this.playing) {
      this.post({ type: "sync", side: 1 });
      this.setPause(false);
    } else this.lobby();
    this.fire("joined", this.peerName, back);
  }
  receive(msg) {
    this.lastHeard = performance.now();
    if (this.common(msg)) {
      if (msg.k === "pong") this.post({ type: "delay", side: 0, ticks: (this.rtt / 2000) * SIM.tickRate });
      return;
    }
    if (msg.k === "cmd") {
      if (this.playing) this.post({ type: "cmd", side: 1, cmd: msg.c });
    } else if (msg.k === "ready" && !this.playing) {
      if (msg.on && msg.rulesNo !== this.rulesNo) return this.lobby(); // ready for older rules: ask again
      const deck = cleanDeck(msg.deck);
      if (msg.on && (!deck || deckProblems(deck, CARDS).length)) return this.tell({ k: "badDeck" });
      this.decks[1] = msg.on ? deck : null;
      this.ready[1] = !!msg.on;
      this.lobby();
      this.maybeStart();
    } else if (msg.k === "sync" && this.playing) {
      if ((this.syncLimit ??= new RateLimit(0.5, 3)).take(nowS())) this.post({ type: "sync", side: 1 });
    } else if (msg.k === "away") this.link.close(); // the guest reloads the page: wait for them
    else if (msg.k === "bye") this.left();
  }
  lobby() {
    this.tell({ k: "lobby", host: this.ready[0], guest: this.ready[1], rules: this.rules, rulesNo: this.rulesNo });
    this.fire("lobby", { me: this.ready[0], other: this.ready[1], present: !!this.link, rules: this.rules });
  }
  /** Only between matches. Both players must then press Ready again. */
  setRules(rules) {
    if (this.playing) return;
    this.rules = cleanRules(rules);
    this.rulesNo++;
    this.ready = [false, false];
    this.lobby();
  }
  setReady(on, deck) {
    if (this.playing) return;
    if (on && deckProblems(deck, CARDS).length) return;
    this.ready[0] = on;
    this.decks[0] = on ? deck.slice() : null;
    this.lobby();
    this.maybeStart();
  }
  maybeStart() {
    if (!this.ready[0] || !this.ready[1] || !this.link || this.playing) return;
    this.playing = true;
    this.ready = [false, false];
    this.tell({ k: "start", rules: this.rules });
    this.fire("start", { side: 0, deck: this.decks[0], rules: this.rules });
    this.worker?.terminate();
    this.worker = this.makeWorker();
    this.worker.onmessage = ({ data }) => this.deliver(data);
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    this.post({ type: "start", options: { seed, decks: this.decks, rules: this.rules } });
  }
  deliver({ side, msg, snap, error }) {
    if (error) return this.fire("error", error);
    if (side === 0) return msg ? this.fire("message", msg) : this.fire("snapshot", snap);
    if (snap) {
      try {
        this.link?.sendBinary(snap);
      } catch { /* snapshots may be lost */ }
    } else this.tell(msg);
    // Both players receive the end of the match from the same tick; then a rematch may start.
    if (msg?.k === "ev" && msg.e.some((r) => r[0] === "E")) this.finish();
  }
  finish() {
    this.playing = false;
    clearInterval(this.countdown);
    this.post({ type: "stop" });
  }
  post(m) {
    this.worker?.postMessage(m);
  }
  command(cmd) {
    if (this.playing) this.post({ type: "cmd", side: 0, cmd });
  }
  resync() {
    this.post({ type: "sync", side: 0 });
  }
  setPause(on, seconds = 0) {
    this.post({ type: "pause", on });
    this.tell({ k: "pause", on });
    this.fire("pause", on, seconds);
  }
  dropped() {
    this.link = null;
    if (!this.playing) return this.left();
    let left = NETWORK.reconnectSeconds;
    this.setPause(true, left);
    clearInterval(this.countdown);
    this.countdown = setInterval(() => {
      left--;
      if (left > 0) return this.fire("pause", true, left);
      this.finish();
      this.left();
    }, 1000);
  }
  /** The guest has gone for good. The room opens again for someone new. */
  left() {
    const was = this.playing;
    if (was) this.finish();
    clearInterval(this.countdown);
    this.token = null;
    this.ready = [false, false];
    this.link?.close();
    this.link = null;
    this.fire("left", was);
    this.lobby();
  }
  close() {
    this.closed = true;
    this.tell({ k: "bye" });
    clearInterval(this.timer);
    clearInterval(this.countdown);
    this.worker?.terminate();
    const link = this.link;
    this.link = null;
    setTimeout(() => link?.close(), 200);
  }
}

export class GuestSession extends Session {
  /**
   * connect(): returns a promise of a fresh link to the host.
   * resume: what ticket() gave before the page was reloaded, to come back into a running match.
   */
  constructor({ name, connect, resume = null }) {
    super();
    this.name = cleanName(name);
    this.connect = connect;
    this.token = resume?.token ?? null;
    this.deck = resume?.deck ?? null;
    this.resuming = !!resume;
    this.playing = false;
    this.emoteLimit = new RateLimit(0.7, 3);
    this.timer = setInterval(() => this.beat(), NETWORK.heartbeatMs);
  }
  async join() {
    const link = await this.connect();
    if (this.closed) return link.close();
    this.link = link;
    this.lastHeard = performance.now();
    link.onText = (raw) => {
      const msg = parse(raw, 1 << 20);
      if (msg && link === this.link) this.receive(msg);
    };
    link.onBinary = (buffer) => {
      this.lastHeard = performance.now();
      if (link === this.link && this.playing) this.fire("snapshot", buffer);
    };
    link.onClose = () => link === this.link && this.dropped();
    this.tell({ k: "hello", v: NETWORK.protocol, cards: CARD_VERSION, name: this.name, token: this.token });
  }
  receive(msg) {
    this.lastHeard = performance.now();
    if (this.common(msg)) return;
    switch (msg.k) {
      case "welcome":
        this.token = typeof msg.token === "string" ? msg.token.slice(0, 64) : null;
        this.peerName = cleanName(msg.name);
        clearTimeout(this.retry);
        if (this.resuming) {
          this.resuming = false;
          if (msg.playing) {
            this.playing = true;
            return this.fire("start", { side: 1, deck: this.deck, rules: cleanRules(msg.rules) }); // the full state follows
          }
        }
        if (this.lostAt) {
          this.lostAt = 0;
          // The match may have ended while we were away.
          if (this.playing && !msg.playing) return this.end("hostLeft");
          this.fire("pause", false, 0);
        }
        return this.fire("joined", this.peerName);
      case "refuse": return this.end(msg.reason === "version" ? "version" : this.resuming ? "expired" : "full");
      case "lobby":
        this.rulesNo = msg.rulesNo;
        return this.fire("lobby", { me: !!msg.guest, other: !!msg.host, present: true, rules: cleanRules(msg.rules) });
      case "badDeck": return this.fire("badDeck");
      case "start":
        this.playing = true;
        return this.fire("start", { side: 1, deck: this.deck, rules: cleanRules(msg.rules) });
      case "pause": return this.fire("pause", !!msg.on, 0);
      case "ev": case "sync":
        this.fire("message", msg);
        if (msg.k === "ev" && Array.isArray(msg.e) && msg.e.some((r) => Array.isArray(r) && r[0] === "E")) this.playing = false;
        return;
      case "bye": return this.end("hostLeft");
    }
  }
  setReady(on, deck) {
    this.deck = deck.slice();
    this.tell({ k: "ready", on, deck: this.deck, rulesNo: this.rulesNo });
  }
  command(c) {
    this.tell({ k: "cmd", c });
  }
  resync() {
    this.tell({ k: "sync" });
  }
  /** What a reloaded page needs to come back, or null when there is no match to come back to. */
  ticket() {
    return this.playing && this.token ? { token: this.token, deck: this.deck } : null;
  }
  /** The page is about to go: ask the host to wait instead of saying goodbye. */
  away() {
    this.tell({ k: "away" });
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.retry);
  }
  dropped() {
    this.link = null;
    if (this.closed) return;
    if (!this.playing || !this.token) return this.end("lost");
    this.lostAt = performance.now();
    this.tryAgain();
  }
  tryAgain() {
    if (this.closed) return;
    const left = NETWORK.reconnectSeconds - (performance.now() - this.lostAt) / 1000;
    if (left <= 0) return this.end("hostLeft");
    this.fire("pause", true, Math.ceil(left));
    this.retry = setTimeout(() => this.tryAgain(), 3000);
    if (!this.link && !this.joining) {
      this.joining = true;
      this.join().catch(() => {}).finally(() => (this.joining = false));
    }
  }
  end(reason) {
    if (this.closed) return;
    this.close();
    this.fire("ended", reason);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.tell({ k: "bye" });
    clearInterval(this.timer);
    clearTimeout(this.retry);
    const link = this.link;
    this.link = null;
    setTimeout(() => link?.close(), 200);
  }
}

/** Practice against a bot: the same worker and messages, without a network. */
export class PracticeSession extends Session {
  constructor({ makeWorker, deck, botDeck, level, style, rules = null }) {
    super();
    this.rules = cleanRules(rules);
    this.start = () => {
      this.worker?.terminate();
      this.worker = makeWorker();
      this.worker.onmessage = ({ data }) => {
        if (data.error) this.fire("error", data.error);
        else if (data.side !== 0) return;
        else if (data.msg) this.fire("message", data.msg);
        else this.fire("snapshot", data.snap);
      };
      this.fire("start", { side: 0, deck, rules: this.rules });
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      this.post({ type: "start", options: { seed, decks: [deck, botDeck], rules: this.rules, bot: { side: 1, level, style } } });
    };
  }
  post(m) {
    this.worker?.postMessage(m);
  }
  command(cmd) {
    this.post({ type: "cmd", side: 0, cmd });
  }
  resync() {
    this.post({ type: "sync", side: 0 });
  }
  setPause(on) {
    this.post({ type: "pause", on });
    this.fire("pause", on, 0);
  }
  emote() {}
  close() {
    this.worker?.terminate();
  }
}
