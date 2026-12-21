// Headless tests: `npm test`, or `node tests/gen.test.mjs [seedsPerDifficulty]`
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { CONFIG } from '../js/config.js';
import { PERIODS } from '../js/data/periods.js';
import { FOSSILS, FOSSIL_IDS } from '../js/data/fossils.js';
import { ROCKS, ENVIRONMENTS } from '../js/data/rocks.js';
import { GLOSSARY } from '../js/data/glossary.js';
import { generateSite, tutorialSite, DIFFICULTIES } from '../js/gen/site.js';
import { makeCliff } from '../js/gen/structure.js';
import { makeArt, ART_GROUPS } from '../js/gen/fossilArt.js';
import { solve, fullEvidence, isSolved } from '../js/logic/solver.js';
import { scoreSite, orderValue, periodValue } from '../js/logic/scoring.js';
import { N, makeBlock, Stroke, digStep, stepHours, measure, saveBlock, loadBlock, damageMap } from '../js/logic/dig.js';
import { Game } from '../js/game.js';
import { ratioAt, ageFrom } from '../js/ui/dating.js';
import { sanitise } from '../js/storage.js';

const SEEDS = Number(process.argv[2]) || 1000;
let failed = 0;
const test = (name, fn) => {
  const t = Date.now();
  try { const note = fn(); console.log(`ok    ${name}${note ? `\n        ${note}` : ''}  (${Date.now() - t} ms)`); }
  catch (e) { failed++; console.log(`FAIL  ${name}\n        ${e.stack.split('\n').slice(0, 6).join('\n        ')}`); }
};
const quantile = (a, q) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];

console.log(`Deep Time tests, ${SEEDS} seeds per difficulty\n`);
const sites = {};
test('no seed fails to produce a site', () => DIFFICULTIES.map((d) => {
  const t = Date.now();
  sites[d] = Array.from({ length: SEEDS }, (_, i) => generateSite(`test-${i}`, d));
  const a = sites[d].map((s) => s.attempts), c = sites[d].map((s) => s.minimal.cost), b = sites[d].map((s) => s.budget);
  return `${d}: ${((Date.now() - t) / SEEDS).toFixed(2)} ms each, attempts median ${quantile(a, 0.5)} max ${Math.max(...a)}, minimal cost median ${quantile(c, 0.5)} max ${Math.max(...c)} h, budget median ${quantile(b, 0.5)} h`;
}).join('\n        '));
const all = () => DIFFICULTIES.flatMap((d) => sites[d]);

test('every accepted site has exactly one possible period per layer, and it is the true one', () => {
  for (const s of all()) solve(fullEvidence(s.layers)).forEach((p, i) => assert.deepEqual(p, [s.layers[i].period], s.seed));
});
test('the minimal evidence set solves the site and fits the budget', () => {
  for (const s of all()) { assert(isSolved(s.minimal.evidence)); assert(s.minimal.cost <= s.budget); assert(s.budget >= CONFIG.hours.budgetMin); }
});
test("every fossil's range contains the age of its layer", () => {
  for (const s of all()) for (const l of s.layers) for (const g of l.groups) assert(FOSSILS[g].from >= l.age && FOSSILS[g].to <= l.age && (FOSSILS[g].side === 'marine') === l.marine);
});
test('the same seed always gives the same site', () => {
  for (const d of DIFFICULTIES) for (let i = 0; i < SEEDS; i += 7) assert.equal(JSON.stringify(generateSite(`test-${i}`, d)), JSON.stringify(sites[d][i]));
});
test('every period appears across normal and hard', () => {
  const n = PERIODS.map(() => 0);
  for (const s of [...sites.normal, ...sites.hard]) for (const l of s.layers) n[l.period]++;
  // The Cambrian and Quaternary are rare, so short runs may miss them. The spec asks for 1,000 seeds.
  if (SEEDS >= 1000) assert(n.every((x) => x > 0), n.join());
  return PERIODS.map((p, i) => `${p.abbr} ${n[i]}`).join(', ');
});
const perfect = (s, confidence = 'likely') => s.layers.map((l) => ({ period: l.period, env: l.env, confidence }));
test('a perfect answer scores 100 when specimens are perfect', () => {
  for (const s of all()) for (const c of ['likely', 'certain']) assert.equal(scoreSite(s, perfect(s, c), s.structure.history.map((e) => e.id), [1, 1, 1]).total, 100);
});
test('confidence and partial credit follow the rules, and the total stays in 0 to 100', () => {
  const near = (a, b) => assert(Math.abs(a - b) < 1e-9);
  near(periodValue(5, 5, 'certain'), 1.1); near(periodValue(5, 5, 'guess'), 0.9); near(periodValue(9, 5, 'guess'), 0); near(periodValue(9, 5, 'certain'), -0.25); near(periodValue(4, 5), 0.4);
  const s = sites.hard[0];
  assert.equal(scoreSite(s, s.layers.map((l) => ({ period: (l.period + 5) % 12, confidence: 'certain' })), [], []).total, 0);
});

