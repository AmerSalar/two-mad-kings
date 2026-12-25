// Small drawings for the interface and the title logo. The letters are drawn with a virtual
// broad-nib pen, the way medieval scribes wrote: each stroke is a line swept by a slanted nib.
import { TITLE } from "../config/title.js";
import { svg } from "./dom.js";

const GLYPHS = {
  T: [0.92, [[0, 0.16], [0.2, 0.04], [0.7, 0.13], [0.92, 0.0]], [[0.46, 0.1], [0.3, 0.42], [0.3, 0.8], [0.5, 1], [0.76, 0.86]]],
  W: [1.22, [[0, 0.14], [0.14, 0.02], [0.16, 0.76], [0.34, 1], [0.58, 0.8], [0.58, 0.08]], [[0.58, 0.78], [0.78, 1], [1.06, 0.74], [1.06, 0.2], [1.18, 0]]],
  O: [0.86, [[0.46, 0], [0.1, 0.24], [0.1, 0.76], [0.42, 1], [0.76, 0.76], [0.76, 0.24], [0.4, 0]]],
  M: [1.2, [[0, 0.14], [0.14, 0.02], [0.18, 0.84], [0.04, 1]], [[0.18, 0.16], [0.4, 0], [0.58, 0.16], [0.58, 0.9]], [[0.58, 0.16], [0.82, 0], [1.0, 0.16], [1.0, 0.82], [1.18, 1]]],
  A: [0.96, [[0.14, 0.12], [0.44, 0], [0.7, 0.16], [0.7, 0.82], [0.9, 1]], [[0.4, 0.02], [0.12, 0.44], [0.1, 0.86], [0, 1]], [[0.1, 0.56], [0.7, 0.52]]],
  D: [0.92, [[0.08, 0], [0.2, 0.1], [0.2, 0.86], [0.08, 0.98]], [[0, 0.06], [0.5, 0.0], [0.82, 0.3], [0.82, 0.72], [0.46, 1], [0.1, 0.94]]],
  K: [0.96, [[0.06, 0], [0.18, 0.1], [0.18, 0.88], [0.06, 1]], [[0.18, 0.56], [0.5, 0.14], [0.78, 0.02]], [[0.36, 0.42], [0.62, 0.6], [0.66, 0.86], [0.92, 1]]],
  I: [0.42, [[0.02, 0.08], [0.18, 0.0], [0.2, 0.88], [0.4, 1]]],
  N: [0.96, [[0, 0.14], [0.14, 0.02], [0.18, 0.84], [0.04, 1]], [[0.18, 0.18], [0.44, 0], [0.74, 0.16], [0.74, 0.82], [0.92, 1]]],
  G: [0.92, [[0.8, 0.14], [0.44, 0], [0.1, 0.24], [0.1, 0.76], [0.44, 1], [0.8, 0.82], [0.8, 0.5], [0.5, 0.52]]],
  S: [0.78, [[0.7, 0.14], [0.42, 0], [0.1, 0.18], [0.16, 0.42], [0.6, 0.56], [0.68, 0.82], [0.36, 1], [0, 0.86]]],
};
/** Turns text into one SVG path. Returns { d, width }. */
function write(text, size, nib = 0.19) {
  const nx = Math.cos(-0.62) * nib * 0.5;
  const ny = Math.sin(-0.62) * nib * 0.5;
  let x = 0;
  let d = "";
  const p = (a, b) => `${((x + a) * size).toFixed(1)} ${(b * size).toFixed(1)}`;
  for (const ch of text.toUpperCase()) {
    const g = GLYPHS[ch];
    if (!g) {
      x += 0.5;
      continue;
    }
    for (const line of g.slice(1)) {
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, ay] = line[i];
        const [bx, by] = line[i + 1];
        const flip = (bx - ax) * ny - (by - ay) * nx > 0; // keep every piece turning the same way
        const q = [[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]];
        d += `M${(flip ? q : q.reverse()).map(([a, b]) => p(a, b)).join("L")}Z`;
      }
    }
    x += g[0] + 0.2;
  }
  return { d, width: (x - 0.2) * size };
}
const CROWN = "M-46 18 L-54 -20 L-30 -2 L-20 -34 L-2 -6 L10 -40 L22 -5 L40 -28 L36 0 L56 -14 L46 18 Z";

