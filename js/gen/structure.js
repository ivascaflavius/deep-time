// The cliff is modelled as a history: layers are deposited, tilted, faulted, cut by dykes and
// eroded, in order. Looking up what is at a point means undoing that history, latest event first,
// so every cross-cutting relationship in the picture is true by construction.
import { CONFIG } from '../config.js';
import { makeNoise } from '../rng.js';

const { width: W, ground: GROUND } = CONFIG.cliff;

/** Event ids: L0..Ln (layers, oldest first), E{k} (erosion after layer k), T, O, F, D. */
export function buildStructure(layers, difficulty, rnd) {
  const cfg = CONFIG.structure[difficulty];
  const n = layers.length;
  const top = n - 1;

  // Unconformities sit at the largest age gaps.
  const count = Math.min(rnd.int(...cfg.unconformities), n - 1);
  const gaps = [];
  for (let k = 0; k < top; k++) gaps.push({ k, gap: layers[k].age - layers[k + 1].age });
  gaps.sort((a, b) => b.gap - a.gap);
  const breaks = gaps.slice(0, count).map((g) => g.k).sort((a, b) => a - b);

  const overturned = rnd.chance(cfg.overturned);
  const tilted = !overturned && rnd.chance(cfg.tilt);
  const mainBreak = count ? gaps[0].k : top;
  const phase = (p) => (count && rnd.chance(p) ? rnd.pick(breaks) : top);

  const thickness = layers.map(() => rnd.range(0.85, 1.2));
  const total = thickness.reduce((a, b) => a + b, 0);
  const level = [0];
  thickness.forEach((t) => level.push(level[level.length - 1] + (t / total) * GROUND));

  const extra = {}; // events that follow layer k, in order
  const add = (k, e) => (extra[k] ||= []).push(e);

  if (tilted) {
    const c = count && rnd.chance(CONFIG.structure.tiltUnderUnconformity) ? mainBreak : top;
    const deg = rnd.range(...CONFIG.structure.tiltDegrees) * (rnd.chance(0.5) ? 1 : -1);
    add(c, { id: 'T', type: 'tilt', after: c, angle: (deg * Math.PI) / 180, px: W / 2, py: level[c + 1] });
  }
  if (overturned) add(top, { id: 'O', type: 'overturn', after: top, yc: GROUND / 2 });

  const wantFault = rnd.chance(cfg.fault);
  const wantDyke = rnd.chance(cfg.dyke);
  const fc = phase(0.5);
  let dc = phase(0.5);
  if (wantFault && wantDyke && rnd.chance(0.5)) dc = fc;
  let crossing = null;
  if (wantFault || wantDyke) {
    const same = wantFault && wantDyke && fc === dc;
    const roof = level[fc + 1];
    const crosses = same && roof >= 5 && rnd.chance(CONFIG.structure.crossingChance);
    const side = rnd.chance(0.5) ? 1 : -1;
    let fault, dyke;
    if (crosses) {
      const cx = rnd.range(4, 6), cy = roof * rnd.range(0.4, 0.6);
      fault = { x0: cx, y0: cy, slope: side * rnd.range(0.42, 0.58) };
      dyke = { x0: cx, y0: cy, slope: rnd.range(-0.1, 0.1) };
    } else {
      // Lean apart going down, so they never meet inside the cliff.
      fault = { x0: side > 0 ? 6.9 : 3.1, y0: level[fc + 1], slope: -side * rnd.range(0.12, 0.2) };
      dyke = { x0: side > 0 ? 2.3 : 7.7, y0: level[dc + 1], slope: side * rnd.range(0.02, 0.08) };
    }
    const fe = { id: 'F', type: 'fault', after: fc, ...fault, throw: rnd.range(...CONFIG.structure.faultThrow) * (rnd.chance(0.5) ? 1 : -1) };
    const de = { id: 'D', type: 'dyke', after: dc, ...dyke, half: rnd.range(0.2, 0.3) };
    const dykeFirst = rnd.chance(0.5);
    const seq = dykeFirst ? [de, fe] : [fe, de];
    if (crosses) crossing = dykeFirst ? ['D', 'F'] : ['F', 'D'];
    for (const e of seq) {
      if (e.type === 'fault' ? !wantFault : !wantDyke) continue;
      const list = (extra[e.after] ||= []);
      // Tilting may have happened before or after; the rocks do not say, so any order is accepted.
      const at = list.length && !crosses && rnd.chance(0.5) ? 0 : list.length;
      list.splice(at, 0, e);
    }
  }
  breaks.forEach((k) => add(k, { id: `E${k}`, type: 'erosion', after: k }));

  const history = [];
  for (let k = 0; k < n; k++) {
    history.push({ id: `L${k}`, type: 'layer', layer: k, cutLater: !!extra[k] });
    for (const e of extra[k] || []) history.push(e);
  }

  const structure = {
    history, level, breaks, overturned, tilted,
    hasFault: wantFault, hasDyke: wantDyke, crossing,
    visible: overturned ? layers.map((_, i) => i) : layers.map((_, i) => top - i), // top to bottom
  };
  structure.constraints = orderConstraints(structure, n);
  return structure;
}

/** Every [before, after] pair the visible evidence proves. Anything else is left open. */
export function orderConstraints(s, n) {
  const out = [];
  for (let k = 0; k + 1 < n; k++) out.push([`L${k}`, `L${k + 1}`]);
  for (const k of s.breaks) out.push([`L${k}`, `E${k}`], [`E${k}`, `L${k + 1}`]);
  for (const e of s.history) {
    if (e.type === 'layer' || e.type === 'erosion') continue;
    out.push([`L${e.after}`, e.id]);                                   // younger than what it cuts
    if (s.breaks.includes(e.after)) out.push([e.id, `E${e.after}`]);   // older than the surface that cuts it
  }
  if (s.crossing) out.push(s.crossing);
  return out;
}

