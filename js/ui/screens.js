// Every screen outside the match itself.
import { TAGLINE, TITLE, GAME_VERSION } from "../config/title.js";
import { MAP } from "../config/map.js";
import { DOUBLE_WHEAT, FARM_CHOICES, LANE_CHOICES, MODES, STANDARD, cleanRules, describeRules, isBanned, tuning } from "../config/matchRules.js";
import { NETWORK } from "../config/network.js";
import { CARDS, CARD_LIST } from "../data/cards.js";
import { READY_DECKS, deckOf } from "../data/decks.js";
import { cleanCode } from "../net/protocol.js";
import { NET_TEXT } from "../net/peer.js";
import { LEVELS } from "../ai/bot.js";
import { clock, h } from "./dom.js";
import { ICON, logo } from "./icons.js";
import { DEFAULT_KEYS, keyName } from "./store.js";

const btn = (text, onclick, cls = "") => h("button", { type: "button", class: `btn ${cls}`, onclick }, text);
const back = (app) => btn("Back", () => app.menu(), "quiet");
const panel = (title, cls, ...body) => h("section", { class: `panel ${cls}` }, h("h2", {}, title), ...body);

export function menu(app) {
  const item = (label, note, go, cls = "") => h("button", { type: "button", class: `menu-item ${cls}`, onclick: go }, h("b", {}, label), h("small", {}, note));
  return h("div", { class: "menu" },
    h("header", {}, h("h1", { "aria-label": TITLE }, logo()), h("p", { class: "tagline" }, TAGLINE)),
    h("nav", {},
      item("Host a match", "Get a code for a friend", () => app.host(), "main"),
      item("Join a match", "Enter a friend's code", () => app.join(), "main"),
      item("Practice", app.store.settings.taught ? "Fight a bot" : "Learn against a bot", () => app.show(practice(app))),
      item("Decks", `${READY_DECKS.length} decks to fight with`, () => app.show(decks(app))),
      item("Card library", `All ${CARD_LIST.length} cards`, () => app.show(library(app))),
      item("How to play", "The rules in two minutes", () => app.show(howTo(app))),
      item("Settings", "Sound, graphics, keys", () => app.show(settings(app)))),
    h("footer", {}, `Version ${GAME_VERSION}`));
}

const faces = (app, deck, tune = tuning(STANDARD)) => h("span", { class: "faces" }, deck.cards.filter((c) => CARDS[c].category !== "economy").map((c) => {
  const out = isBanned(CARDS[c], tune);
  return h("img", { src: app.portraits[c], alt: "", title: out ? `${CARDS[c].name}: banned in this mode` : CARDS[c].name, class: `${CARDS[c].category} ${out ? "banned" : ""}` });
}));
/** The deck for both players. With choose(id) all decks are shown to pick from, without it only the chosen one. */
function deckPicker(app, rules, choose = null) {
  const list = h("div", { class: "deck-list", ...(choose && { role: "radiogroup", "aria-label": "Choose a deck" }) });
  list.redraw = () => {
    const tune = tuning(rules());
    const now = deckOf(rules());
    const focus = list.contains(document.activeElement) ? document.activeElement.dataset.focus : null; // for the keyboard
    list.replaceChildren(...(choose ? READY_DECKS : [now]).map((d) => {
      const on = d === now;
      const out = d.cards.filter((c) => isBanned(CARDS[c], tune)).length;
      const body = [h("b", {}, d.name), faces(app, d, tune), h("small", {}, d.text), out > 0 && h("small", { class: "banned-note" }, `${out} of its cards ${out === 1 ? "is" : "are"} banned in this mode`)];
      if (!choose) return h("div", { class: "deck-pick on" }, body);
      return h("button", { type: "button", role: "radio", "aria-checked": String(on), "data-focus": d.id, class: `deck-pick ${on ? "on" : ""}`, onclick: () => !on && choose(d.id) }, body);
    }));
    if (focus) list.querySelector(`[data-focus="${focus}"]`)?.focus();
  };
  list.redraw();
  return list;
}
const nameField = (app) => h("label", { class: "field" }, "Your name", h("input", {
  type: "text", maxlength: "18", value: app.store.settings.name, placeholder: "A Mad King", autocomplete: "off",
  oninput: (e) => { app.store.settings.name = e.target.value.slice(0, 18); app.store.saveSettings(); },
}));

