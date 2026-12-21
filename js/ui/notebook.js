// The field notebook: evidence, ranges, answers, and the order of events.
import { CONFIG } from '../config.js';
import { PERIODS } from '../data/periods.js';
import { FOSSILS } from '../data/fossils.js';
import { ROCKS, ENVIRONMENTS } from '../data/rocks.js';
import { structureNotes } from '../gen/structure.js';
import { groupRange } from '../logic/solver.js';
import { h, fill, icon, modal, confirmBox } from './dom.js';
import { wayUpText } from './survey.js';
import * as audio from '../audio.js';

const COLS = PERIODS.length;

/** Position on the shared time axis, 0 to 100. Every period gets the same width. */
export function axis(age) {
  if (age >= PERIODS[0].start) return 0;
  const i = PERIODS.findIndex((p) => age >= p.end);
  const p = PERIODS[i < 0 ? COLS - 1 : i];
  return ((i + (p.start - age) / (p.start - p.end)) / COLS) * 100;
}
const shortName = (g) => FOSSILS[g].name.replace(/ \(.*/, '').replace(/^(Large|Giant|Early|Non-avian) /, '');
const range = (r) => `${r.from}–${r.to}`;

function timeline(game, k) {
  const l = game.site.layers[k], bars = [];
  for (const f of l.fossils) {
    const id = game.s.ids[f.id];
    if (!id) continue;
    const r = groupRange(id.g || id.pair), name = id.g ? shortName(id.g) : id.pair.map(shortName).join(' or ');
    bars.push({ from: r.from, to: r.to, label: `${name} ${range(r)}`, cls: id.g ? '' : ' unsure' });
  }
  const date = game.s.dates[k];
  if (date != null) { const t = date * CONFIG.generator.dateTolerance; bars.push({ from: Math.min(538.8, date + t), to: date - t, label: `Ash ${date.toFixed(1)} ± ${t.toFixed(1)}`, cls: ' date' }); }
  if (!bars.length) return h('div.timeline.empty', h('span', 'No dated evidence from this bed yet'));
  const hi = Math.min(...bars.map((b) => b.from)), lo = Math.max(...bars.map((b) => b.to));
  const box = (a, b) => { const x = axis(a), y = axis(b); return `left:${x}%;width:${Math.max(0.8, y - x)}%`; };
  return h('div.timeline', { role: 'img', 'aria-label': `Ranges: ${bars.map((b) => b.label).join('; ')}. Overlap ${Math.round(hi)} to ${Math.round(lo)} million years ago.` },
    h('div.grid', PERIODS.map((p) => h('i', { style: `background:${p.color}` }))),
    h('div.overlap', { style: box(hi, lo) }),
    bars.map((b) => {
      const x = axis(b.from), y = axis(b.to), right = x > 52;
      return h('div.barrow', h(`div.bar${b.cls.replace(' ', '.')}`, { style: box(b.from, b.to) }),
        h('span', { style: right ? `right:${100 - Math.max(y, 34)}%;` : `left:${x}%` }, b.label));
    }),
    h('div.overlap-label', { style: `left:${Math.min(80, Math.max(12, (axis(hi) + axis(lo)) / 2))}%` }, `${bars.length > 1 ? 'overlap ' : ''}${Math.round(hi)}–${Math.round(lo)} Ma`));
}

export function eventText(game, id) {
  const n = Number(id.slice(1)), L = (k) => `Bed ${game.label(k)}`;
  if (id[0] === 'L') return [`${L(n)} laid down`, ROCKS[game.site.layers[n].rock].name];
  if (id[0] === 'E') return ['Erosion', `cuts the surface between ${L(n)} and ${L(n + 1)}`];
  return { T: ['Beds tilted', 'the land moves'], O: ['Beds overturned', 'the whole stack is folded over'], F: ['Fault moves', 'rock breaks and shifts'], D: ['Dyke intrudes', 'molten rock cuts through'] }[id];
}

export function renderNotebook(root, app) {
  const { game } = app, { site, s } = game;
  const focusKey = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const scroll = root.querySelector('.note-scroll')?.scrollTop || 0;
  const conflicts = game.contradictions();
  const flagged = new Set(conflicts.flatMap((c) => c.layers));
  const change = () => { app.changed(); };

  const card = (k) => {
    const l = site.layers[k], rock = ROCKS[l.rock], open = game.isOpen(k), a = (s.answers[k] ||= {}), up = wayUpText(site, k);
    const found = l.fossils.filter((f) => s.ids[f.id]).map((f) => (s.ids[f.id].g ? shortName(s.ids[f.id].g) : `${s.ids[f.id].pair.map(shortName).join(' or ')}?`));
    const select = (key, label, list, value, set) => h('label.field', h('span', label),
      h('select', { 'data-key': `${key}${k}`, onchange: (e) => { set(e.target.value); audio.tap(); change(); } },
        h('option', { value: '', selected: value == null }, 'Not decided'), list.map(([v, t]) => h('option', { value: v, selected: String(value) === String(v) }, t))));
    return h(`section.entry${flagged.has(k) ? '.flag' : ''}`, { id: `entry-${k}` },
      h('div.row', h('span.badge', game.label(k)), h('h3', rock.name),
        h('button.link.right', { onclick: () => app.showOnCliff(k) }, 'Show on cliff')),
      h('div.chips',
        found.map((t) => h('span.chip.fossil', t)),
        s.dates[k] != null && h('span.chip.date', `${s.dates[k].toFixed(1)} Ma`),
        h('span.chip', rock.surface.replace(/\.$/, '')),
        open ? h('span.chip', rock.clue.replace(/\.$/, '')) : h('span.chip.todo', 'Quarry not opened'),
        up && h('span.chip', up.text.replace(/\.$/, ''))),
      timeline(game, k),
      h('div.fields',
        select('p', 'Period', PERIODS.map((p, i) => [i, `${p.name}, ${Math.round(p.start)}–${p.end < 10 ? p.end : Math.round(p.end)} Ma`]), a.period, (v) => { a.period = v === '' ? null : Number(v); }),
        select('e', 'Environment', Object.entries(ENVIRONMENTS).map(([id, e]) => [id, e.name]), a.env, (v) => { a.env = v || null; })),
      h('div.seg', { role: 'group', 'aria-label': `Confidence for Bed ${game.label(k)}` }, ['guess', 'likely', 'certain'].map((c) => h('button', {
        'data-key': `c${c}${k}`, 'aria-pressed': String((a.confidence || 'likely') === c), onclick: () => { a.confidence = c; app.met('evidence'); audio.tap(); change(); },
      }, c[0].toUpperCase() + c.slice(1)))),
      h('details', { open: !!s.notes[k] }, h('summary', 'Notes'),
        h('textarea', { rows: 2, maxLength: 400, value: s.notes[k] || '', 'aria-label': `Notes for Bed ${game.label(k)}`, onchange: (e) => { s.notes[k] = e.target.value; app.save(); } })));
  };

  const notes = structureNotes(site, (k) => game.label(k));
  fill(root, 
    h('header.note-head', h('h2', 'Field notebook'), h('button.iconbtn.sheet-only', { onclick: () => app.closeNotebook(), 'aria-label': 'Close notebook' }, icon('close')),
      h('div.axis', { 'aria-hidden': 'true' }, PERIODS.map((p) => h('b', { style: `background:${p.color}`, title: p.name }, p.abbr)))),
    h('div.note-scroll',
      conflicts.length ? h('div.warnings', { role: 'status' }, conflicts.map((c) => h('p', c.text))) : null,
      h('p.muted.small', `Oldest time is on the left. Beds are listed as they appear, top of the cliff first. Ranges are the typical ranges used in this game.`),
      site.structure.visible.map(card),
      notes.length ? h('section.entry', h('h3', 'What the cliff shows'), h('ul.notes', notes.map((n) => h('li', h('strong', n.title), ' ', n.text)))) : null,
      site.difficulty !== 'easy' ? orderTask(game, app) : null,
      s.hints.length ? h('section.entry', h('h3', 'Advice so far'), h('ul.notes', s.hints.map((t) => h('li', t)))) : null,
      h('div.row.wrap.pad',
        h('button.btn', {
          disabled: !game.can(CONFIG.hours.hint),
          onclick: async () => {
            if (!(await confirmBox('Ask a colleague?', `This takes ${CONFIG.hours.hint} h. You will hear which evidence is most worth collecting next, not the answer.`, `Ask (${CONFIG.hours.hint} h)`))) return;
            const t = game.hint();
            app.changed(); app.onHours();
            if (t) modal({ title: 'A colleague suggests', body: [t] });
          },
        }, `Hint (${CONFIG.hours.hint} h)`),
        h('button.btn.primary', { onclick: () => app.askPublish() }, 'Publish findings'))));
  root.querySelector('.note-scroll').scrollTop = scroll;
  if (focusKey) root.querySelector(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true });
}