/** Point lookups for one site. Coordinates are in cells, y up from the bottom of the cliff. */
export function makeCliff(site) {
  const s = site.structure;
  const noise = makeNoise(`${site.seed}|cliff`);
  const n = site.layers.length;
  const wobble = (k, x) => (noise(x * 0.42 + k * 31.7, k * 5.3) - 0.5) * 0.75 + (noise(x * 2.1 + k * 13.1, k * 9.1 + 50) - 0.5) * 0.16;
  // Bed surfaces are tabulated once: a cliff picture looks them up millions of times.
  const X0 = -16, FINE = 48, SIZE = 42 * FINE;
  const table = s.level.map((L, k) => Float32Array.from({ length: SIZE }, (_, i) => L + wobble(k, X0 + i / FINE)));
  const surface = (k, x) => table[k][Math.max(0, Math.min(SIZE - 1, Math.round((x - X0) * FINE)))];
  const bed = (k, x) => (k === 0 ? -Infinity : surface(k, x));
  const roof = (k, x) => surface(k + 1, x);
  const out = { layer: 0, dyke: false, baked: false, crack: false, u: 0, v: 0, rel: 0, above: 0 };
  const groundAt = (x) => GROUND + (noise(x * 0.3, 90) - 0.5) * 0.7 + (noise(x * 1.4, 70) - 0.5) * 0.2;
  const spin = s.history.map((e) => (e.type === 'tilt' ? { c: Math.cos(e.angle), s: Math.sin(e.angle) } : null));

  /**
   * What is at (x, y) after the first `stage` events?
   * Returns null for open air, or a REUSED object { layer, dyke, baked, crack, u, v, rel, above }
   * where u,v follow the bedding, rel is the position within the bed and above is the height over its base.
   */
  function locate(x, y, stage = s.history.length, present = stage === s.history.length) {
    if (present && y > groundAt(x)) return null;
    let baked = false, crack = false;
    for (let i = stage - 1; i >= 0; i--) {
      const e = s.history[i];
      if (e.type === 'layer') {
        const k = e.layer;
        const b = bed(k, x);
        if (y >= b) {
          const t = roof(k, x);
          if (y > t + (e.cutLater ? 2.6 : 0)) return null;
          const lo = k === 0 ? s.level[0] + wobble(0, x) : b;
          out.layer = k; out.dyke = false; out.baked = baked; out.crack = crack; out.u = x; out.v = y;
          out.rel = (y - lo) / (t - lo); out.above = k === 0 ? 9 : y - b;
          return out;
        }
      } else if (e.type === 'erosion') {
        if (y > roof(e.after, x)) return null;
      } else if (e.type === 'fault') {
        const d = x - (e.x0 + (y - e.y0) * e.slope);
        if (Math.abs(d) < 0.045) crack = true;
        if (d > 0) { x += e.throw * e.slope; y += e.throw; }
      } else if (e.type === 'dyke') {
        const d = Math.abs(x - (e.x0 + (y - e.y0) * e.slope) + (noise(y * 1.3, 33) - 0.5) * 0.16);
        if (d < e.half) {
          out.layer = -1; out.dyke = true; out.baked = false; out.crack = crack; out.u = x; out.v = y; out.rel = 0; out.above = 9;
          return out;
        }
        if (d < e.half + 0.22) baked = true;
      } else if (e.type === 'tilt') {
        const { c, s: sn } = spin[i];
        const dx = x - e.px, dy = y - e.py;
        x = e.px + dx * c + dy * sn;
        y = e.py - dx * sn + dy * c;
      } else if (e.type === 'overturn') {
        y = 2 * e.yc - y;
      }
    }
    return null;
  }

  return { locate, groundAt, layers: n };
}

/** Plain-language notes on what anyone can see in the cliff face. Free, and never the answer itself. */
export function structureNotes(site, label) {
  const s = site.structure;
  const out = [];
  const span = (c) => (s.overturned ? `every bed` : c === site.layers.length - 1 ? 'every bed' : `Bed ${label(c)} and everything below it`);
  const stop = (c) => (s.breaks.includes(c) ? ` It stops at the worn surface under Bed ${label(c + 1)}.` : '');
  for (const e of s.history) {
    if (e.type === 'tilt') out.push({ id: 'T', title: 'Tilted beds', text: `${span(e.after)[0].toUpperCase()}${span(e.after).slice(1)} slopes.${s.breaks.includes(e.after) ? ` The beds above the worn surface do not.` : ''}` });
    if (e.type === 'overturn') out.push({ id: 'O', title: 'Way-up clues', text: 'The way-up clues point down. These beds have been turned over.' });
    if (e.type === 'erosion') out.push({ id: e.id, title: 'Unconformity', text: `A worn, pebbly surface separates Bed ${label(e.after)} from Bed ${label(e.after + 1)}. Some time is missing here.` });
    if (e.type === 'fault') out.push({ id: 'F', title: 'Fault', text: `A break shifts ${span(e.after)}.${stop(e.after)}` });
    if (e.type === 'dyke') out.push({ id: 'D', title: 'Igneous dyke', text: `Dark igneous rock cuts ${span(e.after)}, and has baked their edges.${stop(e.after)}` });
  }
  if (s.crossing) {
    out.push({ id: 'X', title: 'Where they cross', text: s.crossing[0] === 'D' ? 'The fault breaks and shifts the dyke.' : 'The dyke runs straight across the fault, unbroken.' });
  }
  return out;
}
