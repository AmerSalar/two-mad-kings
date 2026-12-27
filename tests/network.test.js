import test from "node:test";
import assert from "node:assert/strict";
import { NETWORK } from "../js/config/network.js";
import { CASTLE } from "../js/config/castle.js";
import { cleanRules } from "../js/config/matchRules.js";
import { DATA_VERSION, deckOf } from "../js/data/decks.js";
import { MatchServer } from "../js/net/server.js";
import { ClientView } from "../js/net/view.js";
import { GuestSession, HostSession } from "../js/net/session.js";
import { cleanCode, cleanCommand, cleanName, decodeSnapshot, encodeSnapshot, parse } from "../js/net/protocol.js";
import { CARDS, KINGS, READY_DECKS, put } from "./helpers.js";

const V = NETWORK.protocol;
const place = (seq, card, lane, tile) => ({ v: V, seq, type: "place", card, lane, tile });
function server(decks = [KINGS, KINGS]) {
  const out = [[], []];
  const snaps = [[], []];
  const s = new MatchServer({ seed: 4, decks, send: (i, m) => out[i].push(JSON.parse(JSON.stringify(m))), sendSnapshot: (i, b) => snaps[i].push(b) });
  return { s, out, snaps, rows: (i) => out[i].flatMap((m) => m.e ?? []) };
}

test("commands work, and bad ones change nothing", () => {
  const { s, rows } = server();
  const junk = [null, 1, "x", [], {}, { v: 9 }, place(0, "archer", 0, 0), place(1.5, "archer", 0, 0), place(1, "archer", "0", 0),
    place(1, "archer", 99, 0), place(1, "archer", 0, NaN), place(1, "__proto__", 0, 0), place(1, "constructor", 0, 0),
    place(1, { toString: 1 }, 0, 0), { ...place(1, "archer", 0, 0), type: "win" }];
  for (const j of junk) for (const side of [0, 1]) s.receive(side, j);
  for (let i = 0; i < 5; i++) s.step();
  assert.equal(s.match.units.size, 0);
  s.receive(1, place(1, "farmer", 0, -2));
  s.step();
  assert.equal(s.match.farmers[1].length, 1);
  assert.ok(rows(1).some((r) => r[0] === "ok" && r[1] === 1));
});

test("repeated and out-of-order commands are ignored", () => {
  const { s } = server();
  s.match.players[1].wheat = 1e5;
  s.receive(1, place(5, "farmer", 0, -2));
  s.receive(1, place(5, "farmer", 1, -2));
  s.receive(1, place(3, "archer", 1, 2));
  s.step();
  assert.equal(s.match.units.size, 1);
});

test("a flood of commands is limited", () => {
  const { s, rows } = server();
  for (let i = 1; i < 500; i++) s.receive(1, place(i, "archer", 0, 0));
  assert.ok(s.queue.length <= NETWORK.commandBurst);
  assert.ok(rows(1).some((r) => r[0] === "no" && r[2] === "rate"));
});

test("a player cannot use the other side's units, deck or wheat", () => {
  const { s, rows } = server([KINGS, READY_DECKS[3].cards]);
  s.match.players[0].wheat = 1e5;
  s.receive(1, place(1, "ironclad", 0, 13)); // only in the host's deck
  s.receive(1, place(2, "runner", 0, 13)); // cannot afford it
  put(s.match, 0, "archer", 0, 3);
  s.receive(1, { v: V, seq: 3, type: "shovel", lane: 0, tile: 3 });
  s.step();
  assert.deepEqual(rows(1).filter((r) => r[0] === "no").map((r) => r[2]), ["card", "wheat", "empty"]);
});

test("LOCKED host authority: hidden information never reaches the other player", () => {
  const { s, out } = server([KINGS, READY_DECKS[2].cards]);
  s.match.players[0].wheat = 777123;
  s.receive(0, place(1, "farmer", 0, -2));
  s.receive(0, place(2, "ironclad", 0, 13));
  for (let i = 0; i < 260; i++) s.step();
  s.sync(1);
  const text = JSON.stringify(out[1]);
  assert.ok(!/7769|7771|7770/.test(text), "opponent's wheat leaked");
  const mine = new Set(READY_DECKS[2].cards);
  for (const id of KINGS) if (!mine.has(id)) assert.ok(!text.includes(id), `${id} leaked`);
  assert.equal(out[1].flatMap((m) => m.e ?? []).filter((r) => r[0] === "h").length, 0, "opponent's harvests leaked");
  const purses = out[1].flatMap((m) => m.e ?? []).filter((r) => r[0] === "w");
  assert.ok(purses.every((r) => r[1] <= CARDS.farmer.cost && r[2].length === 0));
});

