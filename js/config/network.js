// Everything about the connection. To support strict networks, add a TURN relay:
//   { urls: "turn:turn.example.com:3478", username: "user", credential: "secret" }
export const NETWORK = Object.freeze({
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
  broker: {}, // options for a private PeerJS broker: { host, port, path, secure }
  roomPrefix: "two-mad-kings-v1-",
  codeAlphabet: "ABCDEFGHJKMNPQRSTUVWXYZ23456789", // no I, L, O, 0 or 1
  codeLength: 6,
  protocol: 2,
  snapshotHz: 10,
  interpolationMs: 150,
  unitsPerPacket: 90, // keeps each packet below a typical MTU
  commandsPerSecond: 12,
  commandBurst: 24,
  maxMessageBytes: 4096, // largest message the host accepts from the guest
  reconnectSeconds: 60,
  connectTimeoutMs: 15000,
  heartbeatMs: 1000,
  silenceMs: 6000, // no messages for this long counts as a dropped connection
});
