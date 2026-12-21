// Seeded site generator. Deterministic: the same seed and difficulty always give the same site.
import { CONFIG } from '../config.js';
import { stream } from '../rng.js';
import { periodAt, PERIODS } from '../data/periods.js';
import { FOSSILS, MARINE_IDS, LAND_IDS, RARE_KINDS, EGG_GROUPS } from '../data/fossils.js';
import { ROCKS, ROCK_AFFINITY, EXTRA_FINDS, WAY_UP_CLUES } from '../data/rocks.js';
import { isSolved, fullEvidence, minimalEvidence } from '../logic/solver.js';
import { buildStructure } from './structure.js';

const G = CONFIG.generator;
export const DIFFICULTIES = ['easy', 'normal', 'hard'];

/** One attempt at steps 1 to 6 of the algorithm. Returns layers (oldest first) or null. */
function attempt(cfg, strata, fossils) {
  const n = strata.int(...cfg.layers);
  const low = strata.range(...cfg.youngest);
  const span = strata.range(...cfg.span);
  // The youngest layer sits exactly at the lower bound, as the spec's table says ("youngest layer age").
  // Drawing all n ages freely instead leaves the Quaternary out of almost every site.
  const ages = Array.from({ length: n }, (_, i) => (i ? low + strata() * span : low)).sort((a, b) => b - a);
  const dated = strata.shuffle(ages.map((_, i) => i)).slice(0, G.datedLayers);
  const marine = ages.map(() => strata.chance(G.marineChance));
  if (ages[0] > G.maxOldestMa) return null;
  for (let i = 1; i < n; i++) if (ages[i - 1] - ages[i] < G.minGapMy) return null;

  const layers = [];
  for (let i = 0; i < n; i++) {
    const age = ages[i];
    const pool = (marine[i] ? MARINE_IDS : LAND_IDS).filter((id) => FOSSILS[id].from >= age && FOSSILS[id].to <= age);
    const groups = fossils.shuffle(pool).slice(0, G.maxFossilsPerLayer);
    const ash = dated.includes(i);
    if (groups.length < 2 && !ash) return null;
    layers.push({ index: i, age, marine: marine[i], groups, ash });
  }
  return isSolved(fullEvidence(layers)) ? layers : null;
}

/** Resumable search, so the interface can run it in small slices. */
export function createSearch(seed, difficulty) {
  const cfg = G.difficulties[difficulty];
  let sub = 0, tries = 0, total = 0, strata, fossils;
  const reseed = () => {
    const key = sub ? `${seed}#${sub}` : `${seed}`;
    strata = stream(`${key}|${difficulty}`, 'strata');
    fossils = stream(`${key}|${difficulty}`, 'fossils');
    tries = 0;
  };
  reseed();
  return {
    get attempts() { return total; },
    /** Runs up to `count` attempts. Returns the finished site, or null to be called again. */
    step(count) {
      for (let i = 0; i < count; i++) {
        if (tries >= G.maxAttempts) {
          if (++sub > G.maxSubSeeds) throw new Error(`No site found for seed ${seed}`);
          reseed();
        }
        tries++; total++;
        const layers = attempt(cfg, strata, fossils);
        if (layers) return finish(seed, difficulty, layers, { sub, attempts: total });
      }
      return null;
    },
  };
}

export function generateSite(seed, difficulty) {
  const search = createSearch(seed, difficulty);
  let site = null;
  while (!site) site = search.step(500);
  return site;
}

function pickRock(layer, previous, rnd) {
  const options = Object.entries(ROCKS).filter(([, r]) => (r.side === 'marine') === layer.marine && layer.age < (r.maxAge ?? Infinity));
  const weights = options.map(([id, r]) => {
    let w = r.weight;
    for (const g of layer.groups) w *= ROCK_AFFINITY[g]?.[id] ?? 1;
    if (id === previous || (previous && ROCKS[previous].name === r.name)) w *= 0.12; // neighbours should look different
    return w;
  });
  let x = rnd() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) if ((x -= weights[i]) <= 0) return options[i][0];
  return options[options.length - 1][0];
}