test("snapshots survive a round trip and reject nonsense", () => {
  const rows = [{ id: 7, x: 12.345, hp: 299.2, shield: 40, flags: 17 }];
  const d = decodeSnapshot(encodeSnapshot(123, 5, rows));
  assert.equal(d.tick, 123);
  assert.ok(Math.abs(d.rows[0].x - 12.345) < 0.001);
  assert.deepEqual([d.rows[0].hp, d.rows[0].flags], [300, 17]);
  for (const bad of [null, "x", new ArrayBuffer(3), new ArrayBuffer(11), new Uint8Array(20).buffer]) assert.equal(decodeSnapshot(bad), null);
});

test("the client view matches the server, before and after a resync", () => {
  const s = new MatchServer({
    seed: 8, decks: [KINGS, KINGS], bot: { side: 1, level: "hard", style: "rush" },
    send: (i, m) => i === 0 && v.apply(JSON.parse(JSON.stringify(m))), sendSnapshot: (i, b) => i === 0 && v.applySnapshot(b),
  });
  let ms = 0;
  const v = new ClientView({ side: 0, deck: KINGS, now: () => ms });
  s.sync(0);
  const same = () => {
    assert.deepEqual([...v.units.keys()].sort(), [...s.match.units.keys()].sort());
    for (const u of s.match.units.values()) {
      const c = v.units.get(u.id);
      assert.ok(Math.abs(c.x1 - u.x) < 0.01 && c.lane === u.lane && c.side === u.side && c.card === u.card, u.card.id);
    }
    assert.deepEqual(v.castles, s.match.players.map((p) => Math.ceil(p.castle)));
  };
  for (let i = 0; i < 3600; i++) {
    ms += 50;
    s.step();
  }
  same();
  assert.ok(Math.abs(v.serverTick() - s.match.tick) < 2);
  s.sync(0);
  same();
});

test("the client view ignores malformed messages", () => {
  const v = new ClientView({ side: 1, deck: KINGS, now: () => 0 });
  const bad = [null, {}, { k: "ev" }, { k: "ev", t: 1, e: "x" }, { k: "ev", t: 1, e: [null, 5, [], ["s"], ["s", 1, 5, 0], ["d", 9], ["p", 1], ["w", -1, 0],
    ["w", 5, "x"], ["c", 3, 5], ["zz"], ["B", 1], ["s", 1, 0, 0, 77, 0, 0, 1, 1, 1], ["u", 1, "constructor"]] }, { k: "sync", t: 1 }, { k: "sync", t: 1, units: [1, []], castles: ["a"] }];
  for (const b of bad) v.apply(b);
  assert.equal(v.units.size, 0);
  assert.deepEqual(v.castles, [CASTLE.hp, CASTLE.hp]);
});

test("text checks: messages, names, codes", () => {
  assert.equal(parse("{"), null);
  assert.equal(parse("[]"), null);
  assert.equal(parse(JSON.stringify({ k: "a", x: "y".repeat(5000) })), null);
  assert.equal(cleanName("  \u202eBob\u0000 the very long named king of everything").length, 18);
  assert.equal(cleanName(null), "A Mad King");
  assert.equal(cleanCode(" ab-c0o1 23x"), "ABC23X");
  assert.equal(cleanCommand({ ...place(1, "archer", 0, 0), extra: 1 }).extra, undefined);
});

// ---- whole sessions over a fake connection ----
function pipe() {
  const make = () => ({ onText: null, onBinary: null, onClose: null, closed: false });
  const a = make();
  const b = make();
  for (const [x, y] of [[a, b], [b, a]]) {
    x.send = (t) => { if (x.closed) throw new Error("closed"); setImmediate(() => !y.closed && y.onText?.(t)); };
    x.sendBinary = (t) => setImmediate(() => !y.closed && y.onBinary?.(t));
    x.close = () => { for (const l of [x, y]) if (!l.closed) { l.closed = true; l.onClose?.(); } };
  }
  return [a, b];
}
/** Stands in for the browser's worker. */
function fakeWorker() {
  const w = { onmessage: null, server: null, terminate() { w.dead = true; } };
  w.postMessage = (m) => {
    if (m.type === "start") {
      w.server = new MatchServer({ ...m.options, send: (side, msg) => w.onmessage?.({ data: { side, msg } }), sendSnapshot: (side, snap) => w.onmessage?.({ data: { side, snap } }) });
      w.server.sync(0);
      w.server.sync(1);
    } else if (m.type === "cmd") w.server.receive(m.side, m.cmd);
    else if (m.type === "pause") w.server.pause(m.on);
    else if (m.type === "sync") w.server.sync(m.side);
    else if (m.type === "delay") w.server.setDelay(m.side, m.ticks);
  };
  return w;
}
const soon = (ms = 50) => new Promise((r) => setTimeout(r, ms));
/** Waits for a condition. A fixed pause is not enough on a busy computer. */
const until = async (ok, ms = 4000) => {
  for (const end = performance.now() + ms; !ok(); await soon(5)) if (performance.now() > end) throw new Error(`timed out waiting for ${ok}`);
};
function room() {
  const workers = [];
  const host = new HostSession({ name: "Ann", makeWorker: () => (workers.push(fakeWorker()), workers.at(-1)) });
  const log = { host: [], guest: [] };
  const links = [];
  const connect = async () => {
    const [h, g] = pipe();
    links.push(g);
    host.accept(h);
    return g;
  };
  const guest = new GuestSession({ name: "Bob", connect });
  for (const [n, s] of [["host", host], ["guest", guest]]) {
    for (const e of ["joined", "lobby", "start", "pause", "left", "ended", "message", "emote"]) s.on(e, (...a) => log[n].push([e, ...a]));
  }
  return { host, guest, log, links, connect, workers, has: (n, e) => log[n].some((x) => x[0] === e) };
}

