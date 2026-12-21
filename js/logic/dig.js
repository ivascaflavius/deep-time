// The excavation model: a 96 x 96 grid of rock over bone. No DOM here, so it is tested headless.
// Heights are integers from 0 to 10000 (0 = back of the block) to make saves exact.
import { CONFIG } from '../config.js';
import { stream, makeNoise } from '../rng.js';

const D = CONFIG.dig;
export const N = D.grid;
export const UNIT = 100; // integer steps per spec unit (rock depth 0 to 100)

/**
 * art: { N, h: Float32Array 0..1, m: mask, d: diagnostic mask } at any multiple of 96.
 * Builds the starting block. `easy` thins the cover, for the tutorial.
 */
export function makeBlock(art, hardness, seed, { easy = false } = {}) {
  const k = art.N / N;
  const rnd = stream(seed, 'block');
  const noise = makeNoise(`${seed}|block`);
  const cells = N * N;
  const bone = new Uint16Array(cells);
  const isBone = new Uint8Array(cells);
  const isDiag = new Uint8Array(cells);
  const cover = D.cover[hardness] * (easy ? 0.45 : 1);
  const peak = 88 - cover;
  const base = peak - D.boneRelief;
  let boneCells = 0, diagCells = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let sum = 0, count = 0, diag = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const p = (y * k + j) * art.N + x * k + i;
      if (art.m[p]) { sum += art.h[p]; count++; diag += art.d[p]; }
    }
    const c = y * N + x;
    if (count >= k * k * 0.3) {
      isBone[c] = 1; boneCells++;
      bone[c] = Math.round((base + (sum / count) * D.boneRelief) * UNIT);
      if (diag >= count * 0.5) { isDiag[c] = 1; diagCells++; }
    }
  }
  // Rock surface, with one place where the fossil already shows.
  const spots = [];
  for (let c = 0; c < cells; c++) if (isDiag[c]) spots.push(c);
  const spot = spots.length ? spots[Math.floor(rnd() * spots.length)] : (cells + N) >> 1;
  const sx = spot % N, sy = (spot / N) | 0;
  const rock = new Uint16Array(cells);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = y * N + x;
    let top = 88 + (noise.fbm(x * 0.06, y * 0.06, 3) - 0.35) * 14;
    const dist = Math.hypot(x - sx, y - sy) + (noise(x * 0.2, y * 0.2 + 40) - 0.5) * 6;
    const floor = isBone[c] ? bone[c] / UNIT : base;
    top = Math.min(top, floor + Math.max(0, dist - 5) * 3.4);
    rock[c] = Math.round(Math.max(top, floor) * UNIT);
  }
  return {
    hardness, base, peak, rock, start: rock.slice(), bone, isBone, isDiag,
    damage: new Uint8Array(cells), boneCells, diagCells, hours: 0, seed,
  };
}

const kernels = {};
function kernel(radius) {
  if (kernels[radius]) return kernels[radius];
  const list = [];
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
    const q = Math.hypot(x, y) / (radius + 0.5);
    if (q < 1) list.push([x, y, q < 0.45 ? 1 : 1 - ((q - 0.45) / 0.55) ** 2]);
  }
  // How often a straight stroke hits the cell under its centre line. Dividing by it makes the
  // `removes` value in config the depth cut by one PASS, however wide the tool is.
  list.pass = list.reduce((sum, [, y, f]) => sum + (y === 0 ? f : 0), 0);
  return (kernels[radius] = list);
}

/** One tool step centred on a cell. */
export function digStep(block, toolId, cx, cy, skipDamage = false) {
  const tool = D.tools[toolId];
  const { rock, bone, isBone, damage } = block;
  const res = { removed: 0, contact: 0, harm: 0 };
  const shape = kernel(tool.radius);
  const depth = (tool.removes * UNIT) / shape.pass / block.hardness;
  for (const [dx, dy, f] of shape) {
    const x = cx + dx, y = cy + dy;
    if (x < 0 || y < 0 || x >= N || y >= N) continue;
    const c = y * N + x;
    const cut = Math.round(depth * f);
    const floor = isBone[c] ? bone[c] : 400;
    const next = rock[c] - cut;
    if (next < floor) {
      res.removed += rock[c] - floor;
      if (isBone[c]) {
        res.contact++;
        if (tool.damage && !skipDamage) {
          const harm = Math.ceil(((floor - next) / UNIT) * tool.damage * 2.55);
          if (harm > 0) { damage[c] = Math.min(255, damage[c] + harm); res.harm += harm; }
        }
      }
      rock[c] = floor;
    } else {
      res.removed += cut;
      rock[c] = next;
    }
  }
  return res;
}