const HEAD = ['Vela', 'Karo', 'Tima', 'Bana', 'Oro', 'Mira', 'Sela', 'Doru', 'Petra', 'Luto', 'Cala', 'Neri', 'Arga', 'Istro', 'Zemo', 'Halo', 'Ruma', 'Cerna'];
const MID = ['n', 'r', 'l', 'd', 'th', 'v', 'st', 'm'];
const TAIL = ['ites', 'odon', 'ella', 'ornis', 'aspis', 'ina', 'opsis', 'eras', 'ium', 'ax'];
const EPITHET = ['flavii', 'montana', 'robusta', 'gracilis', 'minor', 'antiqua', 'solitaria', 'ripicola', 'elegans', 'obscura', 'temesiensis', 'lapidea', 'serena', 'nocturna', 'costata', 'insolita'];
const inventName = (rnd) => `${rnd.pick(HEAD)}${rnd.pick(MID)}${rnd.pick(TAIL)} ${rnd.pick(EPITHET)}`;

/** Fossils, rocks, clues and structure for accepted layers. */
export function finish(seed, difficulty, layers, meta = {}) {
  const key = `${seed}|${difficulty}`;
  const detail = stream(key, 'detail');
  let previous = null;
  for (const layer of layers) {
    layer.period = periodAt(layer.age);
    layer.rock ||= pickRock(layer, previous, detail);
    previous = layer.rock;
    layer.env = ROCKS[layer.rock].env;
    layer.ashAt = detail.range(0.35, 0.65);
    layer.extra = detail.chance(G.extraFindChance) ? detail.pick(EXTRA_FINDS[layer.marine ? 'marine' : 'land']) : null;
    layer.wayUp = null;
    layer.fossils = layer.groups.map((group, i) => ({
      id: `${layer.index}-${i}`, group, layer: layer.index,
      artSeed: `${key}|${layer.index}|${group}`,
      species: inventName(detail), rare: null,
    }));
  }

  const rareRnd = stream(key, 'rare');
  if (rareRnd.chance(G.rareChance)) {
    const all = layers.flatMap((l) => l.fossils);
    if (all.length) {
      const f = rareRnd.pick(all);
      const kinds = Object.keys(RARE_KINDS).filter((k) => k !== 'eggs' || EGG_GROUPS.includes(f.group));
      f.rare = rareRnd.pick(kinds);
    }
  }

  const structure = buildStructure(layers, difficulty, stream(key, 'structure'));

  // Hard sites always show two way-up clues, so seeing one does not give the answer away.
  if (difficulty === 'hard') {
    const kinds = detail.shuffle(Object.keys(WAY_UP_CLUES));
    detail.shuffle(layers.map((l) => l.index)).slice(0, 2).forEach((k, i) => { layers[k].wayUp = kinds[i]; });
  }

  const minimal = minimalEvidence(layers);
  const H = CONFIG.hours;
  const budget = Math.max(H.budgetMin, Math.round(minimal.cost * H.budgetFactor));
  return { seed: String(seed), difficulty, layers, structure, minimal, budget, ...meta };
}

/** Bed letters run from the top of the cliff down, the way a geologist meets them. */
export const bedLabel = (site, layerIndex) => String.fromCharCode(65 + site.structure.visible.indexOf(layerIndex));

/** The hand-made teaching site: three beds, two short digs, one date. */
export function tutorialSite() {
  const layers = [
    { index: 0, age: 372, marine: true, groups: ['ammonoid', 'placoderm'], ash: false, rock: 'shale' },
    { index: 1, age: 270, marine: false, groups: [], ash: true, rock: 'dune' },
    { index: 2, age: 84, marine: false, groups: ['flowering', 'dinosaur'], ash: false, rock: 'mudstone' },
  ];
  const site = finish('tutorial', 'easy', layers, { sub: 0, attempts: 1 });
  site.tutorial = true;
  site.budget = CONFIG.hours.tutorialBudget;
  site.given = { '0-0': 'ammonoid', '2-0': 'flowering' }; // already identified by a colleague
  return site;
}

export const periodName = (i) => PERIODS[i].name;
