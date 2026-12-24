// Boot and state machine.
// MENU, SELECT, SURVEY, EXCAVATE, DATING, NOTEBOOK (a sheet on phones), REVEAL, RESULTS, MUSEUM, PAGE, plus PAUSED over play.
import { CONFIG } from './config.js';
import { createSearch, tutorialSite, generateSite, DIFFICULTIES } from './gen/site.js';
import { makeCliff } from './gen/structure.js';
import { Game, formatHours } from './game.js';
import { isUnlocked, rankFor } from './logic/scoring.js';
import { FOSSILS } from './data/fossils.js';
import { LESSONS } from './data/notes.js';
import * as store from './storage.js';
import * as audio from './audio.js';
import { $, h, fill, icon, modal, confirmBox, toast } from './ui/dom.js';
import { CliffView, stageCanvas } from './ui/cliffView.js';
import { PrepView } from './ui/prep.js';
import { renderCard, structureTap } from './ui/survey.js';
import { renderDating } from './ui/dating.js';
import { renderNotebook } from './ui/notebook.js';
import { playReveal, renderResults } from './ui/publish.js';
import { renderMuseum } from './ui/museum.js';
import { renderMenu, renderSelect, renderPage, siteName, today } from './ui/pages.js';
import { renderCoach } from './ui/tutorial.js';
import { createNavigation } from './navigation.js';
import { startUpdates, lookForUpdate, switchToUpdate } from './updates.js';
import { APP_VERSION } from './version.js';

document.documentElement.dataset.version = APP_VERSION; // for errors.js

const PLAY = ['survey', 'excavate', 'dating'];
const SCREENS = { menu: 'menu', select: 'select', survey: 'play', excavate: 'play', dating: 'play', reveal: 'reveal', results: 'reveal', museum: 'museum', page: 'page' };

