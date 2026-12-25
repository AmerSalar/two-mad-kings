// Hidden performance test: add ?bench=1 to the address. It draws the stress case from the design
// (400 troops, 150 shots in the air and constant effects) and shows live measurements.
// Options: &quality=low|medium|high  &troops=400  &shots=150
import { MAP } from "./config/map.js";
import { CARD_LIST, CARD_INDEX } from "./data/cards.js";
import { READY_DECKS } from "./data/decks.js";
import { AMMO } from "./net/protocol.js";
import { ClientView } from "./net/view.js";
import { h } from "./ui/dom.js";

export function startBench(app, query) {
  const r = app.renderer;
  const troops = Math.min(2000, Number(query.get("troops")) || 400);
  const shots = Math.min(700, Number(query.get("shots")) || 150);
  const q = query.get("quality");
  if (q) app.store.settings.quality = q;
  app.store.settings.autoScale = query.get("auto") === "1";
  r.setQuality(app.store.settings.quality);
  let ms = 0;
  const view = new ClientView({ side: 0, deck: READY_DECKS[0].cards, delayMs: 0, now: () => ms });
  r.setView(view);
  const offence = CARD_LIST.filter((c) => c.category === "offence");
  const defence = CARD_LIST.filter((c) => c.category === "defence" && !c.tags.includes("instant"));
  const list = [];
  let id = 1;
  for (let i = 0; i < troops; i++) {
    const attack = i % 3 !== 0;
    const side = i % 2;
    const card = attack ? offence[i % offence.length] : defence[i % defence.length];
    const lane = i % MAP.lanes;
    // packed into the part of the field that the camera shows, which is the worst case
    const x = attack ? 8.5 + ((i * 7.31) % 15) : side ? 23.5 - (i % 8) : 8.5 + (i % 8);
    list.push(["s", id++, side, CARD_INDEX.get(card.id), lane, attack ? 99 : side ? 32 - Math.ceil(x) : Math.floor(x), x, card.hp * (0.3 + (i % 7) / 10), 0, attack ? (i % 4 ? 1 : 2) : 0, 0, 30]);
  }
  view.apply({ k: "sync", t: 0, units: list, castles: [5000, 3000] });
  r.x = r.goalX = 0;
  const gl = r.gl.getContext();
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpuName = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  const box = h("pre", { class: "bench" });
  app.root.append(box);
  const log = { frame: [], cpu: [], gpu: [] };
  const waiting = [];
  let started = 0;
  let query_ = null;
  let shotId = 1;
  let next = 0;
  let shown = 0;
  let counted = 0;
  let counting = false;
  let visible = 0;
  const mid = (a, p = 0.5) => (a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0);
  const result = (globalThis.benchResult = {});
  return {
    before(dt) {
      ms += dt * 1000;
      const tick = ms / 50;
      for (const u of view.units.values()) {
        if (u.kind !== "offence" || u.state !== "walk") continue;
        // march to and fro inside the visible part of the field
        const dir = (u.dir ??= u.side ? -1 : 1);
        u.x0 = u.x1;
        u.x1 += u.card.speed * dt * dir;
        if (u.x1 > 23.5) u.x1 = 8.5;
        if (u.x1 < 8.5) u.x1 = 23.5;
        u.x0 = u.x1;
        u.t0 = u.t1 = tick;
      }
      while (r.effects.shots.size < shots) {
        const side = shotId % 2;
        const ammo = shotId % AMMO.length;
        const lob = ammo === 3 || ammo === 5;
        const x = side ? 22 : 10;
        view.applyRow(["p", shotId++, side, ammo, shotId % 8, shotId % 8, x + Math.random() * 4 - 2, lob ? (side ? 11 : 21) : null, lob ? 1.4 : 11, 0], tick);
      }
      if (ms > next) {
        next = ms + 400;
        view.applyRow(["B", "keg", 10 + Math.random() * 12, Math.floor(Math.random() * 8), 1.5], tick);
      }
      r.gl.shadowMap.autoUpdate = !(counting = shown && ms - counted > 1000); // one frame without redrawing shadows, to count what the camera sees
      started = performance.now();
      log.frame.push(dt * 1000);
      if (timer && waiting.length < 4) gl.beginQuery(timer.TIME_ELAPSED_EXT, (query_ = gl.createQuery()));
    },
    after() {
      if (counting) (visible = r.gl.info.render.triangles), (counted = ms);
      if (query_) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        waiting.push(query_);
        query_ = null;
      }
      log.cpu.push(performance.now() - started);
      while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const done = waiting.shift();
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) log.gpu.push(gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(done);
      }
      for (const a of Object.values(log)) if (a.length > 240) a.shift();
      if (counting || performance.now() - shown < 400) return;
      shown = performance.now();
      const mean = log.frame.reduce((a, b) => a + b, 0) / log.frame.length;
      Object.assign(result, {
        fps: 1000 / mean, frame: mid(log.frame), p95: mid(log.frame, 0.95), cpu: mid(log.cpu), gpu: mid(log.gpu), calls: r.gl.info.render.calls, triangles: visible, withShadows: r.gl.info.render.triangles,
        frames: log.frame.length, size: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`, gpuName, troops: view.units.size, shots: r.effects.shots.size,
      });
      box.textContent = [
        `fps            ${result.fps.toFixed(1)}`, `frame time     ${result.frame.toFixed(1)} ms (95%: ${result.p95.toFixed(1)} ms)`, `script         ${result.cpu.toFixed(2)} ms`,
        `graphics card  ${timer ? `${result.gpu.toFixed(2)} ms` : "not measurable here"}`, `draw calls     ${result.calls}`, `triangles      ${result.triangles.toLocaleString("en")} seen, ${result.withShadows.toLocaleString("en")} with the shadow pass`,
        `troops, shots  ${result.troops}, ${result.shots}`, `quality        ${app.store.settings.quality}, ${result.size}`, gpuName,
      ].join("\n");
    },
  };
}
