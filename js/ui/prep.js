// The excavation screen.
import { CONFIG } from '../config.js';
import { ROCKS } from '../data/rocks.js';
import { FOSSILS, RARE_KINDS } from '../data/fossils.js';
import { makeArt } from '../gen/fossilArt.js';
import { N, makeBlock, loadBlock, saveBlock, measure, damageMap, Stroke } from '../logic/dig.js';
import { Painter, plate, copyCanvas } from './painter.js';
import { rockColor, rgb } from './texture.js';
import { h, modal, toast, fitCanvas, confirmBox, reducedMotion } from './dom.js';
import { blockName } from '../game.js';
import * as audio from '../audio.js';
import { data } from '../storage.js';

const D = CONFIG.dig;
export const TOOL_COLORS = { iron: '#d9d2c4', ochre: '#e0a04a', verdigris: '#6fb7a0', bone: '#f4ead2' };

/** Builds the block for one fossil in its current state. */
export function openBlock(game, id) {
  const f = game.fossils[id], layer = game.site.layers[f.layer], saved = game.s.digs[id] || {};
  const seed = saved.plain ? `${f.artSeed}|again${saved.n}` : f.artSeed;
  const art = makeArt(f.group, seed, { plain: !!saved.plain, rare: saved.plain ? null : f.rare });
  const block = makeBlock(art, ROCKS[layer.rock].hardness, seed, { easy: !!game.site.tutorial });
  if (saved.r != null) loadBlock(block, saved);
  return { art, block, rock: layer.rock, seed };
}

