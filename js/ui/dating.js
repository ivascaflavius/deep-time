// Reading an ash date from the uranium-lead decay curve.
import { CONFIG } from '../config.js';
import { h, fill, icon, fitCanvas } from './dom.js';
import * as audio from '../audio.js';

const LAMBDA = Math.LN2 / CONFIG.dating.halfLifeMy;
export const ratioAt = (age) => Math.exp(LAMBDA * age) - 1;
export const ageFrom = (ratio) => Math.log(1 + ratio) / LAMBDA;

export function renderDating(root, app, layer) {
  const { game } = app, max = CONFIG.dating.sliderMax;
  const truth = Math.round(game.site.layers[layer].age * 10) / 10, target = ratioAt(truth);
  const canvas = h('canvas.curve', { role: 'img', 'aria-label': 'Decay curve: lead to uranium ratio against age' });
  const read = h('output.readout'), help = h('p.muted');
  const done = h('button.btn.primary', { disabled: true, onclick: () => { game.readDate(layer); audio.stamp(); app.met('radiometric'); app.save(); app.go('survey', { select: layer }); } }, 'Record this age');
  const slider = h('input.slider', { type: 'range', min: 0, max, step: 0.5, value: 0, 'aria-label': 'Age in millions of years' });

  const draw = () => {
    if (!canvas.offsetParent) return;
    const dpr = fitCanvas(canvas, CONFIG.pixelRatioCap), c = canvas.getContext('2d');
    const w = canvas.width / dpr, hh = canvas.height / dpr, L = 46, B = 30, T = 14, R = 14;
    const X = (a) => L + (a / max) * (w - L - R), top = ratioAt(max), Y = (r) => hh - B - (r / top) * (hh - B - T);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hh);
    c.font = '12px system-ui'; c.fillStyle = '#bfae90'; c.strokeStyle = '#4b3d2b'; c.lineWidth = 1;
    c.textAlign = 'center';
    for (let a = 0; a <= 500; a += 100) { c.beginPath(); c.moveTo(X(a), T); c.lineTo(X(a), hh - B); c.stroke(); c.fillText(a ? `${a} Ma` : 'now', X(a) + (a ? 0 : 6), hh - 10); }
    c.textAlign = 'right';
    for (const r of [0, 0.02, 0.04, 0.06, 0.08]) c.fillText(r.toFixed(2), L - 6, Y(r) + 4);
    c.strokeStyle = '#e9c88d'; c.lineWidth = 2.5; c.beginPath();
    for (let a = 0; a <= max; a += 10) c.lineTo(X(a), Y(ratioAt(a)));
    c.stroke();
    c.setLineDash([6, 5]); c.strokeStyle = '#e0704f'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(L, Y(target)); c.lineTo(w - R, Y(target)); c.stroke(); c.setLineDash([]);
    c.textAlign = target > top * 0.6 ? 'left' : 'right'; c.fillStyle = '#f0a288';
    c.fillText('measured in your sample', c.textAlign === 'left' ? L + 6 : w - R - 2, Y(target) + (target > top * 0.85 ? 16 : -7));
    const a = +slider.value, hit = Math.abs(a - truth) < 0.6;
    c.strokeStyle = hit ? '#a7d08c' : '#efe3c8'; c.beginPath(); c.moveTo(X(a), hh - B); c.lineTo(X(a), Y(ratioAt(a))); c.stroke();
    c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(X(a), Y(ratioAt(a)), 7, 0, 7); c.fill();
  };
  const update = () => {
    let a = +slider.value;
    const near = Math.abs(a - truth) <= CONFIG.dating.snapMy;
    if (near) { slider.step = 'any'; slider.value = truth; a = truth; if (done.disabled) audio.tap(); } else slider.step = 0.5;
    done.disabled = !near;
    read.textContent = near ? `${truth.toFixed(1)} Ma ± ${(truth * CONFIG.generator.dateTolerance).toFixed(1)}` : `${Math.round(a)} Ma: ratio ${ratioAt(a).toFixed(4)}`;
    help.textContent = near ? 'The curve matches your sample. The uncertainty is 2%.' : ratioAt(a) < target ? 'Your sample holds more lead than that, so it is older.' : 'Your sample holds less lead than that, so it is younger.';
    draw();
  };
  slider.addEventListener('input', update);
  fill(root, h('div.dating-inner',
    h('div.row', h('button.iconbtn', { onclick: () => app.go('survey', { select: layer }), 'aria-label': 'Back to the cliff' }, icon('back')), h('h2', `Dating the ash in Bed ${game.label(layer)}`)),
    h('p', 'Zircon crystals in the ash trapped uranium when they formed. Ever since, uranium-238 has been turning into lead-206. Slide along the curve until it meets the ratio measured in your sample.'),
    h('p.ratio', 'Lead-206 to uranium-238: ', h('strong', target.toFixed(4))),
    canvas, slider, read, help, done));
  requestAnimationFrame(update);
  return { resize: draw };
}