/** The match rules: lanes, wheat columns, 2x Wheat and one game mode. The choice is remembered for next time. */
function rulesPicker(app, onchange) {
  const store = app.store;
  const el = h("div", { class: "rules" });
  const set = (change) => {
    store.settings.rules = cleanRules({ ...store.settings.rules, ...change });
    store.saveSettings();
    app.sound.ui("click");
    draw();
    onchange?.(store.settings.rules);
  };
  const row = (label, key, choices) => {
    const now = store.settings.rules[key];
    return h("div", { class: "rule" }, h("span", {}, label), h("div", { class: "segments", role: "radiogroup", "aria-label": label },
      choices.map((n) => h("button", { type: "button", role: "radio", "aria-checked": String(n === now), class: n === now ? "on" : "", "data-focus": `${key}${n}`, onclick: () => n !== now && set({ [key]: n }) }, n))));
  };
  const draw = () => {
    const { mode: now, doubleWheat } = store.settings.rules;
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset.focus : null; // for the keyboard
    el.replaceChildren(
      h("div", { class: "rule-sizes" }, row("Lanes", "lanes", LANE_CHOICES), row("Wheat columns", "farmCols", FARM_CHOICES),
        btn("Standard rules", () => set({ ...STANDARD, deck: store.settings.rules.deck }), "small quiet")),
      h("div", { class: "modes" }, h("label", { class: "check" },
        h("input", { type: "checkbox", checked: doubleWheat, "data-focus": "double-wheat", onchange: (e) => set({ doubleWheat: e.target.checked }) }),
        h("span", {}, DOUBLE_WHEAT.name, h("small", {}, DOUBLE_WHEAT.text)))),
      h("div", { class: "modes", role: "radiogroup", "aria-label": "Game mode" }, [[null, { name: "No game mode", text: "The normal game" }], ...Object.entries(MODES)].map(([id, m]) => h("label", { class: "check" },
        h("input", { type: "radio", name: "game-mode", checked: id === now, "data-focus": `mode-${id}`, onchange: () => set({ mode: id }) }),
        h("span", {}, m.name, h("small", {}, m.text))))));
    if (focus) el.querySelector(`[data-focus="${focus}"]`)?.focus();
  };
  draw();
  el.set = set;
  return el;
}

export function practice(app) {
  let level = app.store.settings.taught ? "normal" : "easy";
  const levels = h("div", { class: "segments", role: "radiogroup", "aria-label": "Difficulty" });
  const lesson = h("input", { type: "checkbox", checked: !app.store.settings.taught });
  const draw = () => levels.replaceChildren(...Object.entries(LEVELS).map(([id, l]) => h("button", { type: "button", role: "radio", "aria-checked": String(id === level), class: id === level ? "on" : "", onclick: () => ((level = id), draw()) }, l.name)));
  draw();
  const go = btn("Start the battle", () => app.practice(level, lesson.checked), "main");
  const rules = rulesPicker(app, () => decks.redraw());
  const decks = deckPicker(app, () => app.store.settings.rules, (deck) => rules.set({ deck }));
  return panel("Practice", "wide", h("p", { class: "lead" }, "The bot pays the same costs plays the same deck and follows the same rules as you."), levels, h("label", { class: "check" }, lesson, "Guide me through my first match"), h("h3", {}, "Match rules"), rules, h("h3", {}, "Deck for both sides"), decks, h("div", { class: "actions" }, back(app), go));
}

