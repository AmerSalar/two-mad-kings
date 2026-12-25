// crowd: with more units than this on the field, all of them get the simple models
export const QUALITY = Object.freeze({
  low: { shadows: 0, pixelRatio: 0.8, grass: 900, particles: 500, detail: "low", crowd: 0, haze: true },
  medium: { shadows: 1536, pixelRatio: 1, grass: 2600, particles: 1100, detail: "high", crowd: 160, haze: true },
  high: { shadows: 2560, pixelRatio: 1.5, grass: 5200, particles: 2000, detail: "high", crowd: 240, haze: true },
});
export const AUTO_SCALE = Object.freeze({
  targetMs: 16.9, // slower than this goes one step down
  sampleFrames: 45,
  // What the game gives up to hold 60 fps, in this order: first what the eye misses least.
  //   scale: drawing resolution   simple: simple troop models   shadows: size of the shadow map, 0 = none
  steps: [
    { scale: 1, simple: false, shadows: 1 },
    { scale: 1, simple: true, shadows: 1 },
    { scale: 0.9, simple: true, shadows: 1 },
    { scale: 0.8, simple: true, shadows: 0.67 },
    { scale: 0.7, simple: true, shadows: 0.67 },
    { scale: 0.7, simple: true, shadows: 0 },
    { scale: 0.6, simple: true, shadows: 0 },
    { scale: 0.5, simple: true, shadows: 0 },
  ],
});
