// Rock colours and grain, shared by the cliff and the excavation block.
// Told apart by pattern as well as colour. `u`,`v` are in cells and follow the bedding.
import { makeNoise } from '../rng.js';

const n = makeNoise('texture');
const BASE = {
  limestone: [203, 190, 162], shale: [70, 72, 78], evaporite: [216, 196, 184], dune: [198, 138, 78], riversand: [198, 138, 78],
  mudstone: [142, 88, 66], coal: [42, 39, 38], tillite: [122, 124, 108], ash: [228, 222, 206], dyke: [54, 60, 58],
};
export const rockColor = (rock) => BASE[rock];
export const rgb = (c, k = 1) => `rgb(${c.map((x) => Math.round(Math.min(255, x * k))).join(',')})`;

const out = [0, 0, 0];
const frac = (x) => x - Math.floor(x);

/** Writes the colour at (u, v) into a reused array. `tone` shifts a whole bed slightly. */
export function rockAt(rock, u, v, tone = 0) {
  const b = BASE[rock];
  const grain = n(u * 19, v * 19) - 0.5, soft = n(u * 2.3, v * 2.3 + 7) - 0.5;
  let k = 1 + grain * 0.16 + soft * 0.2 + tone, warm = 0;
  switch (rock) {
    case 'limestone': {
      const row = Math.floor(v * 2.6 + soft * 0.35), joint = frac(v * 2.6 + soft * 0.35), post = frac(u * 0.9 + n(row * 7.7, 3) * 3 + grain * 0.03);
      if (joint < 0.07 || post < 0.03) k *= 0.72;
      if (n(u * 9, v * 11 + 60) > 0.86) k *= 1.14;
      break;
    }
    case 'shale': k += (n(u * 0.8, v * 26) - 0.5) * 0.5; break;
    case 'evaporite': k += (n(u * 0.6, v * 8 + 20) - 0.5) * 0.22; warm = (n(u * 0.5, v * 5) - 0.5) * 26; if (n(u * 14, v * 14 + 9) > 0.84) k *= 1.12; break;
    case 'dune': case 'riversand': {
      const set = v * 1.5 + soft * 0.25, f = frac(set), slope = u * (Math.floor(set) & 1 ? 1 : -1) * 1.1;
      k += Math.sin((f * 3.2 + slope) * 7) * 0.075;
      if (f < 0.05) k *= 0.8;
      warm = soft * 24;
      break;
    }
    case 'mudstone': k += (n(u * 0.5, v * 5.5) - 0.5) * 0.36; warm = (n(u * 0.7, v * 3 + 31) - 0.5) * 22; break;
    case 'coal': k += (n(u * 1.1, v * 15) - 0.5) * 0.55; if (n(u * 5, v * 24) > 0.83) k *= 1.6; break;
    case 'tillite': {
      const c = stone(u * 2.1, v * 2.4);
      if (c > 0) k = (0.8 + c * 0.55) * (1 + grain * 0.12); else k *= 0.8;
      break;
    }
    case 'ash': k = 1 + grain * 0.22; break;
    case 'dyke': k = 1 + grain * 0.4 + soft * 0.15; break;
  }
  out[0] = b[0] * k + warm; out[1] = b[1] * k; out[2] = b[2] * k - warm * 0.6;
  return out;
}

/** Scattered stones: 0 between them, otherwise a tone per stone. */
function stone(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, r = n(cx * 3.1 + 0.5, cy * 5.3 + 0.5);
    if (r < 0.34) continue;
    const dx = x - cx - 0.2 - 0.6 * n(cx * 7.7 + 0.3, cy * 2.9), dy = y - cy - 0.2 - 0.6 * n(cx * 1.7, cy * 9.1 + 0.4);
    const R = 0.12 + 0.34 * r;
    if (dx * dx + dy * dy * 1.5 < R * R) return 0.4 + n(cx * 5.9, cy * 4.3 + 3) * 0.9;
  }
  return 0;
}
