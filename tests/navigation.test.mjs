// Back takes one step inside the game, and leaves only from the main menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { backAction, createNavigation } from '../js/navigation.js';

test('every screen has its own step', () => {
  for (const [where, action] of [
    [{ state: 'menu' }, 'exit'], [{ state: 'menu', dialog: true }, 'close-dialog'],
    [{ state: 'survey', note: true, dialog: true }, 'close-dialog'], [{ state: 'survey', note: true }, 'close-notebook'],
    [{ state: 'survey' }, 'pause'], [{ state: 'excavate' }, 'cliff'], [{ state: 'dating' }, 'cliff'],
    [{ state: 'reveal' }, 'results'], [{ state: 'results' }, 'menu'], [{ state: 'select' }, 'menu'],
    [{ state: 'museum' }, 'menu'], [{ state: 'page' }, 'leave-page'],
  ]) assert.equal(backAction(where), action, JSON.stringify(where));
});

// A history with one entry below the guard, as in a browser.
function browser(state) {
  const entries = [null]; let onpop = null; const seen = [];
  const history = {
    get state() { return entries.at(-1); },
    pushState: (s) => entries.push(s), replaceState: (s) => { entries[entries.length - 1] = s; },
    back: () => { entries.pop(); onpop(); },
  };
  const target = { addEventListener: (_, fn) => { onpop = fn; } };
  const nav = createNavigation({ where: () => state, act: (a) => { seen.push(a); state.next?.(a); }, history, target, location: { pathname: '/' } });
  return { entries, seen, nav, history };
}

test('Back in a game stays in the game', () => {
  const state = { state: 'survey' }, b = browser(state);
  b.nav.refresh();
  assert.equal(b.entries.length, 2);
  b.history.back();
  assert.deepEqual(b.seen, ['pause']);
  assert.equal(b.entries.length, 2, 'guarded again');
});

test('nothing is in the way on the main menu', () => {
  const state = { state: 'survey' }, b = browser(state);
  b.nav.refresh();
  state.state = 'menu';
  b.nav.refresh();
  assert.equal(b.entries.length, 1);
  assert.deepEqual(b.seen, []);
});
