// Lights and paints an excavation block. Works on any rectangle, so a tool stroke only
// repaints the area it touched. Also used for museum pieces and reference plates.
import { CONFIG } from '../config.js';
import { makeNoise } from '../rng.js';
import { N, UNIT, makeBlock } from '../logic/dig.js';
import { makeArt } from '../gen/fossilArt.js';
import { rockAt, rockColor } from './texture.js';

const RELIEF = CONFIG.dig.boneRelief;
const TINT = { bone: [222, 200, 158], shell: [214, 186, 160], enamel: [150, 138, 128], amber: [190, 128, 66], carbon: [48, 37, 31] };
const DARK_ROCK = new Set(['coal', 'shale']);

export class Painter {
  constructor(art, block, rock, seed) {
    Object.assign(this, { art, block, rock });
    const A = art.N;
    this.k = A / N;
    this.tint = art.material === 'carbon' && DARK_ROCK.has(rock) ? [196, 158, 92] : TINT[art.material];
    this.image = new ImageData(A, A);
    this.canvas = Object.assign(document.createElement('canvas'), { width: A, height: A });
    this.ctx = this.canvas.getContext('2d');
    this.H = new Float32Array(A * A);
    this.show = new Uint8Array(A * A);
    // Rock colour and fine relief never change, so they are baked once.
    this.color = new Uint8ClampedArray(A * A * 3);
    this.fine = new Float32Array(A * A);
    const nz = makeNoise(`${seed}|grain`), cell = 5 / A, f = 480 / A;
    for (let y = 0; y < A; y++) for (let x = 0; x < A; x++) {
      const i = y * A + x, c = rockAt(rock, x * cell + 3, y * cell + 5);
      this.color[i * 3] = c[0]; this.color[i * 3 + 1] = c[1]; this.color[i * 3 + 2] = c[2];
      this.fine[i] = (nz(x * f * 0.09, y * f * 0.09) - 0.5) * 3.4 + (nz(x * f * 0.33, y * f * 0.33 + 50) - 0.5) * 2.6;
    }
    this.scratch = nz;
    this.paint(0, 0, N, N);
  }