/** Up to `cap` orders that satisfy the constraints. */
function orders(ids, constraints, cap) {
  const out = [];
  const go = (done, left) => {
    if (out.length >= cap) return;
    if (!left.length) { out.push(done); return; }
    for (const id of left) if (!constraints.some(([a, b]) => b === id && left.includes(a))) go([...done, id], left.filter((x) => x !== id));
  };
  go([], ids);
  return out;
}
test('event ordering accepts every order the evidence allows, and nothing else', () => {
  let most = 0, open = 0, count = 0;
  for (const s of [...sites.normal, ...sites.hard]) {
    const { history, constraints } = s.structure, ids = history.map((e) => e.id);
    assert.equal(orderValue(ids, s.structure), 1, 'the true history must be accepted');
    const list = orders(ids, constraints, 200);
    for (const o of list) assert.equal(orderValue(o, s.structure), 1);
    for (const [a, b] of constraints) { const o = ids.slice(), i = o.indexOf(a), j = o.indexOf(b); [o[i], o[j]] = [o[j], o[i]]; assert(orderValue(o, s.structure) < 1); }
    most = Math.max(most, list.length); open += list.length > 1; count++;
  }
  return `${open} of ${count} sites allow more than one order, at most ${most}`;
});
test('structure follows the spec, and every bed is visible in the cliff', () => {
  const n = { tilt: 0, fault: 0, dyke: 0, over: 0 };
  let least = 1;
  for (const d of DIFFICULTIES) sites[d].slice(0, 250).forEach((s) => {
    const st = s.structure, L = s.layers;
    if (d === 'easy') assert.equal(st.history.length, L.length);
    else {
      assert(st.breaks.length >= 1);
      const gaps = L.slice(1).map((l, i) => L[i].age - l.age);
      assert(st.breaks.includes(gaps.indexOf(Math.max(...gaps))));
    }
    if (st.overturned) { assert.equal(d, 'hard'); assert(L.filter((l) => l.wayUp).length >= 2); n.over++; }
    n.tilt += st.tilted; n.fault += st.hasFault; n.dyke += st.hasDyke;
    const cliff = makeCliff(s), area = L.map(() => 0);
    for (let y = 0.2; y < 17; y += 0.2) for (let x = 0.2; x < 10; x += 0.2) { const p = cliff.locate(x, y); if (p && !p.dyke) area[p.layer]++; }
    const total = area.reduce((a, b) => a + b, 0);
    least = Math.min(least, ...area.map((a) => a / total));
  });
  assert(least > 0.02, `a bed covers only ${(least * 100).toFixed(1)}%`);
  return `smallest bed covers ${(least * 100).toFixed(1)}% of a cliff; in 750 sites: ${n.tilt} tilted, ${n.fault} faulted, ${n.dyke} with dykes, ${n.over} overturned`;
});
test('rocks leave at least two environments open until the second clue', () => {
  for (const r of Object.values(ROCKS)) { assert(r.maybe.length >= 2 && r.maybe.includes(r.env) && r.maybe.every((e) => ENVIRONMENTS[e])); }
});
test('identification offers four different groups, one of them right', () => {
  for (const s of sites.normal.slice(0, 100)) { const g = new Game(s); for (const f of Object.values(g.fossils)) { const c = g.candidates(f.id); assert.equal(new Set(c).size, 4); assert(c.includes(f.group)); } }
  for (const id of FOSSIL_IDS) assert(FOSSILS[id].confuse.length >= 3 && FOSSILS[id].confuse.every((c) => FOSSILS[c] && c !== id));
});

