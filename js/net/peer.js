// Real connections through PeerJS (WebRTC). Each connection has two channels:
//   reliable    commands, events and results, always in order
//   snapshots   unit positions; lost packets are simply skipped
import { NETWORK } from "../config/network.js";

const PEERJS = "https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js";
let loading = null;

function loadPeerJS() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = PEERJS;
    s.onload = () => resolve(globalThis.Peer);
    s.onerror = () => {
      loading = null;
      reject(new NetError("offline"));
    };
    document.head.append(s);
  });
  return loading;
}

export class NetError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
export const NET_TEXT = {
  offline: "Could not reach the internet. Check your connection and try again.",
  code: "No room has that code. Check it with your friend, and make sure their game is still open.",
  full: "That room already has two kings in it.",
  version: "You and the host have different versions of the game. Both of you should reload the page.",
  blocked: "Your networks could not connect directly. Try another network, such as a phone hotspot. (The README explains how to add a TURN relay.)",
  broker: "The matchmaking service is not answering. Wait a moment and try again.",
  lost: "The connection was lost.",
  expired: "You were away for too long, so the match is over.",
  hostLeft: "The host has left, so the match is over.",
};

const makePeer = async (id) => {
  const Peer = await loadPeerJS();
  const options = { ...NETWORK.broker, config: { iceServers: NETWORK.iceServers }, debug: 0 };
  return id ? new Peer(id, options) : new Peer(options);
};

function wrap(conn) {
  const link = { onText: null, onBinary: null, onClose: null, closed: false };
  const early = [];
  const pc = conn.peerConnection;
  const fast = pc.createDataChannel("snapshots", { negotiated: true, id: 200, ordered: false, maxRetransmits: 0 });
  fast.binaryType = "arraybuffer";
  fast.onmessage = (e) => e.data instanceof ArrayBuffer && link.onBinary?.(e.data);
  link.send = (text) => conn.send(text);
  link.sendBinary = (buffer) => {
    // When the line is slow, old positions are worthless: skip rather than queue.
    if (fast.readyState === "open" && fast.bufferedAmount < 60000) fast.send(buffer);
  };
  const closed = () => {
    if (link.closed) return;
    link.closed = true;
    link.onClose?.();
  };
  link.close = () => {
    conn.close();
    closed();
  };
  conn.on("data", (d) => typeof d === "string" && (link.onText ? link.onText(d) : early.length < 20 && early.push(d)));
  conn.on("close", closed);
  conn.on("error", closed);
  pc.addEventListener("connectionstatechange", () => {
    if (pc.connectionState === "failed" || pc.connectionState === "closed") link.close();
  });
  queueMicrotask(() => early.splice(0).forEach((d) => link.onText?.(d)));
  return link;
}

const randomCode = () => {
  const n = crypto.getRandomValues(new Uint32Array(NETWORK.codeLength));
  return [...n].map((x) => NETWORK.codeAlphabet[x % NETWORK.codeAlphabet.length]).join("");
};

/** Opens a room. Resolves with { code, close } and calls onLink(link) for each connection. */
export async function openRoom(onLink, attempt = 0) {
  const code = randomCode();
  const peer = await makePeer(NETWORK.roomPrefix + code);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail("broker"), NETWORK.connectTimeoutMs);
    let open = false;
    const fail = (why) => {
      clearTimeout(timer);
      peer.destroy();
      reject(new NetError(why));
    };
    peer.on("open", () => {
      open = true;
      clearTimeout(timer);
      resolve({ code, close: () => peer.destroy() });
    });
    peer.on("connection", (conn) => conn.on("open", () => onLink(wrap(conn))));
    // The room must stay findable, so that a dropped guest can come back.
    peer.on("disconnected", () => open && !peer.destroyed && setTimeout(() => !peer.destroyed && peer.reconnect(), 1500));
    peer.on("error", (e) => {
      if (open) return;
      if (e.type === "unavailable-id" && attempt < 4) {
        clearTimeout(timer);
        peer.destroy();
        openRoom(onLink, attempt + 1).then(resolve, reject);
      } else fail(e.type === "network" || e.type === "server-error" ? "broker" : "offline");
    });
  });
}

/** Connects to a room. Resolves with a link, or rejects with a NetError. */
export async function joinRoom(code) {
  const peer = await makePeer();
  return new Promise((resolve, reject) => {
    let found = false;
    const timer = setTimeout(() => fail(found ? "blocked" : "broker"), NETWORK.connectTimeoutMs);
    const fail = (why) => {
      clearTimeout(timer);
      peer.destroy();
      reject(new NetError(why));
    };
    peer.on("open", () => {
      found = true;
      const conn = peer.connect(NETWORK.roomPrefix + code, { reliable: true, serialization: "raw" });
      conn.on("open", () => {
        clearTimeout(timer);
        const link = wrap(conn);
        const close = link.close;
        link.close = () => {
          close();
          peer.destroy();
        };
        resolve(link);
      });
      conn.on("error", () => fail("blocked"));
    });
    peer.on("error", (e) => {
      if (e.type === "peer-unavailable") fail("code");
      else if (e.type === "network" || e.type === "server-error" || e.type === "socket-error") fail("broker");
      else if (e.type === "webrtc" || e.type === "browser-incompatible") fail("blocked");
    });
  });
}
