// The cliff picture: rendering, pan and zoom, taps, quarry markers.
import { CONFIG } from '../config.js';
import { makeNoise } from '../rng.js';
import { makeCliff } from '../gen/structure.js';
import { rockAt } from './texture.js';
import { fitCanvas } from './dom.js';

const { width: W, height: HT, ground: GROUND } = CONFIG.cliff;
const relief = makeNoise('relief');

/** Paints rows [r0, r1) of a cliff image. Records ash pixels so a quarry can reveal them later. */
function paintRows(job, r0, r1) {
  const { site, cliff, data, w, x0, y1, ppc, stage, ash, openAsh, present } = job;
  const { layers, structure } = site;
  for (let py = r0; py < r1; py++) {
    const y = y1 - (py + 0.5) / ppc;
    for (let px = 0; px < w; px++) {
      const x = x0 + (px + 0.5) / ppc;
      const o = (py * w + px) * 4;
      const p = cliff.locate(x, y, stage, present);
      if (!p) { data[o + 3] = 0; continue; }
      let c, k = 0.86 + (relief(x * 0.7 + 40, y * 0.7 + 40) - 0.5) * 0.3 + (relief(x * 3.1, y * 3.1) - 0.5) * 0.14;
      k *= 0.8 + 0.2 * Math.min(1, Math.max(0, y / GROUND));
      let R, G, B;
      if (p.dyke) {
        c = rockAt('dyke', p.u, p.v); [R, G, B] = c;
      } else {
        const l = layers[p.layer];
        c = rockAt(l.rock, p.u, p.v, ((p.layer * 37) % 5) * 0.03 - 0.06);
        [R, G, B] = c;
        const under = structure.breaks.includes(p.layer - 1);
        if (under && p.above < 0.2) {
          const s = rockAt('tillite', p.u * 1.9, p.above * 1.9);
          R = s[0]; G = s[1]; B = s[2];
          if (p.above < 0.05) k *= 0.35;
        } else if (p.above < 0.05) k *= 0.5;
        if (l.ash && Math.abs(p.rel - l.ashAt) < 0.055) {
          const a = rockAt('ash', p.u, p.v);
          const col = [a[0] * k, a[1] * k, a[2] * k];
          if (openAsh === true || openAsh?.includes(p.layer)) { data[o] = col[0]; data[o + 1] = col[1]; data[o + 2] = col[2]; data[o + 3] = 255; continue; }
          (ash[p.layer] ||= []).push(o, col[0], col[1], col[2]);
        }
        if (p.baked) { R = R * 0.62 + 66; G = G * 0.5 + 18; B = B * 0.42 + 8; }
      }
      if (p.crack) k *= 0.25;
      data[o] = R * k; data[o + 1] = G * k; data[o + 2] = B * k; data[o + 3] = 255;
    }
  }
}

function makeJob(site, cliff, box, ppc, extra) {
  const w = Math.max(1, Math.round((box.x1 - box.x0) * ppc)), h = Math.max(1, Math.round((box.y1 - box.y0) * ppc));
  const image = new ImageData(w, h);
  return { site, cliff, w, h, image, data: image.data, x0: box.x0, y1: box.y1, ppc, ash: {}, stage: undefined, present: undefined, openAsh: null, ...extra };
}
function toCanvas(job) {
  const c = Object.assign(document.createElement('canvas'), { width: job.w, height: job.h });
  c.getContext('2d').putImageData(job.image, 0, 0);
  return c;
}
/** One still of the cliff after `stage` events, for the reveal and the menu. */
export function stageCanvas(site, cliff, box, ppc, stage, present) {
  const job = makeJob(site, cliff, box, ppc, { stage, present, openAsh: true });
  paintRows(job, 0, job.h);
  return toCanvas(job);
}

