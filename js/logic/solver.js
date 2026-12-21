// Constraint solver shared by the generator, the notebook, hints and the tests.
// Evidence is an array with one entry per layer, OLDEST FIRST:
//   { groups: [fossilId | [idA, idB]], date: age | null }
// A pair means an uncertain identification: either could be right, so the ranges are joined.
import { CONFIG } from '../config.js';
import { PERIODS } from '../data/periods.js';
import { FOSSILS } from '../data/fossils.js';

const G = CONFIG.generator;

export function groupRange(entry) {
  if (Array.isArray(entry)) {
    return { from: Math.max(...entry.map((g) => FOSSILS[g].from)), to: Math.min(...entry.map((g) => FOSSILS[g].to)) };
  }
  return FOSSILS[entry];
}

/** Age window from a layer's own evidence, ignoring its neighbours. hi = oldest, lo = youngest. */
export function ownWindow(layer) {
  let lo = 0, hi = G.oldestPossibleMa;
  for (const entry of layer.groups) {
    const r = groupRange(entry);
    if (r.from < hi) hi = r.from;
    if (r.to > lo) lo = r.to;
  }
  if (layer.date != null) {
    hi = Math.min(hi, layer.date * (1 + G.dateTolerance));
    lo = Math.max(lo, layer.date * (1 - G.dateTolerance));
  }
  return { lo, hi };
}

export function solveWindows(evidence) {
  const w = evidence.map(ownWindow);
  for (let i = 1; i < w.length; i++) w[i].hi = Math.min(w[i].hi, w[i - 1].hi);
  for (let i = w.length - 2; i >= 0; i--) w[i].lo = Math.max(w[i].lo, w[i + 1].lo);
  return w;
}

export function periodsInWindow({ lo, hi }) {
  const e = G.periodEdgeMy;
  const out = [];
  for (let i = 0; i < PERIODS.length; i++) {
    if (hi > PERIODS[i].end + e && lo < PERIODS[i].start - e) out.push(i);
  }
  return out;
}

/** Possible period indexes for every layer. */
export function solve(evidence) {
  return solveWindows(evidence).map(periodsInWindow);
}

export const isSolved = (evidence) => solve(evidence).every((p) => p.length === 1);

export const emptyEvidence = (n) => Array.from({ length: n }, () => ({ groups: [], date: null }));

export function fullEvidence(layers) {
  return layers.map((l) => ({ groups: l.groups.slice(), date: l.ash ? l.age : null }));
}

/** Drop every item the site can do without, most expensive first. */
export function minimalEvidence(layers) {
  const ev = fullEvidence(layers);
  for (let i = 0; i < ev.length; i++) {
    if (ev[i].date == null) continue;
    const keep = ev[i].date;
    ev[i].date = null;
    if (!isSolved(ev)) ev[i].date = keep;
  }
  for (let i = 0; i < ev.length; i++) {
    for (const g of ev[i].groups.slice()) {
      const keep = ev[i].groups;
      ev[i].groups = keep.filter((x) => x !== g);
      if (!isSolved(ev)) ev[i].groups = keep;
    }
  }
  const H = CONFIG.hours;
  const cost = ev.reduce((sum, l) => sum + H.quarry + H.fossil * l.groups.length + (l.date != null ? H.dating : 0), 0);
  return { evidence: ev, cost };
}

/**
 * The uncollected item that narrows the player's evidence the most.
 * Returns { layer, kind: 'fossil' | 'date', group } or null when nothing is left to gain.
 */
export function bestNextEvidence(layers, evidence) {
  const measure = (ev) => solve(ev).reduce((s, p) => s + p.length, 0) * 1000
    + solveWindows(ev).reduce((s, w) => s + Math.max(0, w.hi - w.lo), 0);
  const before = measure(evidence);
  let best = null;
  const consider = (layer, kind, group, next, hours) => {
    const ev = evidence.slice();
    ev[layer] = next;
    const gain = (before - measure(ev)) / hours;
    if (gain > 1e-9 && (!best || gain > best.gain)) best = { layer, kind, group, gain };
  };
  layers.forEach((l, i) => {
    const mine = evidence[i];
    for (const g of l.groups) {
      if (!mine.groups.includes(g)) consider(i, 'fossil', g, { ...mine, groups: [...mine.groups, g] }, CONFIG.hours.fossil);
    }
    if (l.ash && mine.date == null) consider(i, 'date', null, { ...mine, date: l.age }, CONFIG.hours.dating);
  });
  return best;
}