export class PrepView {
  constructor(canvas, app) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.app = app;
    this.tool = 'hammer'; this.particles = []; this.cursor = null;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerleave', () => { if (!this.stroke) { this.cursor = null; this.wake(); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, (e) => this.up(e));
  }

  open(game, id) {
    this.game = game; this.id = id; this.f = game.fossils[id];
    const { art, block, rock, seed } = openBlock(game, id);
    this.block = block; this.rock = rock;
    this.hardness = block.hardness;
    this.painter = new Painter(art, block, rock, seed);
    this.particles.length = 0; this.stroke = null; this.cursor = null;
    this.stats = measure(block);
    this.chip = rgb(rockColor(rock), 1.05); this.dust = rockColor(rock);
    this.resize();
  }
  close() { if (this.stroke) this.finish(); this.block = null; }

  resize() {
    if (!this.block || !this.canvas.offsetParent) return;
    this.dpr = fitCanvas(this.canvas, CONFIG.pixelRatioCap);
    this.w = this.canvas.width / this.dpr; this.h = this.canvas.height / this.dpr;
    this.rect = this.canvas.getBoundingClientRect();
    const m = 10;
    this.size = Math.min(this.w - m * 2, this.h - m * 2);
    this.x = (this.w - this.size) / 2;
    // Leave the spare height under the block, where the offset finger works.
    this.y = Math.max(m, Math.min((this.h - this.size) / 2, this.h - this.size - D.touchOffsetPx));
    this.wake();
  }

  cell(e) {
    const offset = e.pointerType === 'touch' && data.settings.offset ? D.touchOffsetPx : 0;
    return [((e.clientX - this.rect.left - this.x) / this.size) * N, ((e.clientY - this.rect.top - offset - this.y) / this.size) * N];
  }

  down(e) {
    if (!this.block || this.stroke || e.button > 0) return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    this.pointer = e.pointerId; this.type = e.pointerType;
    if (this.game.left <= 0) { toast('No field hours left. Your notebook stays open.', true); return; }
    this.rect = this.canvas.getBoundingClientRect();
    this.stroke = new Stroke(this.block, this.tool, (x, y, res) => this.onStep(x, y, res));
    this.feed(e);
  }
  move(e) {
    if (!this.block) return;
    if (!this.stroke) { if (e.pointerType !== 'touch') { this.cursor = this.cell(e); this.wake(); } return; }
    if (e.pointerId !== this.pointer) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const q of list.length ? list : [e]) if (!this.feed(q)) break;
  }
  feed(e) {
    const p = this.cell(e);
    this.cursor = p;
    this.wake();
    return this.stroke.to(...p);
  }
  up(e) { if (this.stroke && e.pointerId === this.pointer) { this.finish(); if (e.pointerType === 'touch') this.cursor = null; this.wake(); } }

  finish() {
    this.stroke = null;
    this.stats = measure(this.block);
    this.store();
    this.app.onDig();
  }
  store() {
    const old = this.game.s.digs[this.id] || {};
    this.game.s.digs[this.id] = {
      ...saveBlock(this.block), plain: !!old.plain, n: old.n || 0, map: damageMap(this.block),
      q: this.stats.quality * (old.plain ? D.plainQuality : 1), rare: !old.plain && this.f.rare && this.stats.exposed > 0.6 ? this.f.rare : null,
    };
    this.app.save();
  }

  /** Called before each step (res null) to check hours, and after it with what happened. */
  onStep(x, y, res) {
    const cost = D.hoursPerCell * D.tools[this.tool].time;
    if (!res) {
      if (this.game.left <= 0) { this.app.outOfHours(); return false; }
      this.game.spend(cost);
      return true;
    }
    const r = D.tools[this.tool].radius + 1, d = this.dirty;
    if (d) { d[0] = Math.min(d[0], x - r); d[1] = Math.min(d[1], y - r); d[2] = Math.max(d[2], x + r); d[3] = Math.max(d[3], y + r); }
    else this.dirty = [x - r, y - r, x + r + 1, y + r + 1];
    this.feedback(x, y, res);
    return true;
  }

  feedback(x, y, res) {
    const now = performance.now(), power = Math.min(1, res.removed / 60000);
    if (res.removed > 0 || res.contact) {
      if (this.tool === 'hammer') {
        if (now - (this.lastChip || 0) > 85) { this.lastChip = now; res.harm ? audio.crack() : audio.chip(this.hardness); }
      } else audio.toolSound(this.tool, this.hardness, res.contact > 6);
    }
    if (res.contact > 4 && this.tool !== 'brush' && data.settings.vibrate && navigator.vibrate && now - (this.lastBuzz || 0) > 110) {
      this.lastBuzz = now;
      navigator.vibrate(this.tool === 'hammer' ? 18 : 7);
    }
    if (reducedMotion() || res.removed < 300) return;
    const n = this.tool === 'hammer' ? 2 + power * 3 : 1;
    for (let i = 0; i < n && this.particles.length < D.maxParticles; i++) {
      const a = Math.random() * 6.28, R = D.tools[this.tool].radius * Math.random();
      const chip = this.tool === 'hammer';
      this.particles.push({
        x: x + Math.cos(a) * R, y: y + Math.sin(a) * R, chip,
        vx: Math.cos(a) * (chip ? 14 + Math.random() * 26 : 4 + Math.random() * 5), vy: Math.sin(a) * (chip ? 14 : 4) - (chip ? 20 : 7) * Math.random(),
        s: chip ? 0.5 + Math.random() * 1.1 : 1.4 + Math.random() * 2, t: 0, life: chip ? 0.55 + Math.random() * 0.3 : 0.6 + Math.random() * 0.6, a,
      });
    }
  }

  wake() {
    if (this.running || !this.block) return;
    this.running = true;
    this.prev = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
  frame(t) {
    this.running = false;
    if (!this.block || !this.canvas.offsetParent) return;
    const dt = Math.min(0.05, Math.max(0, (t - this.prev) / 1000));
    this.prev = t;
    if (this.dirty) { this.painter.paint(...this.dirty.map(Math.floor)); this.dirty = null; this.app.onHours(); }
    this.draw(dt);
    if (this.particles.length && !document.hidden) { this.running = true; requestAnimationFrame((q) => this.frame(q)); }
  }

  draw(dt) {
    const { ctx, x, y, size } = this, k = size / N;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#0b0907'; ctx.fillRect(0, 0, this.w, this.h);
    const lamp = ctx.createRadialGradient(x + size * 0.25, y + size * 0.15, 0, x + size * 0.25, y + size * 0.15, size * 1.1);
    lamp.addColorStop(0, '#3a2a19'); lamp.addColorStop(1, '#0b0907');
    ctx.fillStyle = lamp; ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, size, size, 8); ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.painter.canvas, x, y, size, size);
    ctx.restore();
    ctx.strokeStyle = '#6b5336'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x, y, size, size, 8); ctx.stroke();

    const P = this.particles;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.t += dt;
      if (p.t > p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.chip) p.vy += 90 * dt; else { p.vx *= 0.96; p.vy *= 0.96; }
      const f = 1 - p.t / p.life, X = x + p.x * k, Y = y + p.y * k, s = p.s * k;
      if (p.chip) {
        ctx.globalAlpha = Math.min(1, f * 2); ctx.fillStyle = this.chip;
        ctx.beginPath(); ctx.moveTo(X - s, Y); ctx.lineTo(X + s * Math.cos(p.a), Y - s); ctx.lineTo(X + s, Y + s * 0.6); ctx.fill();
      } else {
        ctx.globalAlpha = f * 0.16; ctx.fillStyle = rgb(this.dust, 1.2);
        ctx.beginPath(); ctx.arc(X, Y, s * (2 - f), 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (this.cursor) {
      const [cx, cy] = this.cursor, X = x + cx * k, Y = y + cy * k, R = (D.tools[this.tool].radius + 0.5) * k;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(11,9,7,.6)'; ctx.beginPath(); ctx.arc(X, Y, R, 0, 7); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = TOOL_COLORS[data.settings.tool] || TOOL_COLORS.iron; ctx.beginPath(); ctx.arc(X, Y, R, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(X, Y, 1.5, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
    }
  }

  get ruined() { return this.stats.diagDamage > D.ruinedAt; }
  get ready() { return this.stats.diagExposed >= D.identifyAt; }

  async identify() {
    const { game, id, f } = this;
    if (this.ruined) {
      const go = await confirmBox('The key features are badly damaged', 'You can narrow this down to two groups, one of which is right. Or you can return to the quarry for a second, plainer specimen.', 'Name two groups');
      if (!go) return;
      game.identify(id, null, 1);
      const pair = game.s.ids[id].pair.map((g) => FOSSILS[g].one);
      this.app.save();
      await modal({ title: 'Uncertain identification', body: [`This is either a ${pair[0]} or a ${pair[1]}. Both go into your notebook, and their ranges are joined.`] });
      this.app.onIdentified(false);
      return;
    }
    for (;;) {
      const wrong = game.s.wrong[id] || [];
      const pick = await modal({
        title: 'What is it?', wide: true, buttons: [{ label: 'Keep cleaning', value: null }],
        build: (close) => [
          h('p', `Compare what you have exposed with these four plates. A wrong pick costs ${CONFIG.hours.wrongPick} h.`),
          h('div.plates', game.candidates(id).map((g) => h('button.plate', { onclick: () => close(g), disabled: wrong.includes(g), 'aria-label': `${FOSSILS[g].name}. ${FOSSILS[g].look}` },
            copyCanvas(plate(g)), h('strong', FOSSILS[g].name), h('span', wrong.includes(g) ? 'Ruled out' : FOSSILS[g].look)))),
        ],
      });
      if (!pick) return;
      const result = game.identify(id, pick, this.stats.diagDamage);
      this.app.save(); this.app.onHours();
      if (result === 'right') break;
      toast(`Not a match. That cost ${CONFIG.hours.wrongPick} h.`, true);
    }
    audio.chime();
    const g = FOSSILS[f.group];
    await modal({
      title: g.name,
      body: [h('p.species', f.species, h('small', ' invented species name')),
        `${g.look}.`, h('p', h('strong', `${g.from}–${g.to || 0} Ma`), ' is the typical range used in this game. It is now in your notebook.'),
        g.magnify ? `Shown about ${g.magnify} times life size.` : null].filter(Boolean),
      buttons: [{ label: 'Keep cleaning', value: false }, { label: 'Back to the cliff', value: true, kind: 'primary' }],
    }).then((leave) => this.app.onIdentified(leave));
  }

  async replace() {
    const cost = CONFIG.hours.replacement;
    if (!this.game.can(cost)) { toast(`A second specimen takes ${cost} h.`, true); return; }
    const ok = await confirmBox('Collect a second specimen?', `The same quarry holds another, plainer example. Collecting it takes ${cost} h, and this one will be set aside.`, `Collect it (${cost} h)`);
    if (!ok) return;
    this.game.replaceSpecimen(this.id);
    this.open(this.game, this.id);
    this.app.save(); this.app.onDig();
  }

  title() { return `Bed ${this.game.label(this.f.layer)}, Block ${blockName(this.f)}`; }
  rareNote() { const r = this.game.s.digs[this.id]?.rare; return r ? RARE_KINDS[r] : null; }
}
