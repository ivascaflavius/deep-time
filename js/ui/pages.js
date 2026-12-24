// Menu, site selection and the reading pages.
import { CONFIG } from '../config.js';
import { GLOSSARY } from '../data/glossary.js';
import { SIMPLIFIED } from '../data/notes.js';
import { DIFFICULTIES } from '../gen/site.js';
import { rankFor, isUnlocked } from '../logic/scoring.js';
import * as store from '../storage.js';
import { h, fill, icon, confirmBox, modal, toast } from './dom.js';
import { canInstall, install, isApple, updateReady } from '../updates.js';
import { APP_VERSION } from '../version.js';
import * as audio from '../audio.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const siteName = (seed) => (seed === 'tutorial' ? 'Training site' : seed.startsWith('daily-') ? `Daily site, ${seed.slice(6)}` : `Site ${seed}`);
export { siteName };

export const today = () => new Date().toISOString().slice(0, 10);

export function renderMenu(root, app) {
  const { data } = store, c = data.current, busy = c && !c.done;
  const daily = data.daily[today()];
  const item = (label, sub, fn, kind = '') => h(`button.menu-item${kind}`, { onclick: fn }, h('strong', label), sub && h('small', sub));
  fill(root, app.backdrop, h('div.menu',
    h('h1', 'Deep Time'), h('p.tagline', 'Every cliff is a crime scene millions of years old.'),
    h('div.menu-list',
      updateReady() && item('Update', 'A new version is ready', () => app.update()),
      busy && item('Continue', siteName(c.seed), () => app.resume(), '.main'),
      !data.tutorialDone && !(busy && c.tutorial) && item('Learn to dig', 'A short training site, about four minutes', () => app.start('tutorial', 'easy'), busy ? '' : '.main'),
      item('New site', 'Pick a difficulty or enter a code', () => app.go('select'), data.tutorialDone && !busy ? '.main' : ''),
      item('Today’s site', daily ? `Published: ${daily.score}/100` : 'The same cliff for everyone, normal difficulty', () => app.start(`daily-${today()}`, 'normal')),
      item('Museum', `${data.museum.length} specimen${data.museum.length === 1 ? '' : 's'}, ${CONFIG.ranks[rankFor(data.career.points)].name.toLowerCase()}`, () => app.go('museum'))),
    h('div.menu-small', [['Glossary', 'glossary'], ['What we simplified', 'simplified'], ['Settings', 'settings'], ['About', 'about']].map(([t, p]) => h('button.link', { onclick: () => app.go('page', { page: p }) }, t)))));
}

export function renderSelect(root, app, shared) {
  const { data } = store, pts = data.career.points;
  const input = h('input', { type: 'text', maxLength: 32, placeholder: 'e.g. K7Q2MX', autocapitalize: 'characters', autocomplete: 'off', spellcheck: false, 'aria-label': 'Site code' });
  const level = h('select', { 'aria-label': 'Difficulty for this code' }, DIFFICULTIES.map((d) => h('option', { value: d, selected: d === (shared?.d || 'easy') }, cap(d))));
  if (shared) input.value = shared.seed;
  const about = { easy: 'Four flat beds. Learn the reasoning.', normal: 'Five to seven beds, with missing time and an order of events.', hard: 'Six to eight beds, faults, dykes and the occasional upside-down cliff.' };
  const recent = Object.entries(data.career.sites).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 8);
  fill(root, 
    h('header.bar', h('button.iconbtn', { onclick: () => app.go('menu'), 'aria-label': 'Main menu' }, icon('back')), h('h1', 'Choose a site')),
    h('div.scroll', h('div.page.paper',
      shared && h('section.entry', h('h2', 'A shared site'), h('p', `${siteName(shared.seed)}, ${shared.d} difficulty.`), h('button.btn.primary', { onclick: () => app.start(shared.seed, shared.d) }, 'Dig here')),
      h('section.entry', h('h2', 'Somewhere new'), DIFFICULTIES.map((d) => {
        const ok = isUnlocked(d, pts), need = CONFIG.ranks.find((r) => r.difficulty === d);
        return h('button.choice', { disabled: !ok, onclick: () => app.startRandom(d) }, h('strong', cap(d)), h('span', ok ? about[d] : `Unlocks at the rank of ${need.name} (${need.at} career points, you have ${pts}).`));
      })),
      h('section.entry', h('h2', 'Use a site code'), h('p.muted', 'The same code and difficulty always give the same cliff. Shared sites can be played at any rank.'),
        h('div.row.wrap', input, level, h('button.btn', { onclick: () => { const s = store.cleanSeed(input.value); if (s && s !== 'tutorial') app.start(s, level.value); else toast('Enter a code using letters, numbers and dashes.', true); } }, 'Go'))),
      recent.length ? h('section.entry', h('h2', 'Recent sites'), h('ul.recent', recent.map(([key, r]) => { const [seed, d] = key.split('|'); return h('li', h('button.link', { onclick: () => app.start(seed, d) }, siteName(seed)), h('span.right', `${d}, ${r.score}/100`)); }))) : null,
      h('button.link', { onclick: () => app.start('tutorial', 'easy') }, 'Play the training site again'))));
}

