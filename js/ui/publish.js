// The reveal animation, the results page and sharing.
import { CONFIG } from '../config.js';
import { PERIODS } from '../data/periods.js';
import { FOSSILS, RARE_KINDS } from '../data/fossils.js';
import { ROCKS, ENVIRONMENTS } from '../data/rocks.js';
import { BOUNDARY_NOTES, FEATURE_NOTES, PERIOD_NOTES } from '../data/notes.js';
import { makeCliff } from '../gen/structure.js';
import { stream } from '../rng.js';
import { brokenConstraints, orderValue } from '../logic/scoring.js';
import { stageCanvas, paintSky } from './cliffView.js';
import { h, fill, fitCanvas, reducedMotion, toast } from './dom.js';
import { eventText } from './notebook.js';
import { plate, specimenCanvas } from './painter.js';
import * as audio from '../audio.js';

const { width: W, height: HT, ground: GROUND } = CONFIG.cliff;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/** Plays the site's history from the oldest layer up, then calls done(). */
export function playReveal(root, app, done) {
  const { game } = app, { site } = game, { history, level } = site.structure;
  const canvas = h('canvas.reveal'), caption = h('div.caption', { role: 'status' });
  let stop = false, raf = 0;
  const finish = () => { if (stop) return; stop = true; cancelAnimationFrame(raf); done(); };
  fill(root, canvas, caption, h('button.btn.skip', { onclick: finish }, 'Skip'));
  const cliff = makeCliff(site), box = { x0: -1, x1: W + 1, y0: -0.6, y1: HT }, stills = [];
  const still = (i) => (stills[i] ||= i > history.length ? stageCanvas(site, cliff, box, 22, history.length, true) : stageCanvas(site, cliff, box, 22, i, false));
  const total = history.length + 1, each = (CONFIG.revealSeconds * 1000) / (total + 0.6), calm = reducedMotion();
  const rnd = stream(site.seed, 'visuals'), flakes = Array.from({ length: 70 }, () => [rnd(), rnd(), 0.4 + rnd()]);
  let step = 0, began = null;

  const say = (i) => {
    const e = history[i];
    let title, sub;
    if (!e) { title = 'Today'; sub = 'Weather and rivers cut the cliff you surveyed.'; }
    else if (e.type === 'layer') {
      const l = site.layers[e.layer];
      title = `${PERIODS[l.period].name}, ${Math.round(l.age)} million years ago`;
      sub = `${ENVIRONMENTS[l.env].name}. Bed ${game.label(e.layer)} is laid down${l.ash ? ', and volcanic ash falls' : ''}.`;
    } else [title, sub] = [eventText(game, e.id)[0], { tilt: 'The land tilts.', overturn: 'Folding turns the whole stack upside down.', erosion: 'Erosion cuts the surface. Time passes without a record.', fault: 'The rock breaks and shifts.', dyke: 'Molten rock forces its way up and bakes the edges.' }[e.type]];
    caption.replaceChildren(h('strong', title), h('span', sub));
    if (e && ['fault', 'dyke', 'tilt', 'overturn'].includes(e.type)) audio.thud(); else audio.tap();
  };

  const frame = (now) => {
    if (stop) return;
    if (document.hidden) { began = null; raf = requestAnimationFrame(frame); return; }
    if (began == null) { began = now - (frame.held || 0); say(step); }
    const age = now - began; frame.held = age;
    const t = Math.min(1, age / each), q = calm ? 1 : ease(Math.min(1, t * 1.25));
    const dpr = fitCanvas(canvas, CONFIG.pixelRatioCap), c = canvas.getContext('2d'), w = canvas.width / dpr, hh = canvas.height / dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintSky(c, w, hh);
    const s = Math.min(w / (box.x1 - box.x0), (hh - 96) / (box.y1 - box.y0)), iw = (box.x1 - box.x0) * s, ih = (box.y1 - box.y0) * s;
    const ox = (w - iw) / 2, oy = Math.max(8, (hh - 96 - ih) / 2), Y = (y) => oy + (box.y1 - y) * s, e = history[step];
    c.save(); c.beginPath(); c.rect(ox, oy, iw, ih); c.clip();
    const put = (i) => c.drawImage(still(i), ox, oy, iw, ih);
    const clipped = (a, b, fn) => { c.save(); c.beginPath(); c.rect(ox, a, iw, b - a); c.clip(); fn(); c.restore(); };
    if (e?.type === 'layer') {
      const l = site.layers[e.layer], y0 = level[e.layer] - 0.8, y1 = level[e.layer + 1] + (e.cutLater ? 3 : 0.8);
      put(step);
      if (l.marine) { const top = Y(level[e.layer + 1] + 2.4 * Math.sin(Math.PI * Math.min(1, t * 1.05))); c.fillStyle = l.env === 'shallow' ? 'rgba(66,140,150,.42)' : 'rgba(30,66,92,.55)'; c.fillRect(ox, top, iw, oy + ih - top); put(step); }
      clipped(Y(y0 + (y1 - y0) * q), oy + ih, () => put(step + 1));
      l.groups.forEach((g, i) => { c.globalAlpha = Math.sin(Math.PI * t) * 0.9; const z = s * 2.1, x = ox + iw * (0.2 + i * 0.3) + Math.sin(t * 3 + i) * 8; c.drawImage(plate(g), x - z / 2, Y(level[e.layer + 1] + 2) - z / 2, z, z); });
      c.globalAlpha = 1;
      if (l.ash && !calm) { c.fillStyle = 'rgba(228,222,206,.8)'; for (const [a, b, z] of flakes) { const y = b + t * 1.6 * z - 0.6; if (y > 0 && y < 1) c.fillRect(ox + a * iw, oy + y * (Y(level[e.layer]) - oy), 2 * z + 1, 2 * z + 1); } }
    } else if (e?.type === 'erosion' || !e) {
      const top = e ? level[e.after + 1] + 4 : HT, low = e ? level[e.after + 1] - 0.8 : GROUND - 0.9, cut = Y(top + (low - top) * q);
      clipped(cut, oy + ih, () => put(step));
      clipped(oy, cut, () => put(step + 1));
    } else if (e.type === 'dyke') {
      put(step); clipped(Y(q * GROUND * 1.1), oy + ih, () => put(step + 1));
    } else {
      const spin = e.type === 'tilt' && !calm ? -e.angle * q : 0, shake = e.type === 'fault' && t < 0.4 && !calm ? Math.sin(t * 130) * 3 : 0;
      c.save();
      c.translate(ox + iw / 2 + shake, Y(e.py ?? GROUND / 2));
      if (e.type === 'overturn' && !calm) c.scale(1, Math.cos(Math.PI * q)); else c.rotate(spin);
      c.translate(-(ox + iw / 2), -Y(e.py ?? GROUND / 2));
      put(step); c.restore();
      c.globalAlpha = Math.max(0, (q - 0.7) / 0.3); put(step + 1); c.globalAlpha = 1;
    }
    c.restore();
    if (t >= 1) { step++; frame.held = 0; began = null; if (step >= total) { finish(); return; } }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return finish;
}

function realWorldNote(site) {
  const present = site.layers.map((l) => PERIODS[l.period].id), r = stream(site.seed, 'visuals'), options = [];
  for (const b of BOUNDARY_NOTES) if (present.includes(b.between[0]) && present.includes(b.between[1])) options.push(b.text, b.text);
  if (site.structure.breaks.length) options.push(FEATURE_NOTES.unconformity);
  if (site.structure.hasFault) options.push(FEATURE_NOTES.fault);
  if (site.structure.hasDyke) options.push(FEATURE_NOTES.dyke);
  if (site.structure.overturned) return FEATURE_NOTES.overturned;
  for (const p of new Set(present)) options.push(PERIOD_NOTES[p]);
  return r.pick(options);
}

export function shareText(game, url) {
  const { site, s } = game;
  const rows = site.structure.visible.map((k) => {
    const a = s.answers[k] || {}, off = a.period == null ? 9 : Math.abs(a.period - site.layers[k].period);
    return (off === 0 ? '🟩' : off === 1 ? '🟨' : '🟥') + (a.env === site.layers[k].env ? '🟩' : '🟥');
  });
  const name = site.seed.startsWith('daily-') ? `daily site ${site.seed.slice(6)}` : `site ${site.seed} (${site.difficulty})`;
  return `Deep Time, ${name}: ${s.done.total}/100\n${rows.join('\n')}\n${url}`;
}
export async function share(text) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Copied to the clipboard.'); }
  catch {
    const area = h('textarea.offscreen', { value: text }); document.body.append(area); area.select();
    const ok = document.execCommand('copy'); area.remove();
    toast(ok ? 'Copied to the clipboard.' : 'Copying is blocked in this browser.', !ok);
  }
}

