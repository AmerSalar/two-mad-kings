// Settings, kept in this browser. Works (without saving) if storage is blocked.
import { cleanRules } from "../config/matchRules.js";

const KEY = "two-mad-kings";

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
  /** Returns { code, token } once, if it is fresh and well formed. */
  take(maxAgeMs) {
    try {
      const t = JSON.parse(sessionStorage.getItem(`${KEY}:match`));
      sessionStorage.removeItem(`${KEY}:match`);
      const age = Date.now() - t?.at;
      return age >= 0 && age < maxAgeMs && typeof t.code === "string" && typeof t.token === "string" ? t : null;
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
  }
  saveSettings() {
    save("settings", this.settings);
  }
}
export const keyName = (code) =>
  ({ Minus: "-", Equal: "=", Space: "Space", Escape: "Esc", ArrowLeft: "←", ArrowRight: "→" })[code] ?? code.replace(/^(Digit|Key|Numpad)/, "");
