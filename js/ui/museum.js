import { CONFIG } from '../config.js';
import { PERIODS } from '../data/periods.js';
import { FOSSILS, FOSSIL_IDS, RARE_KINDS } from '../data/fossils.js';
import { rankFor } from '../logic/scoring.js';
import { data } from '../storage.js';
import { h, fill, icon, modal } from './dom.js';
import { specimenCanvas } from './painter.js';

let hall = null;
const inHall = (i) => FOSSIL_IDS.filter((g) => FOSSILS[g].from > PERIODS[i].end + 0.5 && FOSSILS[g].to < PERIODS[i].start - 0.5);

export function renderMuseum(root, app) {
  const count = (i) => data.museum.filter((m) => m.period === i).length;
  if (hall == null) { const last = data.museum[data.museum.length - 1]; hall = last ? last.period : 7; }
  const points = data.career.points, r = rankFor(points), next = CONFIG.ranks[r + 1];
  const pieces = data.museum.filter((m) => m.period === hall).sort((a, b) => b.q - a.q);
  const missing = inHall(hall).filter((g) => !pieces.some((m) => m.group === g));
  const groups = new Set(data.museum.map((m) => m.group)).size;

  const grid = h('div.plinths',
    pieces.map((m) => h(`button.plinth${m.rare ? '.rare' : ''}`, { onclick: () => detail(m, app) }, h('div.case', { 'data-lazy': '1' }), h('strong', m.species), h('span', FOSSILS[m.group].one), h('small', `${Math.round(m.q * 100)}%${m.rare ? ', rare' : ''}`))),
    missing.map((g) => h('div.plinth.empty', h('div.case', '?'), h('strong', FOSSILS[g].name), h('small', 'not yet found here'))));
  fill(root, 
    h('header.bar', h('button.iconbtn', { onclick: () => app.go('menu'), 'aria-label': 'Main menu' }, icon('back')), h('h1', 'Museum'), h('span.right.muted', `${data.museum.length} specimen${data.museum.length === 1 ? '' : 's'}, ${groups} of ${FOSSIL_IDS.length} groups`)),
    h('div.scroll', { 'data-hall': data.settings.museum },
      h('p.rank', h('strong', CONFIG.ranks[r].name), `, ${points} career points. `, next ? `Next: ${next.name} at ${next.at} (${next.unlocks.toLowerCase()}).` : 'You have reached the highest rank.'),
      h('nav.halls', { 'aria-label': 'Halls' }, PERIODS.map((p, i) => h('button', { 'aria-pressed': String(i === hall), onclick: () => { hall = i; renderMuseum(root, app); }, style: `--c:${p.color}` }, p.name, h('small', String(count(i)))))),
      h('h2', `${PERIODS[hall].name} hall`, h('small', ` ${PERIODS[hall].start}–${PERIODS[hall].end} Ma`)), grid));
  root.querySelector('.halls [aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' });

  // Specimens are redrawn from their seed, a few per frame.
  const cases = [...grid.querySelectorAll('[data-lazy]')];
  const draw = () => {
    if (!grid.isConnected) return;
    const end = performance.now() + 12;
    while (cases.length && performance.now() < end) { const i = pieces.length - cases.length; cases.shift().replaceChildren(specimenCanvas(pieces[i], 192)); }
    if (cases.length) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

function detail(m, app) {
  const g = FOSSILS[m.group], url = app.siteUrl({ seed: m.seed, difficulty: m.d });
  return modal({
    title: m.species, wide: true,
    body: [h('div.big', specimenCanvas(m, 480)), h('p', h('strong', g.name), `. ${PERIODS[m.period].name}. ${g.look}.`),
      m.rare && h('p.clue', `${RARE_KINDS[m.rare].name}. ${RARE_KINDS[m.rare].note}`),
      h('p', `Quality ${Math.round(m.q * 100)}%${m.plain ? ', a plainer second specimen' : ''}. `, h('span.muted', 'The species name is invented; the group is real.')),
      m.seed !== 'tutorial' && h('p', 'Found at ', h('a', { href: url }, `site ${m.seed} (${m.d})`), '.')].filter(Boolean),
  });
}