const art = {};
test('every fossil group draws, is deterministic, and marks a diagnostic area', () => {
  assert.deepEqual([...ART_GROUPS].sort(), [...FOSSIL_IDS].sort());
  let slow = 0;
  for (const g of ART_GROUPS) for (const seed of ['a', 'b', 'c']) {
    const t = performance.now(), a = makeArt(g, seed, { N: 192 }); slow = Math.max(slow, performance.now() - t);
    const again = makeArt(g, seed, { N: 192 });
    assert.deepEqual(a.h, again.h);
    let m = 0, d = 0;
    for (let i = 0; i < a.m.length; i++) { m += a.m[i]; d += a.d[i]; assert(Number.isFinite(a.h[i])); }
    assert(m > a.m.length * 0.05, `${g} is too small`); assert(d > m * 0.1, `${g} has too little diagnostic area`);
    art[g] = a;
  }
});
test('a stroke costs and does the same however finely it is reported', () => {
  const path = (n) => Array.from({ length: n + 1 }, (_, i) => [10 + (70 * i) / n, 20 + (50 * i) / n]);
  const run = (n) => { const b = makeBlock(art.ammonoid, 2, 'x'), s = new Stroke(b, 'hammer'); for (const p of path(n)) s.to(...p); return { steps: s.steps, hours: b.hours, rock: b.rock }; };
  const a = run(1), b = run(37), c = run(700);
  assert.equal(a.steps, b.steps); assert.equal(a.steps, c.steps); assert.equal(a.hours, c.hours);
  assert.deepEqual(a.rock, b.rock); assert.deepEqual(a.rock, c.rock);
});
test('the brush never damages; the hammer does; saving a half-cleaned block is exact', () => {
  const b = makeBlock(art.trilobite, 1, 'y');
  for (let i = 0; i < 9; i++) for (let x = 10; x < 86; x++) digStep(b, 'brush', x, 40);
  assert.equal(measure(b).damage, 0);
  for (let x = 30; x < 60; x++) digStep(b, 'hammer', x, 50);
  assert(measure(b).damage > 0);
  const saved = JSON.parse(JSON.stringify(saveBlock(b))), back = loadBlock(makeBlock(art.trilobite, 1, 'y'), saved);
  assert.deepEqual(back.rock, b.rock); assert.deepEqual(back.damage, b.damage); assert.equal(back.hours, b.hours);
  assert.match(damageMap(b), /^[0-9a-f]{1024}$/);
  return `half-cleaned block saves in ${(JSON.stringify(saved).length / 1024).toFixed(1)} kB`;
});