test("host and guest: join, ready, play, reconnect, finish, rematch", async () => {
  const { host, guest, log, links, workers, has } = room();
  try {
    await guest.join();
    await until(() => guest.peerName);
    assert.equal(host.peerName, "Bob");
    assert.equal(guest.peerName, "Ann");
    host.setRules({ deck: "royal-guard" });
    await until(() => guest.rulesNo === 2);
    guest.setReady(true);
    host.setReady(true);
    await until(() => host.playing && guest.playing);
    const royal = READY_DECKS.find((d) => d.id === "royal-guard").cards;
    for (const n of ["host", "guest"]) assert.deepEqual(log[n].find((x) => x[0] === "start")[1].deck, royal);
    assert.deepEqual(workers[0].server.match.players.map((p) => [...p.deck]), [royal, royal], "both play the host's deck");
    assert.equal(log.guest.find((x) => x[0] === "start")[1].side, 1);
    guest.command(place(1, "farmer", 0, -2));
    host.command(place(1, "farmer", 0, -2));
    const srv = workers[0].server;
    await until(() => srv.queue.length === 2);
    for (let i = 0; i < 8; i++) srv.step();
    assert.deepEqual(srv.match.farmers.map((f) => f.length), [1, 1]);
    // the connection drops, and the guest comes back
    links[0].close();
    assert.equal(srv.paused, true);
    await until(() => !srv.paused); // resumes after the guest returns
    await until(() => log.guest.filter((x) => x[0] === "message" && x[1].k === "sync").length >= 2); // full resync
    // finish and play again
    srv.match.hitCastle(1, 1e6);
    srv.step();
    await until(() => !host.playing && !guest.playing);
    guest.setReady(true);
    host.setReady(true);
    await until(() => host.playing && workers.length === 2);
    host.close();
    await until(() => has("guest", "ended"));
    assert.deepEqual(log.guest.at(-1), ["ended", "hostLeft"]);
  } finally {
    host.close();
    guest.close();
  }
});

test("a guest who reloads the page comes back into the match", async () => {
  const { host, guest, log, workers, connect } = room();
  let again = null;
  try {
    await guest.join();
    await until(() => host.peerName === "Bob");
    assert.equal(guest.ticket(), null, "no ticket outside a match");
    guest.setReady(true);
    host.setReady(true);
    await until(() => guest.playing);
    const srv = workers[0].server;
    guest.command(place(7, "farmer", 0, -2));
    await until(() => srv.lastSeq[1] === 7);
    srv.step();
    const resume = JSON.parse(JSON.stringify(guest.ticket()));
    guest.away();
    await until(() => srv.paused);
    again = new GuestSession({ name: "Bob", connect, resume });
    const got = [];
    for (const e of ["start", "message", "ended"]) again.on(e, (x) => got.push([e, x]));
    await again.join();
    await until(() => got.some((x) => x[1]?.k === "sync"));
    assert.deepEqual(got[0], ["start", { side: 1, deck: deckOf(cleanRules(null)).cards, rules: cleanRules(null) }]);
    assert.equal(got.find((x) => x[1]?.k === "sync")[1].seq, 7, "commands count on from the last one");
    assert.equal(srv.paused, false);
    assert.ok(host.playing && !log.host.some((x) => x[0] === "left"));
    // the same ticket is worthless once the seat is free again
    again.close();
    await until(() => !host.playing);
    const late = new GuestSession({ name: "Bob", connect, resume });
    try {
      await late.join();
      await until(() => host.peerName === "Bob" && late.token !== resume.token);
      assert.equal(late.playing, false);
    } finally {
      late.close();
    }
  } finally {
    host.close();
    guest.close();
    again?.close();
  }
});