const app = {
  state: null, game: null, selected: null, noteOpen: false, stopReveal: null, dating: null, extra: null,

  // --- state machine
  go(state, params = {}) {
    if (this.state === 'excavate' && state !== 'excavate') this.prep.close();
    if (this.state === 'reveal') { const stop = this.stopReveal; this.stopReveal = null; stop?.cancel(); }
    if (this.state === 'dating') this.dating = null;
    this.back = this.state;
    this.state = state;
    document.body.dataset.state = state;
    document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === `screen-${SCREENS[state]}`));
    audio.setWind(['survey', 'reveal'].includes(state));
    this.setNote(false);
    if (!PLAY.includes(state) && state !== 'results' && state !== 'reveal' && state !== 'page') history.replaceState(history.state, '', location.pathname);
    this[`show_${state}`]?.(params);
  },
  show_menu() { renderMenu($('#screen-menu'), this); lookForUpdate(); },
  async update() { if (!(await switchToUpdate())) toast('Close the other Deep Time tabs first, then update.', true); },
  show_select({ shared } = {}) { renderSelect($('#screen-select'), this, shared); },
  show_museum() { this.met('absence'); renderMuseum($('#screen-museum'), this); },
  show_page({ page }) { this.page = page; renderPage($('#screen-page'), this, page); },
  leavePage() { this.go(this.back && !['page', 'reveal', 'results', ...PLAY].includes(this.back) ? this.back : 'menu'); },

  show_survey({ select } = {}) {
    this.game.s.view = { name: 'survey' };
    if (select !== undefined) this.selected = select;
    $('#cliff').hidden = false; $('#block').hidden = true; $('#dating').hidden = true; $('#meters').hidden = true;
    this.cliff.selected = this.selected; this.cliff.mask = null;
    renderCard($('#card'), this, this.selected);
    this.tools(); this.changed();
    this.cliff.resize();
  },
  show_excavate({ id }) {
    this.game.s.view = { name: 'excavate', id };
    this.selected = this.game.fossils[id].layer;
    $('#cliff').hidden = true; $('#block').hidden = false; $('#dating').hidden = true; $('#card').hidden = true; $('#meters').hidden = false;
    this.met('diagnostic');
    if (FOSSILS[this.game.fossils[id].group].magnify > 4) this.met('microfossil');
    this.tools(); this.changed();
    this.prep.open(this.game, id);
    this.onDig();
  },
  show_dating({ layer }) {
    this.game.s.view = { name: 'dating', layer };
    this.selected = layer;
    $('#cliff').hidden = true; $('#block').hidden = true; $('#dating').hidden = false; $('#card').hidden = true; $('#meters').hidden = true;
    this.met('carbon14');
    this.tools(); this.changed();
    this.dating = renderDating($('#dating'), this, layer);
  },
  show_reveal({ replay } = {}) {
    let live = true;
    const skip = playReveal($('#screen-reveal'), this, () => { if (live) { live = false; this.go('results'); } });
    this.stopReveal = { cancel: () => { if (live) { live = false; skip(); } } };
    if (!replay) audio.stamp();
  },
  show_results() {
    this.extra ||= this.results(false, null);
    renderResults($('#screen-reveal'), this, this.extra);
  },

  // --- play screen pieces
  tools() {
    const bar = $('#tools'), btn = (ic, label, fn, extra = {}) => h('button.tool', { onclick: fn, ...extra }, icon(ic), h('span', label));
    if (this.state === 'survey') {
      bar.replaceChildren(btn('book', 'Notebook', () => this.setNote(true), { className: 'tool sheet-only' }), btn('minus', 'Zoom out', () => this.cliff.zoomBy(1 / 1.5)), btn('plus', 'Zoom in', () => this.cliff.zoomBy(1.5)), btn('stamp', 'Publish', () => this.askPublish()));
    } else if (this.state === 'excavate') {
      bar.replaceChildren(btn('back', 'Cliff', () => this.go('survey')),
        ...Object.entries(CONFIG.dig.tools).map(([id, t]) => btn(id, t.short, () => { this.prep.tool = id; audio.tap(); this.tools(); }, { 'aria-pressed': String(this.prep.tool === id), 'aria-label': `${t.name}${id === 'hammer' ? ': fast, breaks bone' : id === 'scribe' ? ': precise, light damage' : ': gentle, never damages'}` })),
        btn('book', 'Notes', () => this.setNote(true), { className: 'tool sheet-only' }));
    } else bar.replaceChildren(btn('back', 'Cliff', () => this.go('survey')), btn('book', 'Notebook', () => this.setNote(true), { className: 'tool sheet-only' }));
  },
  changed() {
    if (!this.game) return;
    this.onHours();
    renderNotebook($('#notebook'), this);
    if (this.state === 'survey') { renderCard($('#card'), this, this.selected); this.framed(); }
    this.side();
    renderCoach($('#coach'), this);
    this.save();
  },
  side() {
    const { site } = this.game, recent = Object.entries(store.data.career.sites).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 6);
    fill($('#side'), h('h2', siteName(site.seed)), h('p.muted', `${site.difficulty}, ${site.layers.length} beds, ${formatHours(site.budget)} of field time (${CONFIG.hours.perDay} h days)`),
      h('ol.bedlist', site.structure.visible.map((k) => h('li', h('button.link', { onclick: () => { if (this.state !== 'survey') this.go('survey', { select: k }); else this.selectLayer(k); } }, `Bed ${this.game.label(k)}`), h('span.muted', this.game.isOpen(k) ? ' quarry open' : '')))),
      recent.length ? h('h3', 'Recent sites') : '', recent.length ? h('ul.recent', recent.map(([key, r]) => h('li', key.split('|')[0], h('span.right', `${r.score}`)))) : '');
  },
  onHours() {
    const g = this.game; if (!g) return;
    $('#hours').textContent = `${formatHours(g.left)} left`;
    $('#hourbar').style.transform = `scaleX(${g.left / g.site.budget})`;
    const low = g.left <= CONFIG.hours.lowWarning;
    $('#topbar').classList.toggle('low', low);
    if (low && !g.s.warned) { g.s.warned = true; if (g.left > 0) toast(`Only ${formatHours(g.left)} of field time left.`, true); }
  },
  onDig() {
    const st = this.prep.stats, id = this.prep.id, done = this.game.s.ids[id], pct = (x) => `${Math.floor(x * 100)}%`, need = CONFIG.dig.identifyAt;
    const named = done?.g ? FOSSILS[done.g].one : done?.pair ? done.pair.map((g) => FOSSILS[g].one).join(' or ') : null, rare = this.prep.rareNote();
    fill($('#meters'), 
      h('div.meterline', h('strong', this.prep.title()), h('span', named ? named : `Key features ${pct(st.diagExposed)}`), h('span', `Cleaned ${pct(st.exposed)}`), h(st.damage > 0.08 ? 'span.bad' : 'span', `Damage ${pct(st.damage)}`)),
      !named ? h('div.progress', { role: 'progressbar', 'aria-label': 'Key features exposed', 'aria-valuenow': Math.round(st.diagExposed * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: `transform:scaleX(${Math.min(1, st.diagExposed)})` }), h('b', { style: `left:${need * 100}%` })) : '',
      rare ? h('p.clue', `${rare.name}. ${rare.note}`) : '',
      h('div.row.wrap',
        !named || (done?.pair && !this.prep.ruined) ? h('button.btn.primary', { disabled: !this.prep.ready, onclick: () => this.prep.identify() }, this.prep.ready ? 'Identify' : `Identify at ${need * 100}%`) : '',
        this.prep.ruined ? h('button.btn', { onclick: () => this.prep.replace() }, `Second specimen (${CONFIG.hours.replacement} h)`) : ''));
    this.changed();
  },
  onIdentified(leave) {
    this.met('indexfossil');
    if (leave) this.go('survey'); else this.onDig();
  },
  outOfHours() {
    if (this.toldOut) return;
    this.toldOut = true;
    setTimeout(async () => {
      this.toldOut = false;
      if (this.state !== 'excavate') return;
      this.prep.finish();
      const go = await modal({ title: 'The field season is over', body: ['No hours are left to dig or sample. Your notebook stays open, so take your time over the evidence before you publish.'], buttons: [{ label: 'Stay here', value: null }, { label: 'Open the notebook', value: true, kind: 'primary' }] });
      if (go) { this.go('survey'); this.setNote(true); }
    });
  },
  /** Keeps the selected bed in view above the card. */
  framed() {
    const card = $('#card'), across = !card.hidden && card.offsetWidth > $('#stage').offsetWidth * 0.65;
    this.cliff.keepClear(across ? card.offsetHeight + 16 : 0);
  },
  selectLayer(k) { this.selected = k; this.cliff.select(k); renderCard($('#card'), this, k); this.framed(); renderCoach($('#coach'), this); if (k != null) this.met('superposition'); },
  setNote(open) {
    this.noteOpen = open;
    document.body.classList.toggle('note-open', open);
    if (open) { renderNotebook($('#notebook'), this); this.met('period'); }
  },
  closeNotebook() { this.setNote(false); },
  showInNotebook(k) { this.setNote(true); const el = $(`#entry-${k}`); el?.scrollIntoView({ block: 'start' }); },
  showOnCliff(k) { this.setNote(false); if (this.state !== 'survey') this.go('survey', { select: k }); else this.selectLayer(k); },

  // --- starting, resuming and finishing sites
  async start(seed, d, lesson) {
    const c = store.data.current;
    if (c && c.seed === seed && c.d === d && !c.done) { this.resume(); return; }
    if (c && !c.done && (c.spent > 0 || c.quarries.length)) {
      if (!(await confirmBox('Leave your current site?', `${siteName(c.seed)} is unfinished. Starting another site discards its progress.`, 'Start the new site', 'danger'))) return;
    }
    const site = seed === 'tutorial' ? tutorialSite() : await this.search(() => createSearch(seed, d)).catch(() => null);
    if (!site) return; // search() has said why
    this.begin(new Game(site));
    if (lesson) { const L = LESSONS[lesson]; if (!store.data.lessons.includes(lesson)) store.data.lessons.push(lesson); this.save(); await modal({ title: L.title, body: [L.text], buttons: [{ label: 'Start digging', value: 1, kind: 'primary' }] }); }
  },
  /** Early random sites each lean on one new idea, so pick a cliff that needs it. */
  startRandom(d) {
    if (!isUnlocked(d, store.data.career.points)) return;
    const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', bytes = crypto.getRandomValues(new Uint8Array(6));
    const code = [...bytes].map((b) => letters[b % letters.length]).join('');
    const queue = d === 'easy' ? ['superposition', 'indexfossil', 'dating', 'environments'] : ['unconformity', 'cutting'];
    const lesson = queue.find((q) => !store.data.lessons.includes(q));
    let seed = code;
    if (lesson === 'cutting') for (let i = 0; i < 40; i++) { const s = generateSite(seed, d).structure; if (s.hasFault || s.hasDyke) break; seed = code.slice(0, 4) + letters[i % letters.length] + letters[(i * 7 + 3) % letters.length]; }
    return this.start(seed, d, lesson);
  },
  /** Runs the generator in small slices behind a short survey screen. */
  search(make) {
    return new Promise((resolve, reject) => {
      const veil = $('#veil'); veil.hidden = false;
      const job = make(), t0 = performance.now(); let site = null;
      const tick = () => {
        try {
          const end = performance.now() + 8;
          while (!site && performance.now() < end) site = job.step(20);
        } catch (e) { veil.hidden = true; toast('No cliff could be built from that code. Try another.', true); reject(e); return; }
        if (site && performance.now() - t0 > 450) { veil.hidden = true; resolve(site); } else setTimeout(tick, 0);
      };
      tick();
    });
  },
  begin(game) {
    this.game = game; this.selected = null; this.extra = null;
    store.data.current = game.s;
    this.prep.tool = 'hammer';
    this.cliff.setGame(game);
    if (!game.site.tutorial) history.replaceState(history.state, '', `?seed=${encodeURIComponent(game.site.seed)}&d=${game.site.difficulty}`);
    const s = game.site.structure;
    if (s.breaks.length) this.met('unconformity'); if (s.tilted) this.met('tilting');
    if (s.hasFault) this.met('fault'); if (s.hasDyke) this.met('dyke'); if (s.hasFault || s.hasDyke) this.met('crosscutting');
    if (game.site.layers.some((l) => l.wayUp)) this.met('wayup'); if (s.overturned) this.met('overturned');
    if (game.s.done) { this.go('results'); return; }
    const v = game.s.view || {};
    if (v.name === 'excavate' && game.fossils[v.id] && game.isOpen(game.fossils[v.id].layer)) this.go('excavate', { id: v.id });
    else if (v.name === 'dating' && v.layer in game.s.dates && game.s.dates[v.layer] == null) this.go('dating', { layer: v.layer });
    else this.go('survey');
  },
  resume() { if (this.game && this.game.s === store.data.current) this.begin(this.game); else this.begin(Game.load(store.data.current)); },

  async askPublish() {
    const { game } = this, n = game.site.layers.length, a = Object.values(game.s.answers), empty = n - a.filter((x) => x.period != null).length, noEnv = n - a.filter((x) => x.env).length;
    const body = [];
    if (empty) body.push(`${empty} bed${empty > 1 ? 's have' : ' has'} no period yet.`);
    if (noEnv) body.push(`${noEnv} bed${noEnv > 1 ? 's have' : ' has'} no environment yet.`);
    if (game.site.difficulty !== 'easy' && !game.s.sorted) body.push('You have not put the events in order.');
    if (game.left >= 1) body.push(`You still have ${formatHours(game.left)} of field time.`);
    body.push('Publishing is final for this site.');
    if (!(await confirmBox('Publish your findings?', body, 'Publish'))) return;
    game.publish();
    this.extra = this.record();
    this.met('extinction');
    this.save();
    this.go('reveal');
  },
  results(first, rankUp) {
    const { game } = this;
    return { first, rankUp, specimens: game.site.layers.flatMap((l) => l.fossils).filter((f) => game.s.digs[f.id]?.map && game.s.ids[f.id]).map((f) => this.specimen(f)) };
  },
  specimen(f) {
    const { site, s } = this.game, d = s.digs[f.id], l = site.layers[f.layer];
    return { seed: site.seed, d: site.difficulty, id: f.id, group: f.group, art: d.plain ? `${f.artSeed}|again${d.n}` : f.artSeed, plain: !!d.plain, rare: d.rare || null, map: d.map, q: d.q, period: l.period, rock: l.rock, species: f.species };
  },
  record() {
    const { game } = this, { site, s } = game, { data } = store, key = `${site.seed}|${site.difficulty}`;
    const first = !(key in data.career.sites) && !site.tutorial;
    const before = rankFor(data.career.points);
    if (first) { data.career.sites[key] = { score: s.done.total, at: Date.now() }; data.career.points += s.done.total; }
    if (site.seed === `daily-${today()}` && !data.daily[today()]) data.daily[today()] = { score: s.done.total };
    const after = rankFor(data.career.points), extra = this.results(first, after > before ? CONFIG.ranks[after] : null);
    if (first || (site.tutorial && !data.museum.some((m) => m.seed === 'tutorial'))) data.museum.push(...extra.specimens);
    if (site.tutorial) data.tutorialDone = true;
    return extra;
  },
  finishTutorial() { store.data.tutorialDone = true; this.save(); },

  // --- odds and ends
  siteUrl(site) { return `${location.origin}${location.pathname}?seed=${encodeURIComponent(site.seed)}&d=${site.difficulty}`; },
  met(key) {
    const list = store.data.glossary;
    if (list.includes(key)) return;
    list.push(key);
    store.save();
  },
  save() { return store.save(); },
  exportSave() {
    if (this.prep.stroke) this.prep.finish();
    const url = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' }));
    h('a', { href: url, download: `deep-time-save-${today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  reloadSave() { this.game = null; this.applySettings(); if (this.state === 'page') this.show_page({ page: this.page }); },
  applySettings() {
    document.body.classList.toggle('left', store.data.settings.left);
    const m = $('#mute'); m.replaceChildren(icon(store.data.settings.sound ? 'sound' : 'mute')); m.setAttribute('aria-label', store.data.settings.sound ? 'Mute' : 'Turn sound on');
  },
  async pause() {
    this.paused = true; audio.pause();
    const v = await modal({ title: 'Paused', body: ['Your site is saved. There is no clock: hours only pass when you act.'], buttons: [{ label: 'Main menu', value: 'menu' }, { label: 'Resume', value: null, kind: 'primary' }] });
    this.paused = false; audio.resume();
    if (v) this.go(v);
  },
  resize() { this.cliff.resize(); this.prep.resize(); this.dating?.resize(); },
};

const BACK = {
  'close-dialog': () => [...document.querySelectorAll('dialog[open]')].at(-1).close(),
  'close-notebook': () => app.setNote(false),
  cliff: () => app.go('survey'),
  pause: () => app.pause(),
  results: () => app.go('results'),
  menu: () => app.go('menu'),
  'leave-page': () => app.leavePage(),
};
const navigation = createNavigation({
  where: () => ({ state: app.state, dialog: !!document.querySelector('dialog[open]'), note: app.noteOpen }),
  act: (action) => BACK[action](),
});

function makeBackdrop() {
  const c = h('canvas.backdrop', { 'aria-hidden': 'true' });
  setTimeout(() => {
    const site = generateSite(today(), 'hard'), ratio = Math.max(0.5, Math.min(2.4, innerWidth / innerHeight)), half = 8.4 * ratio;
    const pic = stageCanvas(site, makeCliff(site), { x0: 5 - half, x1: 5 + half, y0: 0, y1: 16.8 }, Math.min(30, Math.sqrt(260000 / (half * 2 * 16.8))));
    c.width = pic.width; c.height = pic.height; c.getContext('2d').drawImage(pic, 0, 0); c.classList.add('ready');
  }, 30);
  return c;
}

function boot() {
  let told = false;
  store.onStorageProblem((kind) => {
    if (told) return; told = true;
    setTimeout(() => {
      if (kind === 'full') modal({ title: 'Storage is full', body: ['This browser has no room left to save. Your current site is still open, but closing the page would lose the latest changes. Export a copy now, then clear some space.'], buttons: [{ label: 'Later', value: null }, { label: 'Export a copy', value: 1, kind: 'primary' }] }).then((v) => { told = false; if (v) app.exportSave(); });
      else if (kind === 'unreadable') modal({ title: 'An older save could not be read', body: ['It has been kept as a backup in this browser, and a new save has been started.'] });
      else toast('This browser is blocking storage, so progress will not be kept.', true);
    });
  });
  store.load();
  app.cliff = new CliffView($('#cliff'), (hit) => { audio.tap(); if (hit.dyke || hit.crack) structureTap(app, hit); if (hit.layer != null || !hit.dyke) app.selectLayer(hit.layer ?? null); });
  app.prep = new PrepView($('#block'), app);
  app.backdrop = makeBackdrop();
  app.applySettings();
  $('#pause').append(icon('menu')); $('#pause').onclick = () => app.pause();
  $('#mute').onclick = () => { store.data.settings.sound = !store.data.settings.sound; audio.applyMute(); app.applySettings(); app.save(); };

  addEventListener('pointerdown', () => { if (!app.paused) audio.unlock(); if (app.state === 'survey') audio.setWind(true); }, { capture: true });
  const away = () => { audio.pause(); if (app.prep.stroke) app.prep.finish(); if (app.game) app.save(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else { if (!app.paused) { audio.resume(); app.prep.wake(); } if (app.state === 'menu') lookForUpdate(); } });
  addEventListener('app-broken', () => audio.pause());
  // The screen, the notebook and dialogs all show on <body>.
  new MutationObserver(navigation.refresh).observe(document.body, { childList: true, attributes: true, attributeFilter: ['data-state', 'class'] });
  startUpdates(() => { if (app.state === 'menu') renderMenu($('#screen-menu'), app); });
  addEventListener('blur', away);
  addEventListener('focus', () => { if (!app.paused) audio.resume(); });
  addEventListener('pagehide', away);
  new ResizeObserver(() => app.resize()).observe($('#stage'));

  const q = new URLSearchParams(location.search), seed = store.cleanSeed(q.get('seed')), d = DIFFICULTIES.includes(q.get('d')) ? q.get('d') : 'normal';
  const c = store.data.current;
  if (c && ((seed && c.seed === seed && c.d === d) || (!seed && !c.done && c.tutorial && c.spent > 0))) {
    try { app.resume(); return; } catch (e) { console.warn(e); }
  }
  if (seed && seed !== 'tutorial') app.go('select', { shared: { seed, d } }); else app.go('menu');
}
boot();
