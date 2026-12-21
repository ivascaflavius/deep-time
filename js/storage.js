import { CONFIG } from './config.js';
import { FOSSILS } from './data/fossils.js';

const blank = () => ({
  schemaVersion: CONFIG.schemaVersion,
  settings: { sound: true, vibrate: true, left: false, offset: true, museum: 'lamplit', tool: 'iron' },
  career: { points: 0, sites: {} },   // sites: "seed|d" -> { score, at }
  museum: [],
  daily: {},                          // date -> { score, share }
  glossary: [],
  lessons: [],
  tutorialDone: false,
  current: null,
});

export let data = blank();
let problem = () => {};
export const onStorageProblem = (fn) => { problem = fn; };

export const cleanSeed = (text) => String(text ?? '').trim().replace(/[^A-Za-z0-9-]/g, '').slice(0, 32);
const isObject = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** Accepts anything and returns a complete, safe save, or null if it is not one of ours. */
export function sanitise(raw) {
  if (!isObject(raw) || raw.schemaVersion !== CONFIG.schemaVersion) return null;
  const d = blank();
  if (isObject(raw.settings)) for (const k of Object.keys(d.settings)) if (typeof raw.settings[k] === typeof d.settings[k]) d.settings[k] = raw.settings[k];
  if (isObject(raw.career)) {
    d.career.points = Math.max(0, Number(raw.career.points) || 0);
    if (isObject(raw.career.sites)) d.career.sites = raw.career.sites;
  }
  if (Array.isArray(raw.museum)) {
    d.museum = raw.museum.filter((m) => isObject(m) && FOSSILS[m.group] && typeof m.art === 'string' && /^[0-9a-f]{1024}$/.test(m.map) && m.period >= 0 && m.period < 12);
  }
  if (isObject(raw.daily)) d.daily = raw.daily;
  for (const k of ['glossary', 'lessons']) if (Array.isArray(raw[k])) d[k] = raw[k].filter((x) => typeof x === 'string');
  d.tutorialDone = !!raw.tutorialDone;
  const c = raw.current;
  if (isObject(c) && ['easy', 'normal', 'hard'].includes(c.d) && cleanSeed(c.seed) === c.seed
    && ['digs', 'ids', 'wrong', 'dates', 'answers', 'notes'].every((k) => isObject(c[k]))
    && ['quarries', 'order', 'hints'].every((k) => Array.isArray(c[k])) && Number.isFinite(c.spent)) {
    d.current = c;
    if (!isObject(c.view)) c.view = { name: 'survey' };
  }
  return d;
}

export function load() {
  try {
    const text = localStorage.getItem(CONFIG.storageKey);
    if (!text) return data;
    const ok = sanitise(JSON.parse(text));
    if (ok) data = ok;
    else {
      // Never overwrite a save this version cannot read.
      localStorage.setItem(`${CONFIG.storageKey}.backup`, text);
      problem('unreadable');
    }
  } catch { problem('unavailable'); }
  return data;
}

export function save() {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(data));
    return true;
  } catch (e) {
    problem(e && (e.name === 'QuotaExceededError' || e.code === 22) ? 'full' : 'unavailable');
    return false;
  }
}

export function exportText() { return JSON.stringify(data, null, 1); }
export function importText(text) {
  let raw = null;
  try { raw = JSON.parse(text); } catch { return false; }
  const ok = sanitise(raw);
  if (!ok) return false;
  data = ok;
  return save();
}
export function reset() { data = blank(); return save(); }
