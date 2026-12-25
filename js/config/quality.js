export const QUALITY = Object.freeze({
  low: { shadows: 0, pixelRatio: 0.8, grass: 900, particles: 500, detail: "low", haze: true },
  medium: { shadows: 1536, pixelRatio: 1, grass: 2600, particles: 1100, detail: "high", haze: true },
  high: { shadows: 2560, pixelRatio: 1.5, grass: 5200, particles: 2000, detail: "high", haze: true },
});
export const AUTO_SCALE = Object.freeze({
  targetMs: 16.9, // slower than this lowers the resolution
  relaxedMs: 13.5, // GPU time estimate under which it may rise again
  min: 0.55,
  step: 0.1,
  sampleFrames: 45,
});