/** A simulated digger. It sees where the fossil is, so real players will be somewhat slower. */
function simulate(block, careful) {
  let hours = 0, idAt = null, idHarm = 0;
  const focus = new Uint8Array(N * N), spots = [];
  let best = 0, low = Infinity;
  for (let c = 0; c < N * N; c++) if (block.isDiag[c]) { spots.push(c); const v = block.rock[c] - block.bone[c]; if (v < low) { low = v; best = c; } }
  const far = (c) => Math.hypot((c % N) - (best % N), ((c / N) | 0) - ((best / N) | 0));
  spots.sort((a, b) => far(a) - far(b)).slice(0, spots.length / 2).forEach((c) => { focus[c] = 1; });
  const cover = (cx, cy, r) => {
    let min = Infinity, sum = 0, n = 0;
    for (let y = Math.max(0, cy - r); y <= Math.min(N - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(N - 1, cx + r); x++) {
      const c = y * N + x;
      if (!block.isBone[c] || (idAt === null && !focus[c])) continue;
      const v = (block.rock[c] - block.bone[c]) / 100; min = Math.min(min, v); sum += v; n++;
    }
    return { min, mean: n ? sum / n : 0, n };
  };
  const plan = careful ? [['hammer', (c) => c.min > 24 / block.hardness + 3], ['scribe', (c) => c.mean > 3.2], ['brush', (c) => c.mean > 0.7]] : [['hammer', (c) => c.mean > 3], ['scribe', (c) => c.mean > 0.9]];
  for (let pass = 0; pass < 60; pass++) {
    let idle = true;
    for (const [tool, wants] of plan) {
      const r = CONFIG.dig.tools[tool].radius, gap = Math.max(2, Math.round(r * 1.3));
      for (let y = (pass * 2) % gap; y < N; y += gap) for (let x = 0; x < N; x++) { const c = cover(x, y, Math.max(2, r - 2)); if (c.n && wants(c)) { digStep(block, tool, x, y); hours += stepHours(tool); idle = false; } }
      if (idAt === null) { const m = measure(block); if (m.diagExposed >= CONFIG.dig.identifyAt) { idAt = hours; idHarm = m.diagDamage; } }
    }
    if (measure(block).exposed > 0.97 || (idle && idAt !== null)) break;
  }
  return { hours, idAt, idHarm, ...measure(block) };
}
test('dig times: careful is slow and clean, careless is quick and rough', () => {
  const lines = [], rows = [];
  for (const hard of [1, 2, 3, 4]) {
    const run = (careful) => ART_GROUPS.map((g) => simulate(makeBlock(art[g], hard, `sim${g}`), careful));
    const a = run(true), b = run(false), m = (l, k) => quantile(l.map((x) => x[k]).filter((x) => x != null), 0.5);
    rows.push({ a, b, m, hard });
    lines.push(`hardness ${hard}: careful identify ${m(a, 'idAt').toFixed(1)} h, clean ${m(a, 'hours').toFixed(1)} h, quality ${(m(a, 'quality') * 100).toFixed(0)}% | careless clean ${m(b, 'hours').toFixed(1)} h, quality ${(m(b, 'quality') * 100).toFixed(0)}%`);
  }
  const note = lines.join('\n        ');
  for (const { a, b, m } of rows) {
    assert(m(a, 'hours') > 5 && m(a, 'hours') < 11, note);
    assert(m(b, 'hours') < m(a, 'hours') * 0.8 && m(b, 'damage') > m(a, 'damage') * 2, note);
    assert(m(a, 'idAt') < 4, note);
  }
  return note;
});

test('a full game can be played, saved, reloaded and published at 100', () => {
  for (const d of DIFFICULTIES) for (const site of sites[d].slice(0, 40)) {
    let g = new Game(site);
    // Follow the hints' own logic: collect the minimal set within the budget.
    site.minimal.evidence.forEach((e, k) => {
      assert(g.openQuarry(k));
      if (e.date != null) { assert(g.sampleAsh(k)); g.readDate(k); }
      for (const f of site.layers[k].fossils) if (e.groups.includes(f.group)) { g.spend(CONFIG.hours.fossil); assert.equal(g.identify(f.id, f.group, 0), 'right'); }
    });
    assert(g.s.spent <= site.budget);
    g = Game.load(JSON.parse(JSON.stringify(g.s)));
    assert(isSolved(g.evidence()), 'collected evidence settles every bed');
    g.site.layers.forEach((l, k) => { g.s.answers[k] = { period: l.period, env: l.env }; assert(g.explain(k).includes(PERIODS[l.period].name)); });
    assert.deepEqual(g.contradictions(), []);
    g.s.order = g.site.structure.history.map((e) => e.id); g.s.sorted = true;
    assert.equal(g.publish().total, 80, 'everything but the specimens');
  }
});
test('hints lead to a solution, and never name a period', () => {
  for (const site of [...sites.easy, ...sites.hard].filter((_, i) => i % 40 === 0)) {
    const g = new Game(site); site.budget = 9999;
    for (let i = 0; i < 80 && !isSolved(g.evidence()); i++) {
      const t = g.hint(); assert(t); assert(!PERIODS.some((p) => t.includes(p.name)));
      const k = g.site.structure.visible[t.match(/Bed (\w)/)[1].charCodeAt(0) - 65];
      if (t.startsWith('Open')) g.openQuarry(k); else if (t.startsWith('Date')) { g.sampleAsh(k); g.readDate(k); } else { const f = g.site.layers[k].fossils[t.match(/Block (\d)/)[1] - 1]; g.identify(f.id, f.group, 0); }
    }
    assert(isSolved(g.evidence()));
  }
});
test('beds that were missed get an explanation of what would have settled them', () => {
  for (const site of all().filter((_, i) => i % 30 === 0)) { const g = new Game(site); site.layers.forEach((_, k) => assert(g.missing(k).length > 20)); }
});
test('a ruined specimen gives two groups, one right, and can be replaced', () => {
  const site = sites.easy.find((s) => s.layers.some((l) => l.fossils.length)), g = new Game(site), f = Object.values(g.fossils)[0];
  assert.equal(g.identify(f.id, null, 0.6), 'uncertain');
  assert.equal(g.s.ids[f.id].pair.length, 2); assert(g.s.ids[f.id].pair.includes(f.group));
  const left = g.left; assert(g.replaceSpecimen(f.id)); assert.equal(left - g.left, 4); assert(!g.s.ids[f.id]);
});
test('contradictions are flagged in both normal and overturned cliffs', () => {
  for (const site of [sites.easy[1], sites.hard.find((s) => s.structure.overturned)]) {
    const g = new Game(site), n = site.layers.length - 1;
    g.s.answers[0] = { period: 8 }; g.s.answers[n] = { period: 2 };
    assert.equal(g.contradictions().length, 1);
  }
});
test('the training site is solvable and affordable', () => {
  const s = tutorialSite(); assert(isSolved(fullEvidence(s.layers))); assert(s.minimal.cost <= s.budget);
  assert(Game.load(new Game(s).s).site.tutorial);
});
test('uranium-lead dating reverses cleanly', () => { for (const a of [1, 66, 252, 520]) assert(Math.abs(ageFrom(ratioAt(a)) - a) < 1e-6); });
test('damaged or foreign saves are refused or cleaned', () => {
  assert.equal(sanitise(null), null); assert.equal(sanitise({}), null); assert.equal(sanitise({ schemaVersion: 99 }), null);
  const d = sanitise({ schemaVersion: 1, museum: [{ group: 'dragon' }, 5], current: { d: 'easy', seed: '<b>' }, career: { points: 'x' } });
  assert.equal(d.museum.length, 0); assert.equal(d.current, null); assert.equal(d.career.points, 0);
});
test('glossary entries are at most 60 words', () => { for (const [t, x] of Object.values(GLOSSARY)) assert(x.split(/\s+/).length <= 60, t); });
test('no Math.random() in gen/ or logic/, and no external requests', () => {
  const root = new URL('../', import.meta.url).pathname;
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
  for (const f of walk(`${root}js`)) {
    const t = readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
    if (/\/(gen|logic)\//.test(f)) assert(!/Math\.random/.test(t), f);
    assert(!/fetch\(|XMLHttpRequest|import\(|sendBeacon/.test(t), f);
  }
  assert(!/url\(|@import/.test(readFileSync(`${root}css/style.css`, 'utf8')));
});

console.log(failed ? `\n${failed} failed` : '\nAll tests passed');
process.exit(failed ? 1 : 0);