/** Host and Join share this waiting room. room: { code, session, isHost } */
export function lobby(app, room) {
  const { session, isHost } = room;
  let ready = false;
  const status = h("p", { class: "status", role: "status" }, isHost ? "Waiting for your friend to join..." : "Connected.");
  const readyBtn = btn("Ready", () => {
    ready = !ready;
    session.setReady(ready);
    draw();
  }, "main");
  const mark = (who, on, side) => h("div", { class: `seat ${side}` }, h("b", {}, who), h("small", {}, on));
  const seats = h("div", { class: "seats" });
  // the host chooses the rules and the deck, the guest sees them
  const rules = isHost ? rulesPicker(app, (r) => (session.setRules(r), decks.redraw())) : h("p", { class: "rules-seen", role: "status" });
  const decks = deckPicker(app, () => session.rules ?? STANDARD, isHost ? (deck) => rules.set({ deck }) : null);
  let seen = null;
  let state = { me: false, other: false, present: !isHost };
  const draw = () => {
    readyBtn.textContent = ready ? "Not ready" : "Ready";
    readyBtn.disabled = !state.present;
    const me = mark(app.store.settings.name || "You", ready ? "Ready" : "Not ready yet", isHost ? "blue" : "red");
    const them = mark(session.peerName || (isHost ? "Empty seat" : "Host"), !state.present ? "Not here yet" : state.other ? "Ready" : "Not ready yet", isHost ? "red" : "blue");
    seats.replaceChildren(isHost ? me : them, h("span", {}, "against"), isHost ? them : me);
  };
  const el = panel(isHost ? "Your room" : "Joined room", "wide",
    isHost && h("div", { class: "code-box" }, h("span", {}, "Room code"), h("strong", { class: "code", "data-code": room.code }, room.code), btn("Copy", async (e) => {
      try { await navigator.clipboard.writeText(room.code); e.target.textContent = "Copied"; } catch { e.target.textContent = "Select and copy it"; }
      setTimeout(() => (e.target.textContent = "Copy"), 1500);
    }, "small")),
    isHost && h("p", { class: "lead" }, "Send this code to your friend. Your computer runs the match, so keep this page open."),
    seats, status, h("h3", {}, isHost ? "Match rules" : "Match rules, chosen by the host"), rules, h("h3", {}, isHost ? "Deck for both players" : "Deck for both players, chosen by the host"), decks, h("div", { class: "actions" }, btn("Leave", () => app.leave(), "quiet"), readyBtn));
  el.update = (s) => {
    state = { ...state, ...s };
    if (s.me !== undefined) ready = s.me;
    if (!isHost && s.rules) {
      const now = JSON.stringify(s.rules);
      if (seen && seen !== now) app.notice(JSON.parse(seen).deck !== s.rules.deck ? `The host chose another deck: ${deckOf(s.rules).name}` : "The host changed the match rules.");
      if (seen !== now) rules.replaceChildren(describeRules(s.rules)), decks.redraw();
      seen = now;
    }
    if (!state.present) ready = false;
    status.textContent = !state.present ? "Waiting for your friend to join..." : state.other && !ready ? "Your opponent is ready." : ready && !state.other ? "Waiting for your opponent to be ready..." : isHost ? "Choose the rules and the deck, then press Ready." : "Look at the rules and the deck, then press Ready.";
    draw();
  };
  el.update({});
  return el;
}

export function hostWait(app) {
  return panel("Host a match", "", nameField(app), h("p", { class: "lead" }, "You play Blue. You will get a code to send to a friend."), h("div", { class: "actions" }, back(app), btn("Open a room", () => app.openRoom(), "main")));
}
export function join(app, message = "") {
  const input = h("input", {
    type: "text", class: "code-input", maxlength: "12", autocomplete: "off", spellcheck: "false", placeholder: "ABC234", "aria-label": "Room code",
    oninput: (e) => { e.target.value = cleanCode(e.target.value); go.disabled = e.target.value.length !== NETWORK.codeLength; },
    onkeydown: (e) => e.key === "Enter" && !go.disabled && go.click(),
  });
  const go = btn("Join", () => app.joinRoom(input.value), "main");
  go.disabled = true;
  setTimeout(() => input.focus(), 50);
  return panel("Join a match", "", nameField(app), h("label", { class: "field" }, "Room code", input), message && h("p", { class: "error", role: "alert" }, message), h("p", { class: "lead" }, "You play Red. Ask the host for the 6-character code."), h("div", { class: "actions" }, back(app), go));
}
export function waiting(app, text) {
  return panel(text, "", h("div", { class: "spinner", "aria-hidden": "true" }), h("div", { class: "actions" }, btn("Cancel", () => app.leave(), "quiet")));
}
export function problem(app, code) {
  return panel("The match cannot go on", "", h("p", { class: "error", role: "alert" }, NET_TEXT[code] ?? NET_TEXT.lost), h("div", { class: "actions" }, btn("Main menu", () => app.leave(), "main")));
}