const PAGES = {
  glossary: ['Glossary', () => {
    const known = store.data.glossary, all = Object.keys(GLOSSARY);
    return [h('p.muted', `${known.length} of ${all.length} entries found. Entries appear when you first meet them at a site.`),
      all.filter((k) => known.includes(k)).map((k) => h('section.entry', h('h3', GLOSSARY[k][0]), h('p', GLOSSARY[k][1]))),
      all.length > known.length ? h('p.muted', `${all.length - known.length} still to find.`) : null];
  }],
  simplified: ['What we simplified', () => [h('p', 'Deep Time uses real periods, real fossil groups and real methods, but it is still a game.'), h('ul.notes', SIMPLIFIED.map((t) => h('li', t)))]],
  about: ['About', () => [
    h('p', 'Deep Time is a browser game about reading rocks. Dig carefully, weigh the evidence, and work out what happened.'),
    h('p', 'Period dates follow the ', h('a', { href: 'https://stratigraphy.org/chart', rel: 'noopener', target: '_blank' }, 'International Chronostratigraphic Chart'), ' of the International Commission on Stratigraphy. Fossil ranges are rounded for play.'),
    h('p', 'Every cliff and fossil is drawn by code from its site code. Nothing you do leaves this device: there are no accounts, trackers or servers.'),
    h('p', 'Made by Flavius Ivasca and built with AI (Claude). Free software under the GNU General Public License, version 3. ', h('a', { href: 'https://github.com/ivascaflavius/deep-time', rel: 'noopener', target: '_blank' }, 'Source code on GitHub'), '.'),
    h('p.muted', `Version ${APP_VERSION}`)]],
  settings: ['Settings', settings],
};

function settings(app) {
  const { data } = store, s = data.settings, pts = data.career.points;
  const toggle = (key, label, sub, after) => {
    const b = h('button.switch', { role: 'switch', 'aria-checked': String(s[key]), onclick: () => { s[key] = !s[key]; b.setAttribute('aria-checked', String(s[key])); after?.(); app.save(); audio.tap(); } }, h('span', h('strong', label), h('small', sub)), h('i'));
    return b;
  };
  const choices = (key, label, base, field) => {
    const list = [base, ...CONFIG.ranks.filter((r) => r[field]).map((r) => ({ id: r[field], at: r.at, rank: r.name }))];
    return h('label.field', h('span', label), h('select', { onchange: (e) => { s[key] = e.target.value; app.save(); app.applySettings(); } },
      list.map((o) => h('option', { value: o.id, selected: s[key] === o.id, disabled: (o.at || 0) > pts }, `${cap(o.id)}${(o.at || 0) > pts ? ` (rank: ${o.rank})` : ''}`))));
  };
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    if (!(await confirmBox('Replace everything here?', 'Importing replaces the museum, career and current site on this device.', 'Import', 'danger'))) return;
    if (store.importText(await f.text())) { app.reloadSave(); toast('Save imported.'); } else toast('That file is not a Deep Time save, or could not be stored.', true);
  } });
  return [
    h('section.entry', toggle('sound', 'Sound', 'Tools, rock and quiet wind', () => { audio.applyMute(); app.applySettings(); }),
      toggle('vibrate', 'Vibration', 'A short buzz when a tool touches bone, where supported'),
      toggle('offset', 'Work above the finger', 'On touch, the tool sits just above your fingertip so you can see it'),
      toggle('left', 'Left-handed layout', 'Mirrors the tools and the side panels', () => app.applySettings())),
    h('section.entry', h('h3', 'Looks'), h('p.muted', 'Earned with career ranks. They never change how a tool works.'),
      h('div.fields', choices('tool', 'Tool handles', { id: 'iron' }, 'tool'), choices('museum', 'Museum halls', { id: 'lamplit' }, 'museum'))),
    canInstall() && h('section.entry', h('h3', 'Install'), h('p.muted', 'Opens like an app, and works offline.'),
      h('button.btn', { onclick: () => (isApple() ? modal({ title: 'Add to your home screen', body: ['Open the browser’s Share menu, then choose Add to Home Screen.'] }) : install()) }, 'Install')),
    h('section.entry', h('h3', 'Your save'), h('p.muted', 'Everything is stored in this browser only. Export a copy before clearing browser data.'), file,
      h('div.row.wrap', h('button.btn', { onclick: () => app.exportSave() }, 'Export'), h('button.btn', { onclick: () => file.click() }, 'Import'),
        h('button.btn.danger', { onclick: async () => { if (await confirmBox('Erase everything?', 'This removes your museum, career, settings and current site. It cannot be undone.', 'Erase', 'danger')) { store.reset(); app.reloadSave(); app.go('menu'); } } }, 'Reset'))),
  ];
}

export function renderPage(root, app, page) {
  const [title, build] = PAGES[page] || PAGES.about;
  fill(root, h('header.bar', h('button.iconbtn', { onclick: () => app.leavePage(), 'aria-label': 'Back' }, icon('back')), h('h1', title)), h('div.scroll', h('div.page.paper', build(app))));
}