export function logo() {
  const words = TITLE.split(" ");
  const top = write(words.slice(0, -1).join(" "), 92);
  const bottom = write(words.at(-1), 128);
  const W = 780;
  const word = (w, y) => {
    const t = `translate(${(W - w.width) / 2} ${y})`;
    return `<g transform="${t}"><path d="${w.d}" fill="#140d07" stroke="#140d07" stroke-width="20" stroke-linejoin="round"/>
      <path d="${w.d}" fill="#6d4a17" stroke="#8a6122" stroke-width="7" stroke-linejoin="round" transform="translate(0 4)"/>
      <path d="${w.d}" fill="url(#tmk-gold)" stroke="#f6dfa0" stroke-width="1.2" stroke-linejoin="round"/></g>`;
  };
  const crown = (x, y, turn, gem) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="${CROWN}" fill="url(#tmk-gold)" stroke="#140d07" stroke-width="8" stroke-linejoin="round" paint-order="stroke"/>
    <path d="M-46 18 L46 18 L45 6 L-47 6 Z" fill="#7d5519"/><circle cx="-26" cy="12" r="4.5" fill="${gem}"/><circle cx="0" cy="12" r="5.5" fill="${gem}"/><circle cx="26" cy="12" r="4.5" fill="${gem}"/>
    ${[[-54, -20], [-20, -34], [10, -40], [40, -28], [56, -14]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="5" fill="#f3d27a" stroke="#140d07" stroke-width="2"/>`).join("")}</g>`;
  const sword = (turn) => `<g transform="translate(390 168) rotate(${turn})"><path d="M-7 -330 L0 -352 L7 -330 L7 150 L-7 150 Z" fill="#aab0b4" stroke="#140d07" stroke-width="6" paint-order="stroke"/><path d="M0 -346 L0 148" stroke="#6e757a" stroke-width="2.5"/>
    <path d="M-42 150 L42 150 L38 164 L-38 164 Z" fill="#a8843c" stroke="#140d07" stroke-width="5" paint-order="stroke"/><path d="M-6 164 L6 164 L6 208 L-6 208 Z" fill="#3b2a1c" stroke="#140d07" stroke-width="5" paint-order="stroke"/><circle cy="216" r="11" fill="#a8843c" stroke="#140d07" stroke-width="5" paint-order="stroke"/></g>`;
  return svg(`<svg viewBox="-20 -44 820 400" role="img" aria-label="${TITLE}" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="tmk-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe7ac"/><stop offset=".45" stop-color="#dcae4c"/><stop offset=".55" stop-color="#b98529"/><stop offset="1" stop-color="#e9c066"/></linearGradient></defs>
    <g opacity=".95">${sword(68)}${sword(-68)}</g>
    ${word(top, 52)}${word(bottom, 192)}
    ${crown(82, 14, -13, "#3a68b8")}${crown(700, 14, 13, "#b03029")}</svg>`, "logo");
}

const line = (d, extra = "") => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
export const ICON = {
  wheat: () => svg(`<svg viewBox="0 0 48 48"><path d="M24 46 Q26 26 24 8" stroke="#8a6a26" stroke-width="3" fill="none"/>${[10, 17, 24, 31].map((y, i) => `<ellipse cx="17.5" cy="${y + 3}" rx="4" ry="7.4" transform="rotate(-34 17.5 ${y + 3})" fill="${i % 2 ? "#f0c95e" : "#dcae45"}" stroke="#7a5a1c"/><ellipse cx="31" cy="${y + 3}" rx="4" ry="7.4" transform="rotate(34 31 ${y + 3})" fill="${i % 2 ? "#dcae45" : "#f0c95e"}" stroke="#7a5a1c"/>`).join("")}<ellipse cx="24" cy="7" rx="4" ry="7" fill="#f3d27a" stroke="#7a5a1c"/></svg>`),
  shovel: () => svg(`<svg viewBox="0 0 48 48"><path d="M37 5 L20 26" stroke="#8a6640" stroke-width="5" stroke-linecap="round"/><path d="M32 2 L43 11" stroke="#6a4c30" stroke-width="5" stroke-linecap="round"/><path d="M15 21 L27 31 Q24 43 7 44 Q5 28 15 21 Z" fill="#9da3a8" stroke="#3d4144" stroke-width="2.5" stroke-linejoin="round"/><path d="M19 27 Q13 33 10 41" stroke="#d5dade" stroke-width="2" fill="none"/></svg>`),
  castle: () => svg(line('<path d="M8 42V16h5v5h5v-5h4v5h4v-5h4v5h5v-5h5v26z" fill="currentColor" fill-opacity=".25"/><path d="M20 42v-8a4 4 0 0 1 8 0v8"/>')),
  sword: () => svg(line('<path d="M40 6 18 30M12 26l10 10M15 33l-8 8"/>')),
  shield: () => svg(line('<path d="M24 5 40 10v12c0 11-7 17-16 21C15 39 8 33 8 22V10z" fill="currentColor" fill-opacity=".2"/><path d="M24 5v38M8 20h32"/>')),
  sound: () => svg(line('<path d="M8 19v10h7l10 8V11l-10 8z" fill="currentColor" fill-opacity=".3"/><path d="M32 17q5 7 0 14M37 12q9 12 0 24"/>')),
  chat: () => svg(line('<path d="M7 9h34v23H22l-9 8v-8H7z" fill="currentColor" fill-opacity=".2"/><path d="M15 18h18M15 24h11"/>')),
  gear: () => svg(`<svg viewBox="0 0 48 48" fill="none" stroke="currentColor"><circle cx="24" cy="24" r="10.5" stroke-width="7"/><circle cx="24" cy="24" r="17" stroke-width="7" stroke-dasharray="6.6 6.75"/></svg>`),
};
