import { CONFIG } from '../config.js';

const S = CONFIG.scoring;

/** Confidence adjusts one layer's share of the period points. */
export function periodValue(answer, truth, confidence = 'likely') {
  const c = S.confidence[confidence] || S.confidence.likely;
  if (answer == null) return 0;
  const off = Math.abs(answer - truth);
  if (off === 0) return 1 + c.right;
  return (off === 1 ? S.neighbourCredit : 0) + c.wrong;
}

/** Transitive closure: pairs [a, b] where a must come before b. */
export function closure(ids, constraints) {
  const next = Object.fromEntries(ids.map((id) => [id, new Set()]));
  for (const [a, b] of constraints) next[a].add(b);
  const pairs = [];
  for (const a of ids) {
    const seen = new Set(), stack = [...next[a]];
    while (stack.length) {
      const b = stack.pop();
      if (seen.has(b)) continue;
      seen.add(b);
      stack.push(...next[b]);
    }
    for (const b of seen) pairs.push([a, b]);
  }
  return pairs;
}

/** 1 for any order the evidence allows, falling to 0 for a shuffled guess. */
export function orderValue(order, structure) {
  const ids = structure.history.map((e) => e.id);
  if (!order || order.length !== ids.length || new Set(order).size !== ids.length || !ids.every((id) => order.includes(id))) return 0;
  const at = Object.fromEntries(order.map((id, i) => [id, i]));
  const pairs = closure(ids, structure.constraints);
  const good = pairs.filter(([a, b]) => at[a] < at[b]).length;
  return Math.max(0, (2 * good) / pairs.length - 1);
}

export function brokenConstraints(order, structure) {
  const at = Object.fromEntries(order.map((id, i) => [id, i]));
  return structure.constraints.filter(([a, b]) => at[a] > at[b]);
}

/**
 * answers: one { period, env, confidence } per layer, oldest first.
 * order: event ids, oldest first (ignored on easy). specimens: qualities from 0 to 1.
 */
export function scoreSite(site, answers, order, specimens) {
  const n = site.layers.length;
  const easy = site.difficulty === 'easy';
  const periodMax = S.periods + (easy ? S.order : 0);
  let p = 0, e = 0;
  site.layers.forEach((l, i) => {
    const a = answers[i] || {};
    p += periodValue(a.period, l.period, a.confidence);
    if (a.env === l.env) e += 1;
  });
  const best = specimens.slice().sort((a, b) => b - a).slice(0, S.bestSpecimens);
  const parts = {
    periods: { got: (p / n) * periodMax, max: periodMax },
    environments: { got: (e / n) * S.environments, max: S.environments },
    specimens: { got: (best.reduce((x, y) => x + y, 0) / S.bestSpecimens) * S.specimens, max: S.specimens },
  };
  if (!easy) parts.order = { got: orderValue(order, site.structure) * S.order, max: S.order };
  const sum = Object.values(parts).reduce((x, q) => x + q.got, 0);
  return { total: Math.round(Math.min(100, Math.max(0, sum))), parts };
}

export function rankFor(points) {
  let i = 0;
  while (i + 1 < CONFIG.ranks.length && points >= CONFIG.ranks[i + 1].at) i++;
  return i;
}
export const isUnlocked = (difficulty, points) => {
  const need = CONFIG.ranks.find((r) => r.difficulty === difficulty);
  return !need || points >= need.at;
};
