// The training site's coach. Each step waits for the player to do the thing it describes.
import { h, fill } from './dom.js';

const STEPS = [
  { text: 'This cliff has three beds. The lowest formed first. Tap Bed C, at the bottom.', done: (g, a) => a.selected === 0 || g.isOpen(0) },
  { text: 'You have a limited number of field hours. Spend four of them: open a quarry in Bed C.', done: (g) => g.isOpen(0) },
  { text: 'A colleague has already identified an ammonoid in Block 1. Tap Block 2 to dig out the other fossil.', done: (g, a) => a.state === 'excavate' || g.s.ids['0-1'] },
  { text: 'Drag to dig. The hammer is quick but breaks bone. When the rock turns pale, change to the scribe or brush. Expose 40% of the key features, then tap Identify.', done: (g) => g.s.ids['0-1'] },
  { text: 'Open the notebook. Both animals lived when Bed C formed, so its age lies where their ranges overlap. Choose that period for Bed C.', done: (g) => g.s.answers[0]?.period != null },
  { text: 'Bed B holds no fossils. Open a quarry there anyway, then sample the ash bed inside it.', done: (g) => 1 in g.s.dates },
  { text: 'Slide along the curve until it meets the ratio in your sample.', done: (g) => g.s.dates[1] != null },
  { text: 'Now Bed A. Open a quarry and identify the fossil in Block 2.', done: (g) => g.s.ids['2-1'] },
  { text: 'Finish the notebook. Give each bed a period, and pick environments from the rock clues.', done: (g) => [0, 1, 2].every((k) => g.s.answers[k]?.period != null && g.s.answers[k]?.env) },
  { text: 'Say how sure you are: being certain earns more, but costs you if you are wrong. Then publish your findings.', done: (g) => g.s.done },
];

export function renderCoach(root, app) {
  const { game } = app;
  if (!game?.site.tutorial || game.s.done || game.s.coachOff) { root.hidden = true; return; }
  while (game.s.coach < STEPS.length - 1 && STEPS[game.s.coach].done(game, app)) game.s.coach++;
  const i = game.s.coach;
  if (root.dataset.step !== String(i) || root.hidden) {
    root.dataset.step = i;
    fill(root, h('p', h('strong', `${i + 1}/${STEPS.length} `), STEPS[i].text), h('button.link', { onclick: () => { game.s.coachOff = true; app.finishTutorial(); renderCoach(root, app); } }, 'Hide tips'));
  }
  root.hidden = false;
}
