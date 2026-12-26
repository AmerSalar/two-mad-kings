// Settings and saved decks, kept in this browser. Works (without saving) if storage is blocked.
import { cleanRules } from "../config/matchRules.js";
import { CARDS } from "../data/cards.js";
import { READY_DECKS } from "../data/decks.js";
import { deckProblems, repairDeck } from "../engine/rules.js";

const KEY = "two-mad-kings";
export const MAX_DECKS = 8;

export const DEFAULT_KEYS = Object.freeze({
  slots: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"],
  farmer: "KeyF", shovel: "KeyX", alert: "Space", home: "Home", left: "KeyA", right: "KeyD",
});
const DEFAULTS = { name: "", sound: 0.7, music: 0.45, quality: "medium", autoScale: true, edgeScroll: true, reducedMotion: false, patterns: false, muteEmotes: false, taught: false };

const load = (name) => {
  try {
    return JSON.parse(localStorage.getItem(`${KEY}:${name}`));
  } catch {
    return null;
  }
};
const save = (name, value) => {
  try {
    localStorage.setItem(`${KEY}:${name}`, JSON.stringify(value));
  } catch { /* private window or full storage: carry on without saving */ }
};
/** A guest's way back into a running match after reloading. Kept for this tab only. */
export const ticket = {
  save(value) {
    try {
      sessionStorage.setItem(`${KEY}:match`, JSON.stringify({ ...value, at: Date.now() }));
    } catch { /* storage is blocked: a reload then ends the match */ }
  },
  /** Returns { code, token, deck } once, if it is fresh and well formed. */
  take(maxAgeMs) {
    try {
      const t = JSON.parse(sessionStorage.getItem(`${KEY}:match`));
      sessionStorage.removeItem(`${KEY}:match`);
      const age = Date.now() - t?.at;
      return age >= 0 && age < maxAgeMs && typeof t.code === "string" && typeof t.token === "string" && Array.isArray(t.deck) ? t : null;
    } catch {
      return null;
    }
  },
};
const cleanKeys = (k) => {
  const out = { ...DEFAULT_KEYS, slots: DEFAULT_KEYS.slots.slice() };
  if (k && typeof k === "object") {
    for (const name of Object.keys(DEFAULT_KEYS)) if (name !== "slots" && typeof k[name] === "string") out[name] = k[name].slice(0, 24);
    if (Array.isArray(k.slots)) out.slots = out.slots.map((v, i) => (typeof k.slots[i] === "string" ? k.slots[i].slice(0, 24) : v));
  }
  return out;
};

export class Store {
  constructor() {
    const s = load("settings") ?? {};
    this.settings = { ...DEFAULTS };
    for (const [k, v] of Object.entries(DEFAULTS)) if (typeof s[k] === typeof v) this.settings[k] = s[k];
    this.settings.sound = Math.min(1, Math.max(0, this.settings.sound));
    this.settings.music = Math.min(1, Math.max(0, this.settings.music));
    this.settings.name = this.settings.name.slice(0, 18);
    if (s.reducedMotion === undefined) this.settings.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.settings.keys = cleanKeys(s.keys);
    this.settings.rules = cleanRules(s.rules); // the match rules chosen last
    // Decks saved with an older version may hold cards that no longer exist: keep what is left.
    const decks = load("decks");
    this.decks = (Array.isArray(decks) ? decks : [])
      .filter((d) => d && typeof d === "object")
      .slice(0, MAX_DECKS)
      .map((d, i) => ({ id: `own-${i}-${Date.now().toString(36)}`, name: String(d.name ?? "My deck").slice(0, 24), cards: repairDeck(d.cards, CARDS), own: true }));
    this.chosen = Math.max(0, Math.min(this.all().length - 1, Number(load("chosen")) || 0));
  }
  saveSettings() {
    save("settings", this.settings);
  }
  saveDecks() {
    save("decks", this.decks.map(({ name, cards }) => ({ name, cards })));
    save("chosen", this.chosen);
  }
  all() {
    return [...READY_DECKS, ...this.decks];
  }
  current() {
    return this.all()[this.chosen] ?? READY_DECKS[0];
  }
  choose(i) {
    this.chosen = i;
    this.saveDecks();
  }
  problems(deck) {
    return deckProblems(deck.cards, CARDS);
  }
  addDeck(name, cards) {
    if (this.decks.length >= MAX_DECKS) return null;
    const deck = { id: `own-${Date.now().toString(36)}`, name: name.slice(0, 24), cards: repairDeck(cards, CARDS), own: true };
    this.decks.push(deck);
    this.saveDecks();
    return deck;
  }
  removeDeck(deck) {
    const i = this.decks.indexOf(deck);
    if (i < 0) return;
    this.decks.splice(i, 1);
    this.chosen = 0;
    this.saveDecks();
  }
}
export const keyName = (code) =>
  ({ Minus: "-", Equal: "=", Space: "Space", Escape: "Esc", ArrowLeft: "←", ArrowRight: "→" })[code] ?? code.replace(/^(Digit|Key|Numpad)/, "");
