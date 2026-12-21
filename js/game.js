// Rules for one site in play. No DOM, so the whole loop can be tested headless.
// `s` is the plain, saveable state; the site itself is always rebuilt from its seed.
import { CONFIG } from './config.js';
import { stream } from './rng.js';
import { generateSite, tutorialSite, bedLabel } from './gen/site.js';
import { FOSSILS } from './data/fossils.js';
import { PERIODS } from './data/periods.js';
import { emptyEvidence, bestNextEvidence, isSolved, solve, solveWindows, ownWindow, periodsInWindow, groupRange } from './logic/solver.js';
import { scoreSite } from './logic/scoring.js';

const H = CONFIG.hours;

export function newState(site) {
  const s = {
    seed: site.seed, d: site.difficulty, tutorial: !!site.tutorial, spent: 0,
    quarries: [], digs: {}, ids: {}, wrong: {}, dates: {}, answers: {}, notes: {}, hints: [],
    order: stream(`${site.seed}|${site.difficulty}`, 'cards').shuffle(site.structure.history.map((e) => e.id)),
    view: { name: 'survey' }, coach: 0, warned: false, done: null,
  };
  for (const [id, group] of Object.entries(site.given || {})) s.ids[id] = { g: group, given: true };
  return s;
}

export class Game {
  constructor(site, state) {
    this.site = site;
    this.s = state || newState(site);
    this.fossils = Object.fromEntries(site.layers.flatMap((l) => l.fossils.map((f) => [f.id, f])));
  }
  static load(state) {
    return new Game(state.tutorial ? tutorialSite() : generateSite(state.seed, state.d), state);
  }

  get left() { return Math.max(0, this.site.budget - this.s.spent); }
  can(hours) { return this.left >= hours - 1e-9; }
  spend(hours) { this.s.spent = Math.min(this.site.budget, this.s.spent + hours); }
  label(k) { return bedLabel(this.site, k); }
  isOpen(k) { return this.s.quarries.includes(k); }

  openQuarry(k) {
    if (this.isOpen(k) || !this.can(H.quarry)) return false;
    this.spend(H.quarry);
    this.s.quarries.push(k);
    return true;
  }
  sampleAsh(k) {
    if (!this.site.layers[k].ash || !this.isOpen(k) || k in this.s.dates || !this.can(H.dating)) return false;
    this.spend(H.dating);
    this.s.dates[k] = null; // sampled, not yet read from the curve
    return true;
  }
  readDate(k) { this.s.dates[k] = Math.round(this.site.layers[k].age * 10) / 10; }

  /** The four candidates, always in the same order for a given fossil. */
  candidates(id) {
    const f = this.fossils[id];
    const r = stream(f.artSeed, 'choices');
    return r.shuffle([f.group, ...FOSSILS[f.group].confuse.slice(0, 3)]);
  }
  /** Returns 'right', 'wrong' or 'uncertain'. */
  identify(id, group, diagDamage) {
    const f = this.fossils[id];
    if (diagDamage > CONFIG.dig.ruinedAt) {
      const r = stream(f.artSeed, 'doubt');
      this.s.ids[id] = { pair: r.shuffle([f.group, FOSSILS[f.group].confuse[0]]) };
      return 'uncertain';
    }
    if (group === f.group) { this.s.ids[id] = { g: group }; return 'right'; }
    (this.s.wrong[id] ||= []).push(group);
    this.spend(H.wrongPick);
    return 'wrong';
  }
  replaceSpecimen(id) {
    if (!this.can(H.replacement)) return false;
    this.spend(H.replacement);
    this.s.digs[id] = { plain: true, n: (this.s.digs[id]?.n || 0) + 1, q: 0 };
    if (!this.s.ids[id]?.g) delete this.s.ids[id];
    delete this.s.wrong[id];
    return true;
  }

  /** What the player has found so far, in the solver's format. */
  evidence() {
    const ev = emptyEvidence(this.site.layers.length);
    for (const [id, v] of Object.entries(this.s.ids)) ev[this.fossils[id].layer].groups.push(v.g || v.pair);
    for (const [k, age] of Object.entries(this.s.dates)) if (age != null) ev[k].date = this.site.layers[k].age;
    return ev;
  }

  /** Contradictions the player has created. Never says whether an answer is right. */
  contradictions() {
    const out = [];
    const { visible, overturned } = this.site.structure;
    const answer = (k) => this.s.answers[k]?.period;
    const list = visible.filter((k) => answer(k) != null);
    for (let i = 0; i + 1 < list.length; i++) {
      const up = list[i], low = list[i + 1];
      const wrongWay = overturned ? answer(up) > answer(low) : answer(up) < answer(low);
      if (!wrongWay) continue;
      out.push({
        layers: [up, low],
        text: `You placed ${PERIODS[answer(up)].name} (Bed ${this.label(up)}) above ${PERIODS[answer(low)].name} (Bed ${this.label(low)}), but these beds are ${overturned ? 'overturned, so the oldest should be on top' : 'not overturned'}.`,
      });
    }
    const ev = this.evidence();
    ev.forEach((e, k) => {
      if (answer(k) == null || (!e.groups.length && e.date == null)) return;
      if (!periodsInWindow(ownWindow(e)).includes(answer(k))) {
        out.push({ layers: [k], text: `You placed Bed ${this.label(k)} in the ${PERIODS[answer(k)].name}, but your own finds from that bed do not all reach it.` });
      }
    });
    return out;
  }