export function paintSky(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1b2126'); g.addColorStop(0.12, '#4a3a2c'); g.addColorStop(0.3, '#1a130d'); g.addColorStop(1, '#0b0907');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

export class CliffView {
  constructor(canvas, onTap) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.onTap = onTap;
    this.zoom = 1; this.cx = W / 2; this.cy = HT / 2; this.selected = null;
    this.pointers = new Map(); this.token = 0;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => this.up(e, t === 'pointerup'));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0016), e.offsetX, e.offsetY); }, { passive: false });
  }

  setGame(game) {
    this.game = game; this.site = game.site;
    this.cliff = makeCliff(this.site);
    this.zoom = 1; this.selected = null; this.image = null; this.box = null; this.mask = null;
    this.findSpots();
  }

  /** The roomiest point of each layer, for its label and quarry. */
  findSpots() {
    const step = 0.25, cols = W / step - 4, rows = GROUND / step, id = new Int8Array(cols * rows).fill(-1);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const p = this.cliff.locate(0.5 + (i + 0.5) * step, (j + 0.5) * step);
      if (p && !p.dyke && !p.crack) id[j * cols + i] = p.layer;
    }
    const best = {};
    this.area = {};
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = id[j * cols + i];
      if (k < 0) continue;
      this.area[k] = (this.area[k] || 0) + 1;
      let r = 0;
      grow: for (r = 1; r < 9; r++) for (let a = -r; a <= r; a++) for (const [di, dj] of [[a, -r], [a, r], [-r, a], [r, a]]) {
        const x = i + di, y = j + dj;
        if (x < 0 || x >= cols || y < 0 || y >= rows || id[y * cols + x] !== k) break grow;
      }
      const score = r * 3 - Math.abs(i / cols - 0.5) * 6;
      if (!best[k] || score > best[k].score) best[k] = { score, x: 0.5 + (i + 0.5) * step, y: (j + 0.5) * step };
    }
    this.spots = best;
  }

  get scale() { return this.base * this.zoom; }
  toScreen(x, y) { return [this.w / 2 + (x - this.cx) * this.scale, this.h / 2 - (y - this.cy) * this.scale]; }
  toCliff(px, py) { return [this.cx + (px - this.w / 2) / this.scale, this.cy - (py - this.h / 2) / this.scale]; }

  resize() {
    if (!this.game || !this.canvas.offsetParent) return;
    this.dpr = fitCanvas(this.canvas, CONFIG.pixelRatioCap);
    this.w = this.canvas.width / this.dpr; this.h = this.canvas.height / this.dpr;
    this.base = Math.min(this.w / W, this.h / HT);
    const hw = this.w / this.base / 2, hh = this.h / this.base / 2;
    const box = { x0: W / 2 - hw, x1: W / 2 + hw, y0: HT / 2 - hh, y1: HT / 2 + hh };
    const same = this.box && Math.abs(box.x0 - this.box.x0) < 0.02 && Math.abs(box.y0 - this.box.y0) < 0.02 && this.image;
    this.box = box;
    this.clamp();
    if (!same) this.renderImage();
    this.draw();
  }

  /** A quick rough picture first, then a sharp one in small slices so nothing freezes. */
  renderImage() {
    const token = ++this.token, area = (this.box.x1 - this.box.x0) * (this.box.y1 - this.box.y0);
    const rough = makeJob(this.site, this.cliff, this.box, Math.min(this.base * this.dpr, Math.sqrt(60000 / area)), { openAsh: this.game.s.quarries });
    paintRows(rough, 0, rough.h);
    this.image = toCanvas(rough);
    const job = makeJob(this.site, this.cliff, this.box, Math.min(this.base * this.dpr * 1.15, Math.sqrt(1300000 / area)), {});
    let row = 0;
    const slice = () => {
      if (token !== this.token) return;
      const end = performance.now() + 10;
      while (row < job.h && performance.now() < end) { paintRows(job, row, Math.min(job.h, row + 4)); row += 4; }
      if (row < job.h) { requestAnimationFrame(slice); return; }
      this.job = job;
      for (const k of this.game.s.quarries) this.showAsh(k);
      this.image = toCanvas(job);
      this.draw();
    };
    this.job = null;
    requestAnimationFrame(slice);
  }
  showAsh(k) {
    const list = this.job?.ash[k];
    if (!list) return;
    const d = this.job.data;
    for (let i = 0; i < list.length; i += 4) { d[list[i]] = list[i + 1]; d[list[i] + 1] = list[i + 2]; d[list[i] + 2] = list[i + 3]; }
    delete this.job.ash[k];
  }
  quarryOpened(k) {
    if (this.job) { this.showAsh(k); this.image = toCanvas(this.job); this.draw(); } else this.renderImage();
  }

  select(k) { this.selected = k; this.mask = null; this.draw(); }

  draw() {
    if (!this.game || !this.w || this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => { this.queued = false; this.paint(); });
  }
  paint() {
    if (!this.image || !this.canvas.offsetParent) return;
    const { ctx, box } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    paintSky(ctx, this.w, this.h);
    const [x, y] = this.toScreen(box.x0, box.y1);
    const w = (box.x1 - box.x0) * this.scale, h = (box.y1 - box.y0) * this.scale;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.image, x, y, w, h);
    if (this.selected != null) {
      this.mask ||= this.makeMask();
      ctx.drawImage(this.mask, x, y, w, h);
    }
    for (const [k, p] of Object.entries(this.spots)) this.marker(+k, ...this.toScreen(p.x, p.y));
  }
  /** Dims everything except the selected bed. */
  makeMask() {
    const ppc = 14, b = this.box, w = Math.round((b.x1 - b.x0) * ppc), h = Math.round((b.y1 - b.y0) * ppc), im = new ImageData(w, h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const p = this.cliff.locate(b.x0 + (px + 0.5) / ppc, b.y1 - (py + 0.5) / ppc);
      if (p && p.layer !== this.selected) { const o = (py * w + px) * 4; im.data[o] = 11; im.data[o + 1] = 9; im.data[o + 2] = 7; im.data[o + 3] = 128; }
    }
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    c.getContext('2d').putImageData(im, 0, 0);
    return c;
  }
  marker(k, x, y) {
    const { ctx, game } = this, open = game.isOpen(k), l = this.site.layers[k];
    if (open) {
      const n = Math.max(1, l.fossils.length), s = 13, w = n * (s + 5) + 9;
      ctx.fillStyle = '#0d0a07'; ctx.strokeStyle = '#e9c88d'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x + 10, y - 13, w + 14, 26, 4); ctx.fill(); ctx.stroke();
      l.fossils.forEach((f, i) => {
        const id = game.s.ids[f.id], q = game.specimenQuality(f.id), bx = x + 27 + i * (s + 5), by = y - s / 2;
        ctx.fillStyle = id ? '#e3cfa2' : '#6d5940'; ctx.fillRect(bx, by, s, s);
        if (id) { ctx.fillStyle = '#2a211a'; ctx.font = '600 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(id.g ? '✓' : '?', bx + s / 2, y + 0.5); }
        else if (q > 0.01) { ctx.fillStyle = '#e3cfa2'; ctx.fillRect(bx, by + s * (1 - q), s, s * q); }
      });
      if (!l.fossils.length) { ctx.fillStyle = '#e4dece'; ctx.fillRect(x + 27, y - 2, 13, 4); }
    }
    ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.fillStyle = this.selected === k ? '#e9c88d' : '#efe3c8'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#7a2d1c'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 13.5, 0, 7); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#7a2d1c'; ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(game.label(k), x, y + 1);
  }

  clamp() {
    const b = this.box, hw = this.w / this.scale / 2, hh = this.h / this.scale / 2;
    this.cx = Math.min(b.x1 - hw, Math.max(b.x0 + hw, this.cx));
    this.cy = Math.min(b.y1 - hh, Math.max(b.y0 + hh - (this.inset || 0) / this.scale, this.cy));
  }
  /** The card covers `px` at the bottom, so let the cliff slide up enough to show the selected bed. */
  keepClear(px) {
    this.inset = px;
    const p = this.spots?.[this.selected];
    if (p && px) { const y = this.toScreen(p.x, p.y)[1], room = this.h - px; if (y > room - 30) this.cy -= (y - room / 2) / this.scale; }
    if (this.box) this.clamp();
    this.draw();
  }
  zoomBy(f, px = this.w / 2, py = this.h / 2) {
    const [x, y] = this.toCliff(px, py);
    this.zoom = Math.min(4, Math.max(1, this.zoom * f));
    this.cx = x - (px - this.w / 2) / this.scale; this.cy = y + (py - this.h / 2) / this.scale;
    this.clamp(); this.draw();
  }
  down(e) {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    this.start = { x: e.offsetX, y: e.offsetY };
    this.moved = this.pointers.size > 1;
  }
  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const others = [...this.pointers.values()].filter((q) => q !== p);
    if (others.length) {
      const q = others[0], before = Math.hypot(p.x - q.x, p.y - q.y), after = Math.hypot(e.offsetX - q.x, e.offsetY - q.y);
      if (before > 5) this.zoomBy(after / before, (e.offsetX + q.x) / 2, (e.offsetY + q.y) / 2);
      this.moved = true;
    } else {
      if (Math.hypot(e.offsetX - this.start.x, e.offsetY - this.start.y) > 8) this.moved = true;
      if (this.moved) { this.cx -= (e.offsetX - p.x) / this.scale; this.cy += (e.offsetY - p.y) / this.scale; this.clamp(); this.draw(); }
    }
    p.x = e.offsetX; p.y = e.offsetY;
  }
  up(e, real) {
    const had = this.pointers.delete(e.pointerId);
    if (!had || !real || this.moved || this.pointers.size) return;
    for (const [k, s] of Object.entries(this.spots)) {
      const [x, y] = this.toScreen(s.x, s.y);
      if (Math.hypot(x - e.offsetX, y - e.offsetY) < 24) { this.onTap({ layer: +k }); return; }
    }
    const p = this.cliff.locate(...this.toCliff(e.offsetX, e.offsetY));
    this.onTap(p ? { layer: p.dyke ? null : p.layer, dyke: p.dyke, crack: p.crack } : {});
  }
}