test("a third player and a different card version are refused", async () => {
  const { host, guest, connect } = room();
  const third = new GuestSession({ name: "Eve", connect });
  let why = null;
  third.on("ended", (r) => (why = r));
  try {
    await guest.join();
    await soon();
    await third.join();
    await soon();
    assert.equal(why, "full");
    assert.equal(host.peerName, "Bob");
    const link = await connect();
    const got = [];
    link.onText = (t) => got.push(JSON.parse(t));
    link.send(JSON.stringify({ k: "hello", v: V, cards: DATA_VERSION + "x", name: "Old" }));
    await soon();
    assert.equal(got[0].reason, "version");
  } finally {
    host.close();
    guest.close();
    third.close();
  }
});

test("garbage from a peer cannot crash the host", async () => {
  const { host, guest, links, workers } = room();
  try {
    await guest.join();
    await soon();
    guest.setReady(true);
    host.setReady(true);
    await soon();
    for (const t of ["", "null", "{}", '{"k":5}', '{"k":"cmd"}', '{"k":"cmd","c":[1]}', '{"k":"ready","deck":{"length":13}}', '{"k":"emote","id":"__proto__"}', '{"k":"pong","at":"x"}', "x".repeat(9999)]) links[0].send(t);
    links[0].send(new ArrayBuffer(8));
    await soon();
    workers[0].server.step();
    assert.ok(host.playing);
  } finally {
    host.close();
    guest.close();
  }
});

test("the host's match rules reach the guest, the match and a guest who reloads", async () => {
  const { host, guest, log, workers, connect } = room();
  const rules = { lanes: 4, farmCols: 3, doubleWheat: true, mode: "frailCastles", deck: "iron-wall" };
  let again = null;
  try {
    await guest.join();
    await until(() => guest.rulesNo === 1);
    guest.setReady(true);
    await until(() => host.ready[1]);
    host.setRules({ ...rules, lanes: 5 });
    assert.equal(host.rules.lanes, 8, "only the allowed sizes");
    host.setRules(rules);
    assert.deepEqual(host.ready, [false, false], "new rules: both must agree again");
    guest.setReady(true); // pressed before the news arrived
    host.setReady(true);
    await until(() => guest.rulesNo === host.rulesNo);
    await soon();
    assert.equal(host.playing, false, "nobody is ready for rules they have not seen");
    assert.deepEqual(log.guest.findLast((x) => x[0] === "lobby")[1].rules, rules);
    guest.setReady(true);
    await until(() => guest.playing);
    for (const n of ["host", "guest"]) assert.deepEqual(log[n].find((x) => x[0] === "start")[1].rules, rules);
    const m = workers[0].server.match;
    assert.deepEqual([m.lanes, m.farmCols, m.players[1].castle, m.tune.wheat], [4, 3, 1, 2]);
    host.setRules({ lanes: 8 });
    assert.equal(host.rules.lanes, 4, "fixed during a match");
    const resume = guest.ticket();
    guest.away();
    await until(() => workers[0].server.paused);
    again = new GuestSession({ name: "Bob", connect, resume });
    let got = null;
    again.on("start", (x) => (got = x.rules));
    await again.join();
    await until(() => got);
    assert.deepEqual(got, rules);
  } finally {
    host.close();
    guest.close();
    again?.close();
  }
});

test("the client view follows the match rules", () => {
  const rules = cleanRules({ lanes: 6, farmCols: 3, mode: "frailCastles" });
  const s = new MatchServer({
    seed: 3, decks: [KINGS, KINGS], rules, bot: [{ side: 0, level: "hard" }, { side: 1, level: "hard" }],
    send: (i, m) => i === 1 && v.apply(JSON.parse(JSON.stringify(m))), sendSnapshot: (i, b) => i === 1 && v.applySnapshot(b),
  });
  const v = new ClientView({ side: 1, deck: KINGS, rules, now: () => s.match.tick * 50 });
  s.sync(1);
  assert.deepEqual(v.castles, [1, 1]);
  for (let i = 0; i < 2400; i++) s.step();
  assert.ok(s.match.units.size > 10);
  assert.deepEqual([...v.units.keys()].sort(), [...s.match.units.keys()].sort());
  v.applyRow(["s", 60000, 0, 0, 6, 0, 1, 10, 0, 0, 0, 0], 5);
  assert.equal(v.units.has(60000), false, "no units outside the lanes of this match");
});
