// The card that describes the selected bed, over the cliff.
import { CONFIG } from '../config.js';
import { ROCKS, ENVIRONMENTS, WAY_UP_CLUES } from '../data/rocks.js';
import { FOSSILS } from '../data/fossils.js';
import { h, fill, icon, toast } from './dom.js';
import { blockName } from '../game.js';
import * as audio from '../audio.js';

const H = CONFIG.hours;

export function wayUpText(site, k) {
  const c = site.layers[k].wayUp && WAY_UP_CLUES[site.layers[k].wayUp];
  return c ? { name: c.name, text: `${c.name}: ${site.structure.overturned ? c.down : c.up}.`, why: c.why } : null;
}

export function renderCard(root, app, k) {
  if (k == null) { root.replaceChildren(); root.hidden = true; return; }
  const { game } = app, { site, s } = game, l = site.layers[k], rock = ROCKS[l.rock], open = game.isOpen(k), up = wayUpText(site, k);
  const act = (label, cost, fn, kind = '') => h(`button.btn${kind}`, { onclick: fn, disabled: !game.can(cost) }, `${label} (${cost} h)`);

  const blocks = open ? l.fossils.map((f) => {
    const id = s.ids[f.id], q = game.specimenQuality(f.id);
    const text = id?.g ? FOSSILS[id.g].one : id?.pair ? id.pair.map((g) => FOSSILS[g].one).join(' or ') : s.digs[f.id] ? 'partly cleaned' : 'something is showing';
    return h('button.block', { onclick: () => app.go('excavate', { id: f.id }) },
      h('strong', `Block ${blockName(f)}`), h('span', text), h('small', id?.given ? 'identified by a colleague' : q ? `quality ${Math.round(q * 100)}%` : 'tap to dig'));
  }) : [];

  fill(root, 
    h('div.row', h('span.badge', game.label(k)), h('h3', rock.name), h('button.iconbtn.right', { onclick: () => app.selectLayer(null), 'aria-label': 'Close' }, icon('close'))),
    h('p', rock.surface, ' ', h('span.muted', `Could be: ${rock.maybe.map((e) => ENVIRONMENTS[e].name.toLowerCase()).join(', or ')}.`)),
    up && h('p.clue', up.text, ' ', h('span.muted', up.why)),
    open && h('p.clue', 'Fresh rock: ', rock.clue.toLowerCase(), ' ', h('span.muted', rock.proves)),
    open && !l.fossils.length && h('p.muted', 'No fossils in this quarry.'),
    open && l.extra && h('p.muted', `Also here: ${l.extra.toLowerCase()}. Not useful for dating.`),
    blocks.length ? h('div.blocks', blocks) : null,
    h('div.row.wrap',
      !open && act('Open a quarry', H.quarry, () => {
        if (!game.openQuarry(k)) return;
        audio.thud(); app.met('environment'); app.met('matrix'); if (l.ash) app.met('ashbed');
        app.cliff.quarryOpened(k); app.changed();
      }, '.primary'),
      open && l.ash && !(k in s.dates) && act('Sample the ash bed', H.dating, () => {
        if (!game.sampleAsh(k)) return;
        app.changed(); app.go('dating', { layer: k });
      }, '.primary'),
      open && l.ash && k in s.dates && s.dates[k] == null && h('button.btn.primary', { onclick: () => app.go('dating', { layer: k }) }, 'Read the ash date'),
      open && s.dates[k] != null && h('p.clue', `Ash bed dated: ${s.dates[k].toFixed(1)} Ma ± ${(s.dates[k] * CONFIG.generator.dateTolerance).toFixed(1)}`),
      h('button.btn', { onclick: () => app.showInNotebook(k) }, 'Notebook entry')),
    game.left <= 0 ? h('p.muted', 'No field hours left. You can still work in the notebook and publish.') : null);
  root.hidden = false;
}

export function structureTap(app, hit) {
  if (hit.dyke) { app.met('dyke'); toast('Dark igneous rock, once molten. It is younger than whatever it cuts.'); }
  else if (hit.crack) { app.met('fault'); toast('A fault. The beds on each side no longer line up.'); }
}