  hint() {
    if (!this.can(H.hint)) return null;
    const next = bestNextEvidence(this.site.layers, this.evidence());
    let text;
    if (!next) {
      text = isSolved(this.evidence())
        ? 'You already hold enough evidence to place every bed. Compare the overlaps, then use the beds above and below as limits.'
        : 'Nothing left to collect would narrow the ages further.';
    } else {
      const L = this.label(next.layer);
      const pair = Object.entries(this.s.ids).find(([id, v]) => v.pair && this.fossils[id].layer === next.layer);
      if (!this.isOpen(next.layer)) text = `Open a quarry in Bed ${L}. What is inside would narrow things down the most.`;
      else if (next.kind === 'date') text = `Date the ash bed in Bed ${L}. No fossil will narrow things down as much.`;
      else if (pair) text = `The damaged specimen in Bed ${L} is worth replacing. A certain identification there would help the most.`;
      else {
        const f = this.site.layers[next.layer].fossils.find((x) => x.group === next.group);
        text = `Identify Block ${blockName(f)} in Bed ${L}. It is the most useful find you have not finished.`;
      }
    }
    this.spend(H.hint);
    this.s.hints.push(text);
    return text;
  }

  specimenQuality(id) { return this.s.digs[id]?.q || 0; }

  publish() {
    const site = this.site;
    const answers = site.layers.map((_, k) => this.s.answers[k] || {});
    const qualities = site.layers.flatMap((l) => l.fossils).filter((f) => this.s.digs[f.id]?.map && this.s.ids[f.id]).map((f) => this.specimenQuality(f.id));
    const result = scoreSite(site, answers, this.s.sorted ? this.s.order : null, qualities);
    this.s.done = result;
    return result;
  }

  /** Why layer k can only be its period, using all the evidence the site holds. */
  explain(k) {
    const l = this.site.layers[k];
    const full = this.site.minimal.evidence;
    const names = [];
    const ev = full[k];
    for (const g of ev.groups) names.push(`${FOSSILS[g].name.replace(/ \(.*/, '')} (${FOSSILS[g].from}–${FOSSILS[g].to} Ma)`);
    if (ev.date != null) names.push(`an ash date of ${ev.date.toFixed(1)} Ma`);
    const own = periodsInWindow(ownWindow(ev));
    const P = PERIODS[l.period].name;
    const from = `From ${joinList(names)}`;
    if (own.length === 1) return `${from}: only the ${P} fits.`;
    const w = solveWindows(full)[k];
    const limits = `the beds above and below limit it to ${fmt(w.hi)}–${fmt(w.lo)} Ma, leaving only the ${P}`;
    return names.length ? `${from}: ${own.length} periods fit. Then ${limits}.` : `Without any evidence of its own, ${limits}.`;
  }

  /** Which uncollected find would have settled layer k. */
  missing(k) {
    const have = this.evidence();
    if (solve(have)[k].length === 1) return 'Your evidence was enough to settle this one. Look again at where the ranges overlap.';
    // Add the finds the site needs until this bed is settled, then drop those that did not matter.
    const target = this.site.minimal.evidence;
    const near = target.map((_, i) => i).sort((a, b) => Math.abs(a - k) - Math.abs(b - k));
    const wanted = [];
    for (const i of near) {
      for (const g of target[i].groups) if (!have[i].groups.includes(g)) wanted.push({ i, g, text: `the ${FOSSILS[g].one} in Bed ${this.label(i)}` });
      if (target[i].date != null && have[i].date == null) wanted.push({ i, date: target[i].date, text: `the ash date in Bed ${this.label(i)}` });
    }
    const settled = (items) => {
      const ev = have.map((e) => ({ groups: e.groups.slice(), date: e.date }));
      for (const w of items) if (w.g) ev[w.i].groups.push(w.g); else ev[w.i].date = w.date;
      return solve(ev)[k].length === 1;
    };
    let need = wanted;
    for (const w of wanted.slice().reverse()) {
      const without = need.filter((x) => x !== w);
      if (settled(without)) need = without;
    }
    return need.length ? `This would have settled it: ${joinList(need.map((w) => w.text))}.` : '';
  }
}

export const blockName = (f) => Number(f.id.split('-')[1]) + 1;
export const fmt = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
export const joinList = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
export { groupRange };

export function formatHours(h) {
  const whole = Math.round(h * 10) / 10;
  const days = Math.floor(whole / H.perDay), rest = Math.round((whole - days * H.perDay) * 10) / 10;
  if (!days) return `${rest} h`;
  return rest ? `${days} d ${rest} h` : `${days} d`;
}
