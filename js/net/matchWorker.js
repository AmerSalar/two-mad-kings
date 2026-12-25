// Runs the match away from the page, so it keeps going when the host's tab is in the background.
import { SIM } from "../config/sim.js";
import { MatchServer } from "./server.js";

let server = null;
let timer = 0;

function start(options) {
  clearInterval(timer);
  server = new MatchServer({
    ...options,
    send: (side, msg) => postMessage({ side, msg }),
    sendSnapshot: (side, snap) => postMessage({ side, snap }, [snap]),
  });
  server.sync(0);
  server.sync(1);
  const tickMs = 1000 / SIM.tickRate;
  let due = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    if (now - due > 1000) due = now - tickMs; // the computer slept: do not race to catch up
    while (now >= due) {
      due += tickMs;
      server.step();
    }
  }, 10);
}

onmessage = ({ data }) => {
  try {
    if (data.type === "start") start(data.options);
    else if (!server) return;
    else if (data.type === "cmd") server.receive(data.side, data.cmd);
    else if (data.type === "pause") server.pause(data.on);
    else if (data.type === "sync") server.sync(data.side);
    else if (data.type === "delay") server.setDelay(data.side, data.ticks);
    else if (data.type === "stop") clearInterval(timer);
  } catch (e) {
    postMessage({ error: String(e?.message ?? e) });
  }
};