function orderTask(game, app) {
  const { s } = game;
  const list = h('ol.cards');
  const move = (id, to) => {
    const from = s.order.indexOf(id);
    to = Math.max(0, Math.min(s.order.length - 1, to));
    if (from === to) return;
    s.order.splice(from, 1); s.order.splice(to, 0, id);
    s.sorted = true;
    audio.tap(); app.save(); deal();
  };
  const deal = () => {
    // Drawn like the cliff: oldest at the bottom.
    list.replaceChildren(...s.order.slice().reverse().map((id) => {
      const [title, sub] = eventText(game, id), at = s.order.indexOf(id);
      const grip = h('span.grip', { 'aria-hidden': 'true' }, icon('grip'));
      const el = h('li.card', { 'data-id': id }, grip, h('div.grow', h('strong', title), h('small', sub)),
        h('button.iconbtn', { 'aria-label': `Move ${title} later`, disabled: at === s.order.length - 1, onclick: () => { move(id, at + 1); refocus(id, 0); } }, icon('up')),
        h('button.iconbtn', { 'aria-label': `Move ${title} earlier`, disabled: at === 0, onclick: () => { move(id, at - 1); refocus(id, 1); } }, icon('down')));
      grip.addEventListener('pointerdown', (e) => drag(e, el, id));
      return el;
    }));
  };
  const refocus = (id, n) => { const b = list.querySelector(`[data-id="${id}"]`).querySelectorAll('button'); (b[n].disabled ? b[1 - n] : b[n]).focus({ preventScroll: true }); };
  const drag = (e, el, id) => {
    e.preventDefault();
    const grip = e.currentTarget, y0 = e.clientY, scroller = el.closest('.note-scroll');
    let top0 = scroller.scrollTop, y = y0, timer = 0;
    grip.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    const items = [...list.children], from = items.indexOf(el), step = el.offsetHeight + 6;
    const slot = () => Math.max(0, Math.min(items.length - 1, from + Math.round((y - y0 + scroller.scrollTop - top0) / step)));
    const place = () => {
      const to = slot();
      el.style.transform = `translateY(${y - y0 + scroller.scrollTop - top0}px)`;
      items.forEach((it, i) => { if (it !== el) it.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
    };
    const edge = () => {
      const r = scroller.getBoundingClientRect(), v = y < r.top + 50 ? -9 : y > r.bottom - 50 ? 9 : 0;
      if (v) { scroller.scrollTop += v; place(); }
      timer = requestAnimationFrame(edge);
    };
    timer = requestAnimationFrame(edge);
    const onMove = (q) => { y = q.clientY; place(); };
    const end = (q) => {
      cancelAnimationFrame(timer);
      grip.removeEventListener('pointermove', onMove); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
      const to = q.type === 'pointerup' ? slot() : from;
      move(id, s.order.length - 1 - to);
      deal();
    };
    grip.addEventListener('pointermove', onMove); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  };
  deal();
  return h('section.entry', h('h3', 'Order of events'),
    h('p.muted.small', 'Drag the cards, or use the arrows. Oldest at the bottom, like the cliff. Where the rocks cannot tell you which came first, either order is accepted.'),
    h('div.end-label', '↑ youngest'), list, h('div.end-label', '↓ oldest'));
}

