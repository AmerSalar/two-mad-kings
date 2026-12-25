// Every texture in the game is painted here by code.
import * as THREE from "three";
import { clamp, fbm, noise, smooth } from "./noise.js";

export const LAYER = Object.freeze({
  linen: 0, leather: 1, chain: 2, steel: 3, wood: 4, stone: 5, skin: 6, hair: 7,
  wool: 8, straw: 9, fur: 10, quilt: 11, iron: 12, roof: 13, plain: 14, brick: 15,
});
const SIZE = 128;

// Each painter returns brightness 0..1.4 at a pixel. Colour comes from the vertices.
const tri = (v) => Math.abs((((v % 1) + 1) % 1) * 2 - 1);
const wear = (x, y, s = 1) => 0.82 + 0.36 * fbm(x * 0.055 * s, y * 0.055 * s, 3);
const PAINT = {
  linen: (x, y) => wear(x, y) * (0.9 + 0.1 * ((x >> 1) + (y >> 1) & 1)) * (0.94 + 0.12 * noise(x * 0.7, y * 0.12)),
  leather: (x, y) => wear(x, y, 1.6) * (0.8 + 0.3 * noise(x * 0.35, y * 0.35)) * (y % 64 < 2 ? 0.6 : 1),
  chain: (x, y) => {
    const row = y >> 2;
    const cx = ((x + (row & 1) * 2) % 4) - 1.5;
    const cy = (y % 4) - 1.5;
    const ring = Math.hypot(cx, cy);
    return (ring > 0.9 && ring < 2 ? 1.12 : 0.42) * wear(x, y);
  },
  steel: (x, y) => 0.8 + 0.26 * fbm(x * 0.05, y * 0.05, 4) + 0.1 * noise(x * 0.9, y * 0.05) - (noise(x * 0.3, y * 0.03 + 7) > 0.86 ? 0.2 : 0),
  wood: (x, y) => {
    const plank = x >> 5;
    const grain = noise(x * 0.5 + plank * 13, y * 0.045) * 0.35 + noise(x * 1.4, y * 0.1) * 0.15;
    return (x % 32 < 2 ? 0.45 : 0.72 + grain) * (0.9 + 0.2 * noise(plank * 5.3, 3));
  },
  stone: (x, y) => {
    const h = 21.34;
    const row = Math.floor(y / h);
    const w = 32;
    const sx = x + (row % 2) * 16;
    const edge = Math.min(sx % w, w - (sx % w), y % h, h - (y % h));
    const block = noise(Math.floor(sx / w) * 3.7 + 1, row * 5.1 + 2);
    return (edge < 1.3 ? 0.52 : 0.78 + 0.28 * block) * (0.8 + 0.4 * fbm(x * 0.09, y * 0.09, 4));
  },
  skin: (x, y) => 0.94 + 0.12 * fbm(x * 0.05, y * 0.05, 3),
  hair: (x, y) => 0.6 + 0.6 * noise(x * 0.8, y * 0.06),
  wool: (x, y) => 0.8 + 0.3 * noise(x * 0.45, y * 0.45) + 0.12 * noise(x * 0.05, y * 0.05),
  straw: (x, y) => 0.55 + 0.75 * noise(x * 0.75, y * 0.05 + Math.sin(x) * 0.4),
  fur: (x, y) => 0.45 + 0.8 * noise(x * 0.5 + Math.sin(y * 0.2), y * 0.12),
  quilt: (x, y) => {
    const d = Math.min(tri((x + y) / 32), tri((x - y) / 32));
    return (0.62 + 0.42 * smooth(0, 0.45, d)) * wear(x, y);
  },
  iron: (x, y) => 0.72 + 0.4 * fbm(x * 0.12, y * 0.12, 4) - (noise(x * 0.2, y * 0.2) > 0.8 ? 0.15 : 0),
  roof: (x, y) => {
    const row = y >> 4;
    const e = (x + (row & 1) * 8) % 16;
    return ((y & 15) < 3 ? 0.5 : e < 1.5 ? 0.6 : 0.85 + 0.25 * noise(((x + (row & 1) * 8) >> 4) * 2.7, row * 3.1)) * wear(x, y);
  },
  plain: () => 1,
  brick: (x, y) => 0.8 + 0.35 * fbm(x * 0.16, y * 0.16, 4),
};

/** One layer per material, 128 px each. */
export function materialArray() {
  const layers = Object.keys(LAYER);
  const data = new Uint8Array(SIZE * SIZE * 4 * layers.length);
  let o = 0;
  for (const name of layers) {
    const paint = PAINT[name];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const v = clamp(paint(x, y) / 1.4) * 255;
        data[o++] = v;
        data[o++] = v;
        data[o++] = v;
        data[o++] = 255;
      }
    }
  }
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, layers.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}

export function canvasTexture(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Soft round puff with a noisy edge, for smoke, dust and fire. */
export const puffTexture = () =>
  canvasTexture(64, 64, (g) => {
    const img = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const d = Math.hypot(x - 31.5, y - 31.5) / 32;
        const a = clamp((1 - d) * 1.5 - fbm(x * 0.12, y * 0.12, 3) * 0.55);
        const o = (y * 64 + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 200 + 55 * noise(x * 0.15, y * 0.15);
        img.data[o + 3] = a * 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