export function renderResults(root, app, extra) {
  const { game } = app, { site, s } = game, r = s.done;
  const names = { periods: 'Periods', environments: 'Environments', order: 'Order of events', specimens: 'Best three specimens' };
  const layer = (k) => {
    const l = site.layers[k], a = s.answers[k] || {}, off = a.period == null ? 9 : Math.abs(a.period - l.period);
    const mark = off === 0 ? ['Right', 'good'] : off === 1 ? ['One period out', 'near'] : [a.period == null ? 'Not answered' : 'Wrong', 'bad'];
    const conf = a.period == null ? '' : ` (${a.confidence || 'likely'})`;
    return h('section.entry', h('div.row', h('span.badge', game.label(k)), h('h3', `${PERIODS[l.period].name}, ${l.age.toFixed(1)} Ma`), h(`span.mark.${mark[1]}.right`, mark[0])),
      h('p', h('strong', 'You said: '), a.period == null ? 'no period' : PERIODS[a.period].name, conf, ', ', a.env ? ENVIRONMENTS[a.env].name.toLowerCase() : 'no environment', a.env === l.env ? '.' : `. It was: ${ENVIRONMENTS[l.env].name.toLowerCase()}.`),
      h('p', h('strong', 'The evidence: '), game.explain(k), ' ', ROCKS[l.rock].proves),
      off !== 0 && h('p.clue', game.missing(k)));
  };
  let order = null;
  if (site.difficulty !== 'easy') {
    const broken = brokenConstraints(s.order, site.structure), ok = s.sorted && orderValue(s.order, site.structure) === 1;
    const say = (id) => { const [t, sub] = eventText(game, id); return id[0] === 'E' ? `${t.toLowerCase()} that ${sub}` : t.toLowerCase().replace(/^bed (\w)/, (_, x) => `Bed ${x.toUpperCase()}`); };
    order = h('section.entry', h('h3', 'Order of events'), ok ? h('p', 'Your order fits everything the rocks can prove.') : !s.sorted ? h('p', 'You did not put the events in order.')
      : h('ul.notes', broken.slice(0, 4).map(([a, b]) => h('li', `First: ${say(a)}. After that: ${say(b)}.`)), broken.length > 4 && h('li', `${broken.length - 4} more pairs were the wrong way round.`)));
  }
  const pieces = extra.specimens;
  fill(root, h('div.page.paper',
    h('div.score', h('span.stamp', String(r.total)), h('div', h('h2', r.total >= 90 ? 'A landmark paper' : r.total >= 70 ? 'Accepted for publication' : r.total >= 45 ? 'Accepted with corrections' : 'The reviewers have questions'),
      h('p.muted', site.tutorial ? 'Training site: no career points' : extra.first ? `+${r.total} career points` : 'Already published once, so no new career points'))),
    extra.rankUp && h('p.clue', h('strong', `New rank: ${extra.rankUp.name}. `), `Unlocked: ${extra.rankUp.unlocks.toLowerCase()}.`),
    h('dl.parts', Object.entries(r.parts).map(([k, p]) => [h('dt', names[k]), h('dd', h('meter', { min: 0, max: p.max, value: Math.max(0, p.got), 'aria-label': names[k] }), ` ${Math.round(p.got * 10) / 10} / ${p.max}`)])),
    site.structure.visible.map(layer), order,
    pieces.length ? h('section.entry', h('h3', site.tutorial || extra.first ? 'Added to your museum' : 'Your specimens'), h('div.plates', pieces.map((m) => h('figure.plate', specimenCanvas(m, 192), h('strong', m.species), h('span', `${FOSSILS[m.group].one}, quality ${Math.round(m.q * 100)}%${m.rare ? `. ${RARE_KINDS[m.rare].name}` : ''}`))))) : h('p.muted', 'You identified no fossils here, so nothing goes to the museum.'),
    h('section.entry', h('h3', 'In the real world'), h('p', realWorldNote(site))),
    h('div.row.wrap.pad',
      h('button.btn.primary', { onclick: () => app.go('select') }, 'Choose the next site'),
      !site.tutorial && h('button.btn', { onclick: () => share(shareText(game, app.siteUrl(site))) }, 'Share result'),
      h('button.btn', { onclick: () => app.go('museum') }, 'Museum'),
      h('button.btn', { onclick: () => app.go('reveal', { replay: true }) }, 'Watch again'),
      h('button.btn', { onclick: () => app.go('menu') }, 'Main menu'))));
  root.scrollTop = 0;
}