export const stepHours = (toolId) => D.hoursPerCell * D.tools[toolId].time;

/**
 * A stroke samples its path at even one-cell distances, so frame rate, pointer rate and
 * screen size do not change the result or the cost.
 */
export class Stroke {
  constructor(block, toolId, onStep) {
    this.block = block; this.tool = toolId; this.onStep = onStep;
    this.last = null; this.left = 0; this.steps = 0;
  }
  /** Returns false once onStep refuses (out of hours). */
  to(x, y) {
    if (!this.last) {
      this.last = [x, y];
      this.left = 1;
      return this.hit(x, y);
    }
    const [x0, y0] = this.last;
    const len = Math.hypot(x - x0, y - y0);
    let at = this.left;
    while (at <= len + 1e-9) {
      const t = len ? at / len : 0;
      if (!this.hit(x0 + (x - x0) * t, y0 + (y - y0) * t)) return false;
      at += 1;
    }
    this.left = at - len;
    this.last = [x, y];
    return true;
  }
  hit(x, y) {
    if (this.onStep && this.onStep(x, y, null) === false) return false;
    const cx = Math.floor(x), cy = Math.floor(y);
    const res = digStep(this.block, this.tool, cx, cy);
    this.steps++;
    this.block.hours += stepHours(this.tool);
    if (this.onStep) this.onStep(x, y, res);
    return true;
  }
}

export function measure(block) {
  const { rock, bone, isBone, isDiag, damage } = block;
  const near = D.exposedWithin * UNIT;
  let open = 0, diagOpen = 0, harm = 0, diagHarm = 0;
  for (let c = 0; c < rock.length; c++) {
    if (!isBone[c]) continue;
    if (rock[c] - bone[c] <= near) { open++; if (isDiag[c]) diagOpen++; }
    harm += damage[c];
    if (isDiag[c]) diagHarm += damage[c];
  }
  const exposed = open / block.boneCells;
  const hurt = harm / (255 * block.boneCells);
  return {
    exposed, damage: hurt,
    diagExposed: diagOpen / block.diagCells,
    diagDamage: diagHarm / (255 * block.diagCells),
    quality: exposed * Math.max(0, 1 - hurt * D.damageWeight),
  };
}

// --- saving: run-length encoded change since the starting block, which is rebuilt from the seed

export function encodeRuns(values) {
  const out = [];
  let i = 0;
  while (i < values.length) {
    let j = i + 1;
    while (j < values.length && values[j] === values[i]) j++;
    out.push((j - i > 1 ? `${(j - i).toString(36)}*` : '') + values[i].toString(36));
    i = j;
  }
  return out.join(',');
}
export function decodeRuns(text, length) {
  const out = new Uint16Array(length);
  let i = 0;
  for (const part of text ? text.split(',') : []) {
    const star = part.indexOf('*');
    const count = star < 0 ? 1 : parseInt(part.slice(0, star), 36);
    const value = parseInt(part.slice(star + 1), 36);
    if (!Number.isFinite(count) || !Number.isFinite(value)) break;
    out.fill(value, i, i + count);
    i += count;
  }
  return out;
}
export function saveBlock(block) {
  return {
    r: encodeRuns(block.start.map((v, c) => v - block.rock[c])),
    d: encodeRuns(block.damage),
    h: block.hours,
  };
}
export function loadBlock(block, saved) {
  const r = decodeRuns(saved.r, N * N), d = decodeRuns(saved.d, N * N);
  for (let c = 0; c < r.length; c++) {
    block.rock[c] = Math.max(block.isBone[c] ? block.bone[c] : 0, block.start[c] - r[c]);
    block.damage[c] = d[c];
  }
  block.hours = saved.h || 0;
  return block;
}

/** 32 x 32 museum map: one hex digit per tile, 0 to e = damage, f = still in rock. */
export function damageMap(block) {
  const k = N / 32;
  let out = '';
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let bone = 0, covered = 0, harm = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const c = (y * k + j) * N + x * k + i;
      if (!block.isBone[c]) continue;
      bone++; harm += block.damage[c];
      if (block.rock[c] - block.bone[c] > D.exposedWithin * UNIT) covered++;
    }
    out += !bone ? '0' : covered > bone / 2 ? 'f' : Math.min(14, Math.round((harm / bone / 255) * 14)).toString(16);
  }
  return out;
}