// ---- cards in detail ----
const SHOT_NAME = { straight: "Straight shot", lob: "Lobbed, goes over shields", melee: "Close combat" };
function facts(card) {
  const a = card.attack;
  const rows = [["Cost", `${card.cost} wheat`], ["Recharge", `${card.recharge} s`]];
  if (!card.abilities.some((x) => ["grenade", "spikes", "produce"].includes(x.type))) rows.push(["Health", card.hp.toLocaleString("en")]);
  if (a) {
    rows.push(["Damage", `${a.count ? `${a.count} × ` : ""}${a.damage.toLocaleString("en")}${a.lanes ? " per lane" : ""}`], ["Every", `${a.every} s`]);
    if (a.range) rows.push(["Range", `${a.range} ${a.range === 1 ? "tile" : "tiles"}`]);
    if (card.category === "defence") rows.push(["Attack", SHOT_NAME[a.shot]]);
    if (a.castle) rows.push(["Castle damage", `${a.castle}${a.castleEvery ? ` every ${a.castleEvery} s` : ""}`]);
  }
  if (card.speed) rows.push(["Speed", `${card.speed} tiles/s`]);
  const zone = card.category === "economy" ? "Farm tiles" : card.category === "offence" ? `Front ${MAP.offenceTiles} tiles` : card.tags.includes("ranger") ? "Defence tiles or castle wall" : "Defence tiles";
  rows.push(["Goes on", zone]);
  return h("dl", { class: "facts" }, rows.map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
}
function detail(app) {
  const stage = h("div", { class: "stand" });
  const box = h("div", { class: "detail-text" });
  const el = h("aside", { class: "detail" }, stage, box);
  el.show = (id) => {
    const c = CARDS[id];
    box.replaceChildren(h("h3", {}, c.name), h("em", { class: c.category }, c.category === "economy" ? "Economy" : c.category === "defence" ? "Defence" : "Offence"), h("p", {}, c.text), facts(c));
    app.renderer.showStand(id, stage);
  };
  return el;
}
const cardTile = (app, card, { onclick, onshow }) =>
  h("button", { type: "button", class: `tile-card ${card.category}`, onclick, onpointerenter: onshow, onfocus: onshow },
    h("img", { src: app.portraits[card.id], alt: "" }), h("b", {}, card.name), h("span", { class: "cost" }, card.cost));

export function library(app) {
  const side = detail(app);
  const section = (title, cat) => [h("h3", { class: cat }, title), h("div", { class: "card-grid" }, CARD_LIST.filter((c) => c.category === cat).map((c) => cardTile(app, c, { onclick: () => side.show(c.id), onshow: () => side.show(c.id) })))];
  setTimeout(() => side.isConnected && side.show(CARD_LIST[0].id));
  return panel("Card library", "full", h("div", { class: "split" }, h("div", { class: "scroll" }, section("Economy", "economy"), section("Defence", "defence"), section("Offence", "offence")), side), h("div", { class: "actions" }, back(app)));
}

export function decks(app) {
  const side = detail(app);
  const show = (id) => () => side.show(id);
  setTimeout(() => side.isConnected && side.show(READY_DECKS[0].cards[1]));
  return panel("Decks", "full", h("p", { class: "lead" }, "The host chooses one deck, and both players play it."),
    h("div", { class: "split" }, h("div", { class: "scroll" }, READY_DECKS.map((d) => h("article", { class: "deck" }, h("h3", {}, d.name), h("p", {}, d.text),
      h("div", { class: "my-cards" }, d.cards.map((id) => h("button", { type: "button", class: `mini ${CARDS[id].category}`, title: CARDS[id].name, "aria-label": CARDS[id].name, onclick: show(id), onpointerenter: show(id), onfocus: show(id) },
        h("img", { src: app.portraits[id], alt: "" }), h("span", { class: "cost" }, CARDS[id].cost))))))), side), h("div", { class: "actions" }, back(app)));
}

export function howTo(app) {
  const farmer = CARD_LIST.find((c) => c.category === "economy");
  const p = farmer.abilities.find((a) => a.type === "produce");
  const pic = (...ids) => h("div", { class: "pics" }, ids.map((id) => h("img", { src: app.portraits[id], alt: CARDS[id].name, title: CARDS[id].name })));
  const k = app.store.settings.keys;
  const step = (title, text, art) => h("article", {}, art, h("div", {}, h("h3", {}, title), h("p", {}, text)));
  return panel("How to play", "wide", h("div", { class: "scroll how" },
    step("Win by breaking the castle", `Two kings, ${MAP.lanes} lanes, or fewer if the host wants. Bring the enemy castle to 0 HP before yours falls.`, pic("battering-ram")),
    step("Grow wheat", `Farmers go behind your castle. Each one brings in ${p.amount} wheat every ${p.every} seconds by itself. You start with enough wheat for exactly one.`, pic("farmer")),
    step("Hold your lanes", `Defenders stand on your ${MAP.defenceTiles} defence tiles and never move. Rangers shoot forward along their lane. Shield Bearers hold attackers back.`, pic("archer", "shield-bearer")),
    step("Man the wall", "Any ranger can stand on the castle wall, one per lane. Nobody can kill them there, but they reach less of the lane.", pic("longbowman")),
    step("Attack", `Attackers go on your ${MAP.offenceTiles} front tiles and march at once. They fight whatever they meet, then hit the castle wall until they die or it falls.`, pic("militia", "ironclad")),
    step("Counter your enemy", "Lobbed stones go over shields. Caltrops wreck War Wagons. Tower Guards cannot be vaulted or climbed. The card library explains every card.", pic("slinger", "caltrop-engineer", "tower-guard")),
    step("Change the rules", `The host can choose ${LANE_CHOICES.join(", ")} lanes, ${FARM_CHOICES.join(", ")} wheat columns, ${DOUBLE_WHEAT.name}, one game mode, and the deck. Both players play the same deck. Game modes: ${Object.values(MODES).map((m) => m.name).join(", ")}. The cards are balanced for the standard rules.`, pic("standard-bearer")),
    h("article", { class: "keys" }, h("div", {}, h("h3", {}, "Controls"), h("dl", { class: "facts" }, [
      ["Pick a card", `Click it, or press ${keyName(k.slots[0])} to ${keyName(k.slots[11])}, and ${keyName(k.farmer)} for the Farmer`], ["Place it", "Click a lit tile, or drag the card there"], ["Place again", "Hold Shift while you click"], ["Cancel", "Right-click or Esc"],
      ["Shovel", `${keyName(k.shovel)}: removes one of your defenders, with no refund`], ["Look around", `${keyName(k.left)} and ${keyName(k.right)}, arrow keys, screen edges, drag, or the small map`], ["Zoom", "Mouse wheel"], ["Last alert", keyName(k.alert)], ["Your castle", keyName(k.home)],
    ].map(([a, b]) => [h("dt", {}, a), h("dd", {}, b)]))))), h("div", { class: "actions" }, back(app), btn("Try it against a bot", () => app.show(practice(app)), "main")));
}

export function settings(app, inMatch = false) {
  const s = app.store.settings;
  const set = (k, v) => { s[k] = v; app.store.saveSettings(); app.applySettings(k); };
  const range = (label, k) => h("label", { class: "row" }, h("span", {}, label), h("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(s[k]), oninput: (e) => set(k, Number(e.target.value)) }));
  const check = (label, k, note) => h("label", { class: "row" }, h("span", {}, label, note && h("small", {}, note)), h("input", { type: "checkbox", checked: s[k], onchange: (e) => set(k, e.target.checked) }));
  const keys = h("div", { class: "keylist" });
  let waitingFor = null;
  const bindings = () => [["Farmer", "farmer"], ...s.keys.slots.map((_, i) => [`Card ${i + 1}`, i]), ["Shovel", "shovel"], ["Last alert", "alert"], ["Your castle", "home"], ["Scroll left", "left"], ["Scroll right", "right"]];
  const get = (id) => (typeof id === "number" ? s.keys.slots[id] : s.keys[id]);
  const put = (id, code) => { if (typeof id === "number") s.keys.slots[id] = code; else s.keys[id] = code; };
  const draw = () => keys.replaceChildren(...bindings().map(([label, id]) => h("button", { type: "button", class: waitingFor === id ? "wait" : "", onclick: () => ((waitingFor = id), draw()) }, h("span", {}, label), h("kbd", {}, waitingFor === id ? "Press a key" : keyName(get(id))))));
  const onkey = (e) => {
    if (!keys.isConnected) return removeEventListener("keydown", onkey, true);
    if (waitingFor === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code !== "Escape") {
      // each key does one thing: a key already in use swaps places
      const other = bindings().find(([, id]) => get(id) === e.code);
      if (other) put(other[1], get(waitingFor));
      put(waitingFor, e.code);
      app.store.saveSettings();
      app.applySettings("keys");
    }
    waitingFor = null;
    draw();
  };
  addEventListener("keydown", onkey, true);
  draw();
  return panel("Settings", "wide", h("div", { class: "scroll settings" },
    h("div", {}, h("h3", {}, "Sound"), range("Effects", "sound"), range("Music", "music"), check("Mute emotes", "muteEmotes"),
      h("h3", {}, "Graphics"), h("label", { class: "row" }, h("span", {}, "Quality"), h("select", { onchange: (e) => set("quality", e.target.value) }, ["low", "medium", "high"].map((q) => h("option", { value: q, selected: q === s.quality }, q[0].toUpperCase() + q.slice(1))))),
      check("Keep it smooth", "autoScale", "Lowers the resolution when the game runs slowly"),
      h("h3", {}, "Comfort"), check("Scroll at screen edges", "edgeScroll"), check("Reduced motion", "reducedMotion", "No camera shake"), check("Team patterns", "patterns", "Red wears pale stripes, for colour-blind players")),
    h("div", {}, h("h3", {}, "Keys"), keys, btn("Reset keys", () => { s.keys = { ...DEFAULT_KEYS, slots: DEFAULT_KEYS.slots.slice() }; app.store.saveSettings(); app.applySettings("keys"); draw(); }, "small quiet"))),
  h("div", { class: "actions" }, inMatch ? btn("Done", () => app.matchMenu(true), "main") : back(app)));
}

export function matchMenu(app, { online }) {
  return panel(online ? "Match menu" : "Paused", "", online && h("p", { class: "lead" }, "The match goes on while this menu is open."),
    h("div", { class: "stack" }, btn("Back to the battle", () => app.closeMenu(), "main"), btn("Settings", () => app.overlay(settings(app, true))), btn(online ? "Give up and leave" : "Leave the battle", () => app.leave(), "danger")));
}

export function ending(app, { view, names, online, reason }) {
  const mine = view.side;
  const won = view.winner === mine;
  const title = view.winner === "draw" ? "Both castles have fallen" : won ? "Victory" : "Defeat";
  const rows = [["Wheat harvested", "wheat"], ["Wheat spent", "spent"], ["Troops placed", "placed"], ["Enemies defeated", "kills"], ["Troops lost", "lost"], ["Castle damage dealt", "castleDamage"]];
  const val = (i, k) => Math.round(Number(view.stats?.[i]?.[k]) || 0).toLocaleString("en");
  return h("section", { class: `panel ending ${view.winner === "draw" ? "draw" : won ? "won" : "lost"}` },
    h("div", { class: "end-title" }, h("h2", {}, title), h("small", {}, `${TITLE}, ${clock(view.duration)}`)),
    h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "blue" }, names[0]), h("th", {}), h("th", { scope: "col", class: "red" }, names[1]))),
      h("tbody", {}, rows.map(([label, k]) => h("tr", {}, h("td", {}, val(0, k)), h("th", { scope: "row" }, label), h("td", {}, val(1, k)))))),
    reason && h("p", { class: "error" }, reason),
    h("div", { class: "actions" }, btn("Main menu", () => app.leave(), "quiet"), btn(online ? "Rematch" : "Fight again", () => app.rematch(), "main")));
}
export function loading() {
  return h("div", { class: "loading" }, h("h1", { "aria-label": TITLE }, logo()), h("p", {}, "Raising the walls..."));
}
export { ICON };
export const netText = (code) => NET_TEXT[code] ?? NET_TEXT.lost;