  /** Repaint grid cells [x0, x1) x [y0, y1). */
  paint(x0, y0, x1, y1) {
    const { art, block, k, H, show, image, color, fine, tint } = this;
    const A = art.N, rock = block.rock, bone = block.bone, isBone = block.isBone, damage = block.damage;
    const px0 = Math.max(0, Math.floor((x0 - 1) * k)), py0 = Math.max(0, Math.floor((y0 - 1) * k));
    const px1 = Math.min(A, Math.ceil((x1 + 1) * k)), py1 = Math.min(A, Math.ceil((y1 + 1) * k));
    if (px1 <= px0 || py1 <= py0) return;
    const near = CONFIG.dig.exposedWithin * UNIT;
    const open = (c) => (isBone[c] && rock[c] - bone[c] <= near ? 1 : 0);
    const cover = (c) => (isBone[c] ? Math.min(20, (rock[c] - bone[c]) / UNIT) : 20);
    const D = image.data;
    for (let py = py0; py < py1; py++) for (let px = px0; px < px1; px++) {
      const i = py * A + px;
      const gx = (px + 0.5) / k - 0.5, gy = (py + 0.5) / k - 0.5;
      const xi = Math.max(0, Math.min(N - 2, Math.floor(gx))), yi = Math.max(0, Math.min(N - 2, Math.floor(gy)));
      const u = Math.max(0, Math.min(1, gx - xi)), v = Math.max(0, Math.min(1, gy - yi)), c = yi * N + xi;
      const a = (1 - u) * (1 - v), b = u * (1 - v), e = (1 - u) * v, f = u * v;
      const rh = (rock[c] * a + rock[c + 1] * b + rock[c + N] * e + rock[c + N + 1] * f) / UNIT;
      let seen = 0, bh = 0;
      if (art.m[i]) {
        bh = block.base + art.h[i] * RELIEF;
        const o = open(c) * a + open(c + 1) * b + open(c + N) * e + open(c + N + 1) * f;
        if (o > 0.5 || bh > rh + fine[i] * 0.5 + 0.5) seen = 1;
      }
      show[i] = seen;
      H[i] = seen ? bh : rh + fine[i];
    }
    const slope = 0.62 * (A / 480);
    for (let py = py0; py < py1; py++) for (let px = px0; px < px1; px++) {
      const i = py * A + px, o = i * 4;
      const l = px ? H[i - 1] : H[i], r = px < A - 1 ? H[i + 1] : H[i], t = py ? H[i - A] : H[i], d = py < A - 1 ? H[i + A] : H[i];
      let nx = (l - r) * slope, ny = (t - d) * slope;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const lit = (-0.52 * nx - 0.6 * ny + 0.61) * inv; // light from the top left
      const deep = 0.6 + 0.4 * Math.min(1, H[i] / 86);
      let light = (0.34 + 0.92 * Math.max(0, lit)) * deep;
      const gx = (px + 0.5) / k - 0.5, gy = (py + 0.5) / k - 0.5;
      const xi = Math.max(0, Math.min(N - 2, Math.floor(gx))), yi = Math.max(0, Math.min(N - 2, Math.floor(gy)));
      const u = Math.max(0, Math.min(1, gx - xi)), v = Math.max(0, Math.min(1, gy - yi)), c = yi * N + xi;
      const a = (1 - u) * (1 - v), b = u * (1 - v), e = (1 - u) * v, f = u * v;
      if (show[i]) {
        const film = art.film && art.film[i];
        const hh = 0.74 + 0.26 * art.h[i];
        let R = tint[0] * hh, G = tint[1] * hh, B = tint[2] * hh;
        if (film) { R = 74; G = 54; B = 44; }
        const hurt = (damage[c] * a + damage[c + 1] * b + damage[c + N] * e + damage[c + N + 1] * f) / 255;
        if (hurt > 0.02) {
          const s = this.scratch(px * 0.5 * (480 / A), py * 0.16 * (480 / A) + 80);
          if (s < 0.2 + hurt * 0.4) { light *= 0.38; } // gouge
          else if (s < 0.34 + hurt * 0.66) { const m = 0.35 + hurt * 0.5; R += (250 - R) * m; G += (246 - G) * m; B += (238 - B) * m; } // fresh break
        }
        const gloss = Math.max(0, lit - 0.86) * 260;
        D[o] = R * light + gloss; D[o + 1] = G * light + gloss; D[o + 2] = B * light + gloss * 0.9;
      } else {
        const cv = cover(c) * a + cover(c + 1) * b + cover(c + N) * e + cover(c + N + 1) * f;
        const pale = cv < 12 ? (1 - cv / 12) * 0.34 : 0; // rock pales just above the fossil
        const R = color[i * 3], G = color[i * 3 + 1], B = color[i * 3 + 2];
        D[o] = (R + (240 - R) * pale) * light; D[o + 1] = (G + (222 - G) * pale) * light; D[o + 2] = (B + (186 - B) * pale) * light;
      }
      D[o + 3] = 255;
    }
    this.ctx.putImageData(image, 0, 0, px0, py0, px1 - px0, py1 - py0);
  }
}

/** A finished piece: fossil on matrix, with any damage and unworked patches from its 32 x 32 map. */
export function specimenCanvas({ group, art: seed, plain, rare, map, rock }, size = 192) {
  const art = makeArt(group, seed, { N: size, plain, rare: rare || null, neutral: !map });
  const block = makeBlock(art, 1, seed);
  for (let c = 0; c < block.rock.length; c++) {
    const m = map ? parseInt(map[((c / N / 3) | 0) * 32 + (((c % N) / 3) | 0)], 16) : 0;
    if (block.isBone[c]) {
      block.rock[c] = m === 15 ? Math.min(9000, block.bone[c] + 700) : block.bone[c];
      block.damage[c] = m === 15 ? 0 : Math.round((m / 14) * 255);
    } else block.rock[c] = Math.round(block.base * UNIT);
  }
  return new Painter(art, block, rock || 'limestone', seed).canvas;
}

const plates = {};
/** Upright reference drawing used when choosing between groups. */
export function plate(group) {
  return (plates[group] ||= specimenCanvas({ group, art: `plate|${group}`, rock: group === 'graptoloid' ? 'limestone' : 'mudstone' }, 192));
}
export function copyCanvas(source, cls = '') {
  const c = Object.assign(document.createElement('canvas'), { width: source.width, height: source.height, className: cls });
  c.getContext('2d').drawImage(source, 0, 0);
  return c;
}
export { rockColor };
