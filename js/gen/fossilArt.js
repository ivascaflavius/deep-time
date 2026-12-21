// Procedural fossils. Each generator draws into a height map with a small, DOM-free rasteriser,
// so results are identical on every device and can be tested in Node.
// Output: { N, h: height 0..1, m: outline mask, d: diagnostic mask, material }.
// Drawing space is -1..1 in both axes, y down.
import { stream, makeNoise } from '../rng.js';

const TAU = Math.PI * 2;

class Canvas {
  constructor(N) {
    this.N = N;
    this.h = new Float32Array(N * N);
    this.m = new Uint8Array(N * N);
    this.d = new Uint8Array(N * N);
    this.v = new Float32Array(N * N); // scratch
    this.place(1, 0, 0, 0, false);
  }
  /** Similarity transform applied to everything drawn afterwards. */
  place(scale, rot, tx, ty, flip) {
    const k = (this.N / 2) * scale;
    this.k = k;
    this.c = Math.cos(rot) * k; this.s = Math.sin(rot) * k;
    this.fx = flip ? -1 : 1;
    this.tx = this.N / 2 + tx * (this.N / 2); this.ty = this.N / 2 + ty * (this.N / 2);
  }
  px([x, y]) { x *= this.fx; return [this.tx + x * this.c - y * this.s, this.ty + x * this.s + y * this.c]; }
  begin() { this.x0 = this.N; this.y0 = this.N; this.x1 = -1; this.y1 = -1; }
  put(i, x, y, v) {
    if (v <= this.v[i]) return;
    this.v[i] = v;
    if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x;
    if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y;
  }
  box(ax, ay, bx, by, r) {
    const m = this.N - 1;
    return [Math.max(0, Math.floor(Math.min(ax, bx) - r)), Math.max(0, Math.floor(Math.min(ay, by) - r)),
      Math.min(m, Math.ceil(Math.max(ax, bx) + r)), Math.min(m, Math.ceil(Math.max(ay, by) + r))];
  }
  /** Combine the scratch shape: max, sub (engrave), add (emboss), cut (hole), diag (mark). */
  end({ op = 'max', z = 0, d = false } = {}) {
    const { N, h, m, v } = this;
    for (let y = this.y0; y <= this.y1; y++) for (let x = this.x0; x <= this.x1; x++) {
      const i = y * N + x;
      const q = v[i];
      if (q <= 0) continue;
      v[i] = 0;
      if (op === 'max') { m[i] = 1; if (z + q > h[i]) h[i] = z + q; if (d) this.d[i] = 1; }
      else if (op === 'cut') { m[i] = 0; h[i] = 0; this.d[i] = 0; }
      else if (m[i]) {
        if (op === 'sub') h[i] = Math.max(0.04, h[i] - q);
        else if (op === 'add') h[i] += q;
        if (op === 'diag' || d) this.d[i] = 1;
      }
    }
  }
  rasterBlob(x, y, rx, ry, rot, height, edge) {
    const [cx, cy] = this.px([x, y]);
    const a = rx * this.k, b = Math.max(ry * this.k, 0.7), R = Math.max(a, b);
    const ang = Math.atan2(this.s, this.c) * 1 + rot * this.fx;
    const co = Math.cos(ang), si = Math.sin(ang);
    const [X0, Y0, X1, Y1] = this.box(cx, cy, cx, cy, R + 1);
    for (let py = Y0; py <= Y1; py++) for (let px = X0; px <= X1; px++) {
      const dx = px - cx, dy = py - cy;
      const u = (dx * co + dy * si) / a, w = (-dx * si + dy * co) / b;
      const q = 1 - u * u - w * w;
      if (q > 0) this.put(py * this.N + px, px, py, height * (edge + (1 - edge) * Math.sqrt(q)));
    }
  }
  blob(x, y, rx, ry, rot, height, o = {}) {
    this.begin(); this.rasterBlob(x, y, rx, ry, rot, height, o.edge ?? 0.3); this.end(o);
  }
  rasterTube(pts, height, edge) {
    for (let i = 0; i + 1 < pts.length || i === 0; i++) {
      const p = pts[i], q = pts[i + 1] || p;
      const [ax, ay] = this.px(p), [bx, by] = this.px(q);
      const ra = Math.max(p[2] * this.k, 0.6), rb = Math.max(q[2] * this.k, 0.6);
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-6;
      const [X0, Y0, X1, Y1] = this.box(ax, ay, bx, by, Math.max(ra, rb) + 1);
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        let t = ((x - ax) * dx + (y - ay) * dy) / L;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const r = ra + (rb - ra) * t;
        const ex = x - ax - dx * t, ey = y - ay - dy * t;
        const g = 1 - (ex * ex + ey * ey) / (r * r);
        if (g > 0) this.put(y * this.N + x, x, y, height * (edge + (1 - edge) * Math.sqrt(g)));
      }
    }
  }
  /** Round-sectioned line through [x, y, radius] points. */
  tube(pts, height, o = {}) { this.begin(); this.rasterTube(pts, height, o.edge ?? 0.3); this.end(o); }
  /** Many tubes combined as one operation. */
  tubes(list, height, o = {}) { this.begin(); for (const t of list) this.rasterTube(t, height, o.edge ?? 0.3); this.end(o); }
  /** Filled polygon with a rounded bevel. */
  poly(pts, height, bevel, o = {}) {
    const P = pts.map((p) => this.px(p));
    const n = P.length, bw = Math.max(bevel * this.k, 0.8), edge = o.edge ?? 0.3;
    let X0 = this.N, Y0 = this.N, X1 = 0, Y1 = 0;
    for (const [x, y] of P) { X0 = Math.min(X0, x); X1 = Math.max(X1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); }
    X0 = Math.max(0, Math.floor(X0)); Y0 = Math.max(0, Math.floor(Y0));
    X1 = Math.min(this.N - 1, Math.ceil(X1)); Y1 = Math.min(this.N - 1, Math.ceil(Y1));
    this.begin();
    const near = [];
    for (let y = Y0; y <= Y1; y++) {
     near.length = 0; // only edges that can touch this row
     for (let i = 0, j = n - 1; i < n; j = i++) {
       if (Math.min(P[i][1], P[j][1]) <= y + bw && Math.max(P[i][1], P[j][1]) >= y - bw) near.push([P[i][0], P[i][1], P[j][0], P[j][1]]);
     }
     for (let x = X0; x <= X1; x++) {
      let inside = false, best = bw * bw;
      for (let i = 0; i < near.length; i++) {
        const [ax, ay, bx, by] = near[i];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-6;
        let t = ((x - ax) * dx + (y - ay) * dy) / L;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - ax - dx * t, ey = y - ay - dy * t;
        const q = ex * ex + ey * ey;
        if (q < best) best = q;
      }
      if (!inside) continue;
      const t = Math.sqrt(best) / bw;
      this.put(y * this.N + x, x, y, height * (edge + (1 - edge) * Math.sqrt(1 - (1 - t) * (1 - t))));
     }
    }
    this.end(o);
  }
}

// --- helpers

/** Closed or open Catmull-Rom curve through points. */
function curve(pts, closed = true, steps = 5) {
  const n = pts.length, out = [];
  const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.min(n - 1, Math.max(0, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
const lerp = (a, b, t) => a + (b - a) * t;
const along = (pts, t) => {
  const f = Math.min(pts.length - 1.001, Math.max(0, t * (pts.length - 1)));
  const i = Math.floor(f);
  return pts[i].map((v, k) => lerp(v, pts[i + 1][k], f - i));
};
const angleAt = (pts, t) => {
  const a = along(pts, Math.max(0, t - 0.03)), b = along(pts, Math.min(1, t + 0.03));
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
};

/** A curved, pointed tooth. */
function tooth(A, x, y, len, width, ang, bend, h, o) {
  const pts = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5, a = ang + bend * t;
    pts.push([x + Math.cos(a) * len * t, y + Math.sin(a) * len * t, width * (1 - t * 0.92)]);
  }
  A.tube(pts, h, o);
}

/** The adjustable skull rig, side view, snout to the left. */
function skull(A, p) {
  for (const t of p.teeth) {
    for (let i = 0; i < t.n; i++) {
      const f = t.n > 1 ? i / (t.n - 1) : 0;
      const x = lerp(t.x0, t.x1, f), y = lerp(t.y0, t.y1, f) + (t.sag || 0) * Math.sin(f * Math.PI);
      const size = typeof t.len === 'function' ? t.len(f, i) : t.len;
      if (t.block) A.poly([[x - t.w, y], [x + t.w, y], [x + t.w * 0.9, y + size * t.dir], [x - t.w * 0.9, y + size * t.dir]], 0.6, 0.02, { z: 0.06 });
      else tooth(A, x, y, size, t.w, (Math.PI / 2) * t.dir + (t.lean || 0), t.bend || 0, 0.5, { z: 0.08 });
    }
  }
  A.poly(curve(p.jaw), 0.56, 0.07);
  A.poly(curve(p.head), 0.8, 0.13);
  for (const r of p.ridges || []) A.tube(r, 0.13, { op: 'add' });
  for (const h of p.holes) {
    A.blob(h.x, h.y, h.rx * 1.28, h.ry * 1.28, h.rot || 0, 0.1, { op: 'add' });
    A.blob(h.x, h.y, h.rx, h.ry, h.rot || 0, 1, { op: 'cut' });
  }
  if (p.eye) {
    const e = p.eye;
    A.blob(e.x, e.y, e.r * 1.25, e.r * 1.25, 0, 0.12, { op: 'add' });
    A.blob(e.x, e.y, e.r, e.r, 0, 1, { op: 'cut' });
    if (e.ring) {
      const plates = 14;
      for (let i = 0; i < plates; i++) {
        const a = (i / plates) * TAU;
        A.blob(e.x + Math.cos(a) * e.r * 0.72, e.y + Math.sin(a) * e.r * 0.72, e.r * 0.24, e.r * 0.15, a, 0.42);
      }
    }
  }
  for (const c of p.cracks || []) A.tube(c, 0.14, { op: 'sub', edge: 0 });
  for (const q of p.diag) A.blob(q.x, q.y, q.rx, q.ry, q.rot || 0, 1, { op: 'diag' });
}

const veins = (A, mid, side, count, reach, bend, r, depth) => {
  const list = [];
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const [x, y] = along(mid, t);
    const a = angleAt(mid, t) + side * bend;
    const L = reach(t);
    list.push([[x, y, r], [x + Math.cos(a) * L * 0.55, y + Math.sin(a) * L * 0.55, r * 0.8], [x + Math.cos(a - side * 0.25) * L, y + Math.sin(a - side * 0.25) * L, r * 0.5]]);
  }
  if (list.length) A.tubes(list, depth, { op: 'sub', edge: 0 });
};

/** A leaf blade around a midline; width(t) is the half width. */
function leaf(A, mid, width, h, o) {
  const L = [], R = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, [x, y] = along(mid, t), a = angleAt(mid, t) + Math.PI / 2, w = width(t);
    L.push([x + Math.cos(a) * w, y + Math.sin(a) * w]);
    R.unshift([x - Math.cos(a) * w, y - Math.sin(a) * w]);
  }
  A.poly(L.concat(R), h, 0.05, o);
}

// --- one generator per group

const GEN = {
  ammonoid(A, r) {
    const b = r.range(0.1, 0.15), q = Math.exp(TAU * b), K = ((1 - 1 / q) / (1 + 1 / q)) * 1.08;
    const turns = r.range(3.2, 4.2), max = turns * TAU, ribs = r.int(20, 34), strong = r.range(0.07, 0.15);
    const R = (th) => 0.6 * Math.exp(b * (th - max));
    const pt = (th, k = 0, s = 1) => { const R0 = R(th), q2 = R0 * (1 + k * K * s); return [Math.cos(th) * q2, Math.sin(th) * q2]; };
    const pts = [];
    for (let i = 0; i <= turns * 40; i++) { const th = (i / (turns * 40)) * max; pts.push([...pt(th), R(th) * K]); }
    A.tube(pts, 0.8);
    const grooves = [];
    for (let th = max - TAU * 2.2; th < max; th += TAU / ribs) {
      const s = R(th) * 0.028;
      grooves.push([[...pt(th - 0.03, -0.9), s], [...pt(th, 0), s * 1.3], [...pt(th + 0.07, 0.95), s]]);
    }
    A.tubes(grooves, strong, { op: 'sub', edge: 0 });
    const s0 = max - r.range(3, 3.4), n = r.int(6, 8), sut = [];
    const lobes = r.int(4, 6);
    for (let i = 0; i < n; i++) {
      const th = s0 + i * 0.3, line = [];
      for (let j = 0; j <= lobes * 2; j++) line.push([...pt(th + (j % 2 ? 0.1 : -0.03), -0.92 + (1.84 * j) / (lobes * 2)), 0.011]);
      sut.push(line);
    }
    A.tubes(sut, 0.26, { op: 'sub', edge: 0.4 });
    const mark = [];
    for (let th = s0 - 0.15; th < s0 + n * 0.3; th += 0.08) mark.push([...pt(th), R(th) * K * 0.98]);
    A.tube(mark, 1, { op: 'diag' });
    return 'shell';
  },

  trilobite(A, r) {
    const n = r.int(8, 13), w = r.range(0.46, 0.56), tail = r.range(0.18, 0.3), spine = r.range(0.1, 0.42), axis = r.range(0.28, 0.36);
    const top = -0.42, bot = 0.5, step = (bot - top) / n;
    A.poly(curve([[-w * 1.12, top + 0.03], [-w, -0.72], [-w * 0.5, -0.9], [0, -0.95], [w * 0.5, -0.9], [w, -0.72], [w * 1.12, top + 0.03], [0, top + 0.05]]), 0.5, 0.12);
    for (const s of [-1, 1]) A.tube([[s * w * 1.05, top - 0.1, 0.05], [s * w * 1.17, top + spine * 0.5, 0.035], [s * w * 1.1, top + spine + 0.1, 0.01]], 0.4);
    for (let i = 0; i < n; i++) {
      const y = top + step * (i + 0.5), k = w * (1 - 0.5 * (i / n) ** 1.8), a = k * axis;
      for (const s of [-1, 1]) A.tube([[s * a, y, step * 0.5], [s * k * 0.75, y + step * 0.12, step * 0.47], [s * k * 1.06, y + step * 0.75, step * 0.2]], 0.42);
      A.blob(0, y, a * 1.08, step * 0.62, 0, 0.72);
    }
    const tw = w * 0.56;
    A.poly(curve([[-tw, bot - 0.02], [-tw * 0.75, bot + tail * 0.7], [0, bot + tail], [tw * 0.75, bot + tail * 0.7], [tw, bot - 0.02]]), 0.46, 0.08);
    for (let i = 0; i < 4; i++) A.blob(0, bot + tail * (0.05 + i * 0.18), tw * 0.36 * (1 - i * 0.17), tail * 0.12, 0, 0.62);
    A.blob(0, -0.66, w * 0.4, 0.23, 0, 0.85);
    A.tubes([[[-w * 0.36, -0.58, 0.012], [w * 0.36, -0.58, 0.012]], [[-w * 0.38, -0.5, 0.014], [w * 0.38, -0.5, 0.014]]], 0.2, { op: 'sub', edge: 0 });
    for (const s of [-1, 1]) { A.blob(s * w * 0.62, -0.63, 0.085, 0.05, s * 0.9, 0.85); A.blob(s * w * 0.62, -0.63, 0.04, 0.02, s * 0.9, 0.12, { op: 'sub' }); }
    A.blob(0, 0.02, w * 1.1, 0.44, 0, 1, { op: 'diag' });
    return 'shell';
  },

  graptoloid(A, r) {
    const blades = r.int(2, 4), teeth = r.int(17, 26), both = r.chance(0.5), bend = r.range(-0.25, 0.25), len = r.range(1.5, 1.7);
    for (let b = 0; b < blades; b++) {
      const x0 = (b - (blades - 1) / 2) * r.range(0.34, 0.46), tilt = r.range(-0.16, 0.16), L = len * (b ? r.range(0.6, 0.95) : 1);
      const mid = curve([[x0 - tilt * 0.8, L / 2], [x0 + bend * 0.25, 0], [x0 + tilt * 0.8, -L / 2]], false, 8);
      A.tube(mid.map(([x, y], i) => [x, y, 0.026 + 0.014 * Math.sin((i / mid.length) * Math.PI)]), 0.6);
      const mark = mid.map(([x, y]) => [x, y, 0.13]);
      for (let i = 1; i < teeth; i++) {
        const t = i / teeth, [x, y] = along(mid, t), a = angleAt(mid, t), size = 0.085 * Math.min(1, 0.4 + t * 2);
        for (const s of both ? [-1, 1] : [1]) {
          const u = a + s * 0.95;
          A.tube([[x, y, 0.03], [x + Math.cos(u) * size, y + Math.sin(u) * size, 0.022], [x + Math.cos(u) * size * 1.35, y + Math.sin(u) * size * 1.35, 0.008]], 0.52);
        }
      }
      A.tube(mark.slice(8, -4), 1, { op: 'diag' });
    }
    return 'carbon';
  },

  conodont(A, r) {
    const teeth = r.int(9, 14), arch = r.range(0.14, 0.34), cusp = r.range(0.7, 0.92), at = r.range(0.2, 0.36), lean = r.range(-0.3, 0.05);
    const base = curve([[-0.82, 0.34 + arch * 0.4], [-0.35, 0.34 - arch * 0.3], [0.2, 0.32 - arch * 0.3], [0.84, 0.42 + arch * 0.6]], false, 8);
    for (let i = 0; i < teeth; i++) {
      const t = 0.04 + (0.92 * i) / (teeth - 1), [x, y] = along(base, t);
      if (Math.abs(t - at) < 0.05) continue;
      tooth(A, x, y, 0.42 - 0.2 * Math.abs(t - at) - 0.1 * t, 0.045, -Math.PI / 2 + lean + 0.3 * (t - 0.4), -0.2, 0.55);
    }
    const [cx, cy] = along(base, at);
    tooth(A, cx, cy + 0.02, cusp, 0.1, -Math.PI / 2 + lean, -0.35, 0.85, { d: true });
    A.tube(base.map(([x, y], i) => [x, y + 0.03, 0.1 - 0.05 * Math.abs(i / base.length - at)]), 0.75);
    A.tube(base.slice(2, -2).map(([x, y]) => [x, y + 0.07, 0.02]), 0.2, { op: 'sub', edge: 0 });
    A.blob(-0.05, 0.16, 0.6, 0.26, 0, 1, { op: 'diag' });
    return 'enamel';
  },

  eurypterid(A, r) {
    const w = r.range(0.27, 0.34), tail = r.range(0.28, 0.42), paddle = r.range(0.36, 0.48), claw = r.chance(0.5);
    for (const s of [-1, 1]) {
      const px = s * (w + paddle), py = -0.3;
      A.tube(curve([[s * w * 0.7, -0.62, 0.045], [s * (w + paddle * 0.55), -0.6, 0.045], [px, py, 0.05]], false, 5), 0.42);
      A.blob(px + s * 0.03, py + 0.1, 0.16, 0.095, s * 1.1, 0.52);
      for (let i = 0; i < 3; i++) A.tube(curve([[s * w * 0.7, -0.7 - i * 0.05, 0.028], [s * (w + 0.18), -0.82 - i * 0.04, 0.024], [s * (w + 0.28 - i * 0.07), -0.66 - i * 0.12, 0.01]], false, 4), 0.32);
      if (claw) A.tube(curve([[s * w * 0.4, -0.86, 0.03], [s * w * 0.8, -0.98, 0.028], [s * w * 0.35, -0.97, 0.01]], false, 4), 0.4);
    }
    const n = 12, top = -0.46;
    let y = top;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), k = i < 6 ? w * (1 + 0.1 * Math.sin((i / 6) * Math.PI)) : w * lerp(0.92, 0.2, (i - 5) / 6), H = lerp(0.105, 0.075, t);
      A.blob(0, y + H / 2, k, H * 0.68, 0, 0.62, { edge: 0.5 });
      y += H * 0.94;
    }
    A.tube([[0, y - 0.02, 0.05], [0, y + tail * 0.5, 0.026], [0, Math.min(0.97, y + tail), 0.006]], 0.55);
    A.poly(curve([[-w, -0.45], [-w * 1.02, -0.68], [-w * 0.55, -0.86], [w * 0.55, -0.86], [w * 1.02, -0.68], [w, -0.45]]), 0.66, 0.1);
    for (const s of [-1, 1]) { A.blob(s * w * 0.52, -0.7, 0.06, 0.036, s * 0.9, 0.18, { op: 'add' }); A.blob(s * (w + paddle + 0.03), -0.2, 0.19, 0.17, 0, 1, { op: 'diag' }); }
    A.blob(0, y, 0.12, tail, 0, 1, { op: 'diag' });
    A.blob(0, -0.66, w * 1.1, 0.25, 0, 1, { op: 'diag' });
    return 'shell';
  },

  placoderm(A, r) {
    const deep = r.range(-0.06, 0.06), jut = r.range(0.16, 0.26), eye = r.range(0.11, 0.14);
    A.poly(curve([[-0.62, 0.2], [-0.3, 0.42], [0.24, 0.5], [0.36, 0.62], [-0.1, 0.72], [-0.56, 0.55]]), 0.6, 0.07);
    A.poly([[-0.66, 0.02], [-0.46, 0.06], [-0.44, jut + 0.16], [-0.55, 0.42]], 0.72, 0.05);                      // upper fang plate
    A.poly([[-0.42, 0.1], [-0.02, 0.16], [-0.1, 0.33], [-0.38, 0.26]], 0.66, 0.04);                              // slicing plate
    A.poly([[-0.66, 0.5], [-0.62, 0.12], [-0.52, 0.34], [-0.3, 0.36], [0.02, 0.38], [0.02, 0.5]], 0.68, 0.05);  // lower blade
    A.poly(curve([[-0.74, 0.02], [-0.68, -0.3], [-0.4, -0.58 + deep], [0.05, -0.68 + deep], [0.5, -0.6], [0.8, -0.3], [0.84, 0.12], [0.6, 0.4], [0.28, 0.36], [0.05, 0.14], [-0.4, 0.1]]), 0.82, 0.16);
    A.blob(-0.38, -0.2, eye * 1.4, eye * 1.4, 0, 0.12, { op: 'add' });
    A.blob(-0.38, -0.2, eye, eye, 0, 1, { op: 'cut' });
    for (let i = 0; i < 4; i++) { const a = i * (TAU / 4) + 0.5; A.blob(-0.38 + Math.cos(a) * eye * 0.68, -0.2 + Math.sin(a) * eye * 0.68, eye * 0.42, eye * 0.26, a + Math.PI / 2, 0.4); }
    const j = () => r.range(-0.04, 0.04), g = 0.013;
    A.tubes([
      curve([[-0.24, -0.62 + deep, g], [-0.14 + j(), -0.34, g], [-0.2, -0.05, g], [-0.1, 0.12, g]], false),
      curve([[0.24, -0.66 + deep, g], [0.2 + j(), -0.36, g], [0.3, -0.05, g], [0.22, 0.3, g]], false),
      curve([[0.6, -0.54, g], [0.52 + j(), -0.2, g], [0.58, 0.1, g], [0.5, 0.4, g]], false),
      curve([[-0.18, -0.24 + j(), g], [0.2, -0.3, g], [0.53, -0.22, g], [0.82, -0.14, g]], false),
      curve([[-0.18, -0.02, g], [0.05, 0 + j(), g], [0.29, -0.04, g], [0.56, 0.08, g]], false),
    ], 0.3, { op: 'sub', edge: 0.2 });
    const n = makeNoise(`plate${r()}`);
    A.grain = (x, y) => (n(x * 0.32, y * 0.32) - 0.5) * 0.12;
    A.blob(-0.34, 0.28, 0.42, 0.32, 0, 1, { op: 'diag' });
    A.blob(0.1, -0.2, 0.36, 0.22, 0, 1, { op: 'diag' });
    return 'bone';
  },

  rugose(A, r) {
    const bend = r.range(0.25, 0.55), wide = r.range(0.34, 0.44), septa = r.int(20, 30), rings = r.int(9, 15);
    const mid = curve([[-0.5 * bend - 0.3, 0.86], [-0.2 - bend * 0.35, 0.4], [0.02, -0.02], [0.24, -0.38]], false, 8);
    A.tube(mid.map(([x, y], i) => [x, y, lerp(0.03, wide, (i / (mid.length - 1)) ** 0.85)]), 0.72);
    const g = [];
    for (let i = 1; i < rings; i++) {
      const t = (i / rings) ** 0.8, [x, y] = along(mid, t), a = angleAt(mid, t) + Math.PI / 2, w = lerp(0.03, wide, t ** 0.85);
      g.push(curve([[x - Math.cos(a) * w, y - Math.sin(a) * w, 0.012], [x - Math.sin(a) * w * 0.25, y + Math.cos(a) * w * 0.25, 0.016], [x + Math.cos(a) * w, y + Math.sin(a) * w, 0.012]], false, 4));
    }
    A.tubes(g, 0.17, { op: 'sub', edge: 0 });
    const [cx, cy] = mid[mid.length - 1], rot = angleAt(mid, 1) + Math.PI / 2, ry = wide * 0.62;
    A.blob(cx, cy, wide * 1.04, ry * 1.06, rot, 0.95, { edge: 0.85 });
    A.blob(cx, cy, wide * 0.9, ry * 0.9, rot, 0.5, { op: 'sub', edge: 0.1 });
    const spokes = [];
    for (let i = 0; i < septa; i++) {
      const a = (i / septa) * TAU, f = (q) => { const x = Math.cos(a) * wide * q, y = Math.sin(a) * ry * q; return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]; };
      spokes.push([[...f(i % 2 ? 0.45 : 0.16), 0.009], [...f(0.95), 0.015]]);
    }
    A.tubes(spokes, 0.32, { op: 'add', edge: 0.5 });
    A.blob(cx, cy, wide * 1.08, ry * 1.1, rot, 1, { op: 'diag' });
    return 'shell';
  },

  fusulinid(A, r) {
    const n = r.int(5, 7), plump = r.range(0.3, 0.42), furrows = r.int(5, 8), cutOne = r.int(0, 1);
    const spots = r.shuffle([[-0.45, -0.52], [0.4, -0.58], [-0.02, -0.05], [-0.52, 0.42], [0.48, 0.38], [0.62, -0.1], [0.0, 0.72]]).slice(0, n);
    spots.unshift(spots.splice(spots.findIndex((s) => s[0] === spots[0][0]), 1)[0]);
    spots.forEach(([x, y], k) => {
      const L = r.range(0.32, 0.42), a = r.range(-0.6, 0.6), w = L * plump, co = Math.cos(a), si = Math.sin(a);
      const at = (u, v) => [x + u * co - v * si, y + u * si + v * co];
      const spindle = [];
      for (let i = 0; i <= 18; i++) { const u = -1 + (2 * i) / 18; spindle.push([...at(u * L, 0), Math.max(0.006, w * (1 - u * u) ** 0.8)]); }
      A.tube(spindle, 0.75);
      const lines = [];
      if (k === cutOne) {
        for (let q = 1; q <= 4; q++) for (const s of [-1, 1]) lines.push(Array.from({ length: 13 }, (_, i) => { const u = -1 + i / 6; return [...at(u * L * 0.9 * (q / 4.4), s * w * (q / 4.6) * (1 - u * u) ** 0.8), 0.009]; }));
      } else {
        for (let q = 0; q < furrows; q++) { const s = -0.82 + (1.64 * q) / (furrows - 1); lines.push(Array.from({ length: 13 }, (_, i) => { const u = -0.94 + (1.88 * i) / 12; return [...at(u * L, s * w * (1 - u * u) ** 0.8), 0.01]; })); }
      }
      A.tubes(lines, 0.24, { op: 'sub', edge: 0.1 });
      if (k < 4) A.blob(x, y, L, w * 1.1, a, 1, { op: 'diag' });
    });
    return 'shell';
  },

  belemnite(A, r) {
    const n = r.int(2, 4), fat = r.range(0.085, 0.125), base = r.range(-0.5, 0.5);
    for (let k = 0; k < n; k++) {
      const a = base + r.range(-0.35, 0.35) + (k % 2 ? Math.PI : 0), off = (k - (n - 1) / 2) * (0.92 / Math.max(2, n - 0.4)), L = r.range(0.62, 0.8), w = fat * r.range(0.85, 1.1);
      const cx = -Math.sin(base) * off, cy = Math.cos(base) * off, co = Math.cos(a), si = Math.sin(a);
      const at = (u) => [cx + co * L * u, cy + si * L * u];
      A.tube([[...at(-1), w * 0.95], [...at(-0.3), w], [...at(0.35), w * 0.98], [...at(0.7), w * 0.66], [...at(1), 0.01]], 0.85);
      A.tube([[...at(-0.2), 0.008], [...at(0.8), 0.014]], 0.32, { op: 'sub', edge: 0.2 });
      A.blob(...at(-1), w * 0.72, w * 0.72, 0, 0.36, { op: 'sub', edge: 0.2 });
      A.tube([[...at(-0.35), w], [...at(1), w]], 1, { op: 'diag' });
    }
    return 'amber';
  },

  ichthyosaur(A, r) {
    const snout = r.range(-0.95, -0.88), eye = r.range(0.175, 0.215), n = r.int(22, 30);
    skull(A, {
      teeth: [
        { n, x0: snout + 0.05, x1: 0.02, y0: 0.13, y1: 0.12, len: 0.075, w: 0.016, dir: 1 },
        { n, x0: snout + 0.08, x1: 0.0, y0: 0.25, y1: 0.26, len: 0.07, w: 0.016, dir: -1 },
      ],
      jaw: [[snout + 0.03, 0.24], [-0.3, 0.24], [0.3, 0.26], [0.82, 0.18], [0.84, 0.28], [0.4, 0.4], [-0.2, 0.34], [snout + 0.03, 0.28]],
      head: [[snout, 0.1], [-0.4, 0.0], [0.0, -0.14], [0.3, -0.34], [0.62, -0.32], [0.82, -0.08], [0.8, 0.16], [0.4, 0.2], [-0.1, 0.15], [snout, 0.15]],
      holes: [{ x: -0.06, y: -0.02, rx: 0.075, ry: 0.024, rot: -0.3 }],
      eye: { x: 0.38, y: -0.06, r: eye, ring: true },
      ridges: [[[snout + 0.1, 0.09, 0.02], [-0.15, 0.04, 0.025]]],
      cracks: [curve([[0.1, 0.1, 0.008], [-0.2, 0.07, 0.008], [-0.6, 0.11, 0.008]], false)],
      diag: [{ x: 0.38, y: -0.06, rx: 0.3, ry: 0.3 }, { x: -0.45, y: 0.17, rx: 0.42, ry: 0.13 }],
    });
    return 'bone';
  },

  mosasaur(A, r) {
    const n = r.int(9, 12), len = r.range(0.13, 0.17), tall = r.range(-0.32, -0.24);
    const size = (f) => len * (0.8 + 0.4 * Math.sin(f * Math.PI));
    skull(A, {
      teeth: [
        { n, x0: -0.82, x1: 0.16, y0: 0.06, y1: 0.12, len: size, w: 0.04, dir: 1, bend: -0.35 },
        { n: n - 1, x0: -0.76, x1: 0.02, y0: 0.38, y1: 0.42, len: size, w: 0.038, dir: -1, bend: 0.3 },
      ],
      jaw: [[-0.86, 0.36], [-0.3, 0.37], [0.12, 0.37], [0.5, 0.28], [0.9, 0.24], [0.93, 0.36], [0.55, 0.52], [0.1, 0.56], [-0.4, 0.5], [-0.84, 0.46]],
      head: [[-0.9, 0.04], [-0.72, -0.1], [-0.2, -0.2], [0.2, tall], [0.6, tall + 0.03], [0.9, -0.1], [0.92, 0.12], [0.6, 0.2], [0.2, 0.15], [-0.3, 0.11], [-0.86, 0.1]],
      holes: [{ x: -0.36, y: -0.07, rx: 0.13, ry: 0.032, rot: -0.12 }, { x: 0.6, y: -0.08, rx: 0.13, ry: 0.06, rot: 0.1 }],
      eye: { x: 0.27, y: -0.1, r: 0.085 },
      cracks: [curve([[0.16, 0.34, 0.018], [0.2, 0.44, 0.02], [0.13, 0.57, 0.018]], false)], // the extra jaw hinge
      diag: [{ x: -0.3, y: 0.25, rx: 0.52, ry: 0.17 }, { x: 0.17, y: 0.45, rx: 0.16, ry: 0.14 }],
    });
    return 'bone';
  },

  rudist(A, r) {
    const bend = r.range(-0.22, 0.22), w = r.range(0.3, 0.37), ribs = r.int(6, 9), lid = r.range(0.2, 0.28), rings = r.int(4, 7);
    const mid = curve([[-bend, 0.88], [bend * 0.4, 0.4], [bend * 0.3, 0.0], [0, -0.38]], false, 8);
    const W = (t) => lerp(0.13, w, t ** 0.6);
    A.tube(mid.map(([x, y], i) => [x, y, W(i / (mid.length - 1))]), 0.72, { edge: 0.4 });
    const g = [];
    for (let k = 0; k < ribs; k++) { const s = -0.85 + (1.7 * k) / (ribs - 1); g.push(mid.map((_, i) => { const t = i / (mid.length - 1), [x, y] = along(mid, t), a = angleAt(mid, t) + Math.PI / 2; return [x + Math.cos(a) * W(t) * s, y + Math.sin(a) * W(t) * s, 0.016]; })); }
    A.tubes(g, 0.22, { op: 'sub', edge: 0 });
    for (let i = 1; i < rings; i++) { const t = i / rings, [x, y] = along(mid, t); A.tube(curve([[x - W(t), y - 0.03, 0.02], [x, y + 0.04, 0.03], [x + W(t), y - 0.03, 0.02]], false, 4), 0.12, { op: 'add' }); }
    A.blob(0, -0.42, w * 1.12, 0.09, 0, 0.9, { edge: 0.6 });
    A.poly(curve([[-w * 1.06, -0.48], [-w * 0.8, -0.48 - lid * 0.75], [0, -0.48 - lid], [w * 0.8, -0.48 - lid * 0.75], [w * 1.06, -0.48], [0, -0.44]]), 0.95, 0.16);
    const spokes = [];
    for (let k = 0; k < 9; k++) { const s = -0.9 + (1.8 * k) / 8; spokes.push([[s * 0.15, -0.46 - lid * 0.85, 0.009], [s * w, -0.5, 0.013]]); }
    A.tubes(spokes, 0.16, { op: 'sub', edge: 0 });
    A.tube([[-w * 1.1, -0.46, 0.012], [w * 1.1, -0.46, 0.012]], 0.35, { op: 'sub', edge: 0.3 });
    A.blob(0, -0.52, w * 1.2, lid * 1.15, 0, 1, { op: 'diag' });
    return 'shell';
  },

  nummulite(A, r) {
    const n = r.int(3, 5), whorls = r.int(6, 8), cham = r.int(22, 30);
    const spots = [[-0.32, -0.3, 0.42], [0.46, 0.22, 0.36], [-0.38, 0.52, 0.27], [0.42, -0.55, 0.24], [0.02, 0.8, 0.13]].slice(0, n);
    spots.forEach(([x, y, R], k) => {
      A.blob(x, y, R, R * r.range(0.93, 1), r.range(0, 3), 0.7, { edge: 0.5 });
      if (k === 2) { for (let i = 0; i < 14; i++) { const a = i * 2.4, q = R * Math.sqrt(i / 15); A.blob(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.02, 0.02, 0, 0.14, { op: 'add' }); } return; }
      const line = [], sep = [], r0 = r() * TAU;
      for (let i = 0; i <= whorls * 30; i++) { const t = i / (whorls * 30), a = r0 + t * whorls * TAU, q = R * 0.94 * t; line.push([x + Math.cos(a) * q, y + Math.sin(a) * q, 0.007]); }
      A.tube(line, 0.24, { op: 'sub', edge: 0.3 });
      for (let w = 2; w < whorls; w++) for (let c = 0; c < (cham * w) / whorls; c++) {
        const a = r0 + ((c + w * 0.4) / ((cham * w) / whorls)) * TAU, q = (R * 0.94 * (w + ((a - r0) / TAU) % 1)) / whorls, q2 = q - (R * 0.94) / whorls;
        sep.push([[x + Math.cos(a) * q, y + Math.sin(a) * q, 0.005], [x + Math.cos(a - 0.1) * q2, y + Math.sin(a - 0.1) * q2, 0.005]]);
      }
      A.tubes(sep, 0.16, { op: 'sub', edge: 0.3 });
      A.blob(x, y, R * 0.8, R * 0.8, 0, 1, { op: 'diag' });
    });
    return 'shell';
  },

  shark(A, r) {
    const w = r.range(0.56, 0.68), lean = r.range(-0.14, 0.14), tip = r.range(0.8, 0.9), n = r.int(26, 36);
    const edge = (s) => curve([[s * w, -0.28], [s * w * 0.72 + lean * 0.2, 0.12], [s * w * 0.32 + lean * 0.7, 0.56], [lean, tip]], false, 8);
    const L = edge(-1), R = edge(1);
    const saw = (e, s) => Array.from({ length: n * 2 }, (_, i) => { const p = along(e, i / (n * 2)); return [p[0] + s * (i % 2 ? 0.016 : -0.006), p[1]]; });
    A.poly([...saw(L, -1), [lean, tip], ...saw(R, 1).reverse(), [0, -0.3]], 0.72, 0.2, { edge: 0.2 });
    A.poly(curve([[-w * 1.06, -0.3], [-w * 0.94, -0.66], [-w * 0.55, -0.78], [-0.12, -0.6], [0.12, -0.6], [w * 0.55, -0.78], [w * 0.94, -0.66], [w * 1.06, -0.3], [w * 0.5, -0.2], [0, -0.04], [-w * 0.5, -0.2]]), 0.9, 0.14, { edge: 0.4 });
    A.tube(curve([[-w * 0.95, -0.27, 0.022], [-w * 0.45, -0.22, 0.03], [0, -0.05, 0.04], [w * 0.45, -0.22, 0.03], [w * 0.95, -0.27, 0.022]], false), 0.3, { op: 'sub', edge: 0.2 });
    A.blob(0, -0.5, 0.025, 0.025, 0, 0.4, { op: 'sub' });
    A.poly([[-w * 1.1, -0.2], [w * 1.1, -0.2], [lean + 0.1, 1], [lean - 0.1, 1]], 1, 0.01, { op: 'diag' });
    return 'enamel';
  },

  zosterophyll(A, r) {
    const stems = r.int(2, 4), fork = r.range(0.28, 0.42), balls = r.int(7, 11);
    const grow = (x, y, a, L, w, depth) => {
      const mid = curve([[x, y], [x + Math.cos(a) * L * 0.5 + r.range(-0.04, 0.04), y + Math.sin(a) * L * 0.5], [x + Math.cos(a) * L, y + Math.sin(a) * L]], false, 6);
      A.tube(mid.map(([p, q]) => [p, q, w]), 0.55);
      if (depth === 0) {
        for (let i = 0; i < balls; i++) {
          const t = 0.2 + (0.8 * i) / balls, [p, q] = along(mid, t), s = i % 2 ? 1 : -1, u = angleAt(mid, t) + s * 1.3;
          A.tube([[p, q, 0.012], [p + Math.cos(u) * 0.05, q + Math.sin(u) * 0.05, 0.012]], 0.4);
          A.blob(p + Math.cos(u) * 0.078, q + Math.sin(u) * 0.078, 0.042, 0.034, u, 0.78);
        }
        A.tube(mid.slice(1).map(([p, q]) => [p, q, 0.12]), 1, { op: 'diag' });
        return;
      }
      const [p, q] = mid[mid.length - 1];
      for (const s of [-1, 1]) grow(p, q, a + s * fork, L * 0.92, w * 0.82, depth - 1);
    };
    for (let i = 0; i < stems; i++) grow((i - (stems - 1) / 2) * 0.4, 0.88, -Math.PI / 2 + (i - (stems - 1) / 2) * 0.1, stems > 2 ? 0.88 : 0.66, 0.036, stems > 2 ? 1 : 2);
    return 'carbon';
  },

  archaeopteris(A, r) {
    const n = r.int(6, 8), fan = r.range(0.095, 0.12), sweep = r.range(0.75, 1), stem = curve([[-0.1, 0.94], [0.02, 0.2], [0.06, -0.9]], false, 10);
    for (let i = 0; i < n; i++) {
      const t = 0.12 + (0.82 * i) / n, [x, y] = along(stem, t), L = 0.72 * (1 - t * 0.55);
      for (const s of [-1, 1]) {
        const a = angleAt(stem, t) + s * sweep, tw = [[x, y], [x + Math.cos(a) * L, y + Math.sin(a) * L]];
        const count = Math.round(L / 0.095);
        for (let k = 1; k <= count; k++) for (const q of [-1, 1]) {
          const [px, py] = along(tw, k / count), b = a + q * 0.72, R = fan * (1 - 0.35 * (k / count));
          const arc = [[px, py]];
          for (let j = -3; j <= 3; j++) arc.push([px + Math.cos(b + j * 0.17) * R * (j % 2 ? 1.3 : 1.2), py + Math.sin(b + j * 0.17) * R * (j % 2 ? 1.3 : 1.2)]);
          A.poly(arc, 0.42, 0.02, { edge: 0.5, z: 0.02 * (k % 3) });
          if (R > 0.07) A.tubes([-0.3, 0, 0.3].map((j) => [[px, py, 0.004], [px + Math.cos(b + j) * R * 1.1, py + Math.sin(b + j) * R * 1.1, 0.005]]), 0.14, { op: 'sub', edge: 0.2 });
        }
        A.tube(tw.map(([p, q], j) => [p, q, 0.014 - j * 0.008]), 0.6);
      }
    }
    A.tube(stem.map(([x, y], i) => [x, y, 0.034 - 0.02 * (i / stem.length)]), 0.78);
    A.blob(0, -0.1, 0.62, 0.55, 0, 1, { op: 'diag' });
    return 'carbon';
  },

  scaletree(A, r) {
    const w = r.range(0.42, 0.54), s = r.range(0.115, 0.15), tall = r.range(1.5, 1.9), top = r.range(-0.03, 0.03);
    const edge = []; const nz = makeNoise(`bark${r()}`);
    for (let i = 0; i <= 14; i++) edge.push([-w + (nz(i * 0.7, 1) - 0.5) * 0.09, -0.92 + (1.84 * i) / 14]);
    for (let i = 14; i >= 0; i--) edge.push([w + (nz(i * 0.7, 9) - 0.5) * 0.09, -0.92 + (1.84 * i) / 14 + top]);
    A.poly(edge, 0.62, 0.3, { edge: 0.45 });
    const H = s * tall;
    for (let row = -12; row <= 12; row++) for (let c = -7; c <= 7; c++) {
      const x = (c + (row & 1 ? 0.5 : 0)) * s, y = (row * H) / 2;
      if (Math.abs(x) > w - s * 0.35 || Math.abs(y) > 0.92 - H * 0.35) continue;
      A.poly([[x, y - H * 0.47], [x + s * 0.44, y], [x, y + H * 0.47], [x - s * 0.44, y]], 0.24, s * 0.3, { op: 'add', edge: 0.35 });
      A.blob(x, y - H * 0.1, s * 0.16, s * 0.12, 0, 0.2, { op: 'sub' });
      A.tube([[x, y + H * 0.06, 0.006], [x, y + H * 0.36, 0.006]], 0.12, { op: 'sub', edge: 0 });
    }
    A.blob(0, 0, w * 0.95, 0.62, 0, 1, { op: 'diag' });
    return 'carbon';
  },

  synapsid(A, r) {
    const fang = r.range(0.2, 0.28), n = r.int(9, 13), brow = r.range(-0.44, -0.36), gap = r.range(0.1, 0.13);
    const size = (f, i) => (i === 3 || i === 4 ? fang : i < 3 ? 0.13 : 0.085);
    skull(A, {
      teeth: [
        { n, x0: -0.78, x1: 0.22, y0: 0.08, y1: 0.16, sag: 0.05, len: size, w: 0.034, dir: 1, bend: -0.4 },
        { n: n - 2, x0: -0.72, x1: 0.12, y0: 0.4, y1: 0.42, len: (f, i) => (i === 2 ? fang * 0.75 : 0.08), w: 0.03, dir: -1, bend: 0.3 },
      ],
      jaw: [[-0.82, 0.36], [-0.3, 0.38], [0.2, 0.38], [0.52, 0.28], [0.8, 0.26], [0.82, 0.4], [0.5, 0.6], [0.1, 0.62], [-0.5, 0.54], [-0.82, 0.48]],
      head: [[-0.86, 0.04], [-0.82, -0.12], [-0.4, -0.26], [0.0, -0.36], [0.28, brow], [0.62, brow + 0.14], [0.84, 0.08], [0.82, 0.28], [0.6, 0.26], [0.2, 0.18], [-0.4, 0.17], [-0.84, 0.12]],
      holes: [{ x: 0.52, y: -0.02, rx: gap, ry: gap * 1.25, rot: 0.2 }, { x: -0.72, y: -0.03, rx: 0.05, ry: 0.032 }],
      eye: { x: 0.2, y: -0.2, r: 0.095 },
      diag: [{ x: 0.5, y: -0.03, rx: 0.24, ry: 0.27 }, { x: -0.4, y: 0.25, rx: 0.42, ry: 0.18 }],
    });
    return 'bone';
  },

  glossopteris(A, r) {
    const n = r.int(3, 5), wide = r.range(0.13, 0.18), blunt = r.range(0.5, 0.8), vein = r.int(16, 22);
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k - (n - 1) / 2) * (1.9 / n) + r.range(-0.08, 0.08), L = r.range(1.25, 1.5), b = r.range(-0.18, 0.18);
      const mid = curve([[0, 0.8], [Math.cos(a + b) * L * 0.5, 0.8 + Math.sin(a + b) * L * 0.5], [Math.cos(a) * L * 0.98, 0.8 + Math.sin(a) * L]], false, 8);
      const W = (t) => wide * Math.sin(Math.PI * Math.min(1, t ** blunt * 0.94 + 0.06)) ** 0.55 * (t < 0.12 ? 0.3 + t * 5 : 1);
      leaf(A, mid, W, 0.46, { z: 0.05 * (k % 2) });
      for (const s of [-1, 1]) veins(A, mid, s, vein, (t) => W(t) * 1.15, 0.7, 0.0055, 0.13);
      A.tube(mid.map(([x, y], i) => [x, y, 0.02 - 0.014 * (i / mid.length)]), 0.18, { op: 'add', edge: 0.4 });
      A.tube(mid.slice(4, -2).map(([x, y]) => [x, y, wide * 0.8]), 1, { op: 'diag' });
    }
    return 'carbon';
  },

  dicroidium(A, r) {
    const open = r.range(0.42, 0.62), n = r.int(10, 14), lobe = r.range(0.15, 0.2), low = r.range(0.1, 0.25);
    const stalk = [[0, 0.95], [0.01, low]];
    const arms = [-1, 1].map((s) => curve([[0.01, low], [s * open * 0.55, low - 0.42], [s * open * 0.95, -0.9]], false, 8));
    const row = (mid, from, count, size) => {
      for (let i = 0; i < count; i++) {
        const t = from + ((1 - from) * i) / count, [x, y] = along(mid, t), a = angleAt(mid, t);
        for (const s of [-1, 1]) { const u = a + s * 1.15, L = size * (1 - 0.6 * t); A.tube([[x, y, 0.036], [x + Math.cos(u) * L * 0.6, y + Math.sin(u) * L * 0.6, 0.042], [x + Math.cos(u - s * 0.15) * L, y + Math.sin(u - s * 0.15) * L, 0.022]], 0.42, { edge: 0.6 }); }
      }
    };
    row(stalk, 0.35, 4, lobe * 0.9);
    arms.forEach((m) => row(m, 0.08, n, lobe));
    A.tube(stalk.map(([x, y]) => [x, y, 0.03]), 0.72);
    arms.forEach((m) => A.tube(m.map(([x, y], i) => [x, y, 0.028 - 0.018 * (i / m.length)]), 0.7));
    A.blob(0, low - 0.18, open * 0.95, 0.42, 0, 1, { op: 'diag' });
    return 'carbon';
  },

  dinosaur(A, r) {
    const n = r.int(11, 15), len = r.range(0.13, 0.18), horn = r.range(0.0, 0.12), tall = r.range(-0.56, -0.46);
    const size = (f, i) => len * (0.75 + 0.5 * Math.sin(f * Math.PI)) * (i % 3 === 1 ? 0.72 : 1);
    skull(A, {
      teeth: [
        { n, x0: -0.8, x1: 0.12, y0: 0.12, y1: 0.16, sag: 0.05, len: size, w: 0.032, dir: 1, bend: -0.55 },
        { n: n - 1, x0: -0.74, x1: 0.02, y0: 0.44, y1: 0.46, len: (f, i) => size(f, i) * 0.8, w: 0.028, dir: -1, bend: 0.5 },
      ],
      jaw: [[-0.84, 0.42], [-0.3, 0.44], [0.2, 0.42], [0.55, 0.32], [0.82, 0.32], [0.82, 0.46], [0.4, 0.66], [-0.2, 0.64], [-0.8, 0.54]],
      head: [[-0.9, 0.08], [-0.86, -0.18], [-0.6, -0.36], [-0.2, -0.42], [0.2, tall], [0.6, tall + 0.04], [0.82, -0.26], [0.78, 0.06], [0.86, 0.3], [0.6, 0.28], [0.3, 0.18], [-0.3, 0.17], [-0.86, 0.15]],
      holes: [
        { x: -0.18, y: -0.1, rx: 0.17, ry: 0.13, rot: -0.15 },
        { x: -0.7, y: -0.12, rx: 0.075, ry: 0.05, rot: -0.7 },
        { x: 0.5, y: 0.0, rx: 0.075, ry: 0.18, rot: 0.15 },
      ],
      eye: { x: 0.24, y: -0.22, r: 0.095 },
      ridges: [curve([[-0.1, -0.38, 0.03], [0.08, -0.46 - horn * 0.2, 0.05 + horn * 0.4], [0.3, -0.46, 0.03]], false)],
      diag: [{ x: -0.18, y: -0.1, rx: 0.28, ry: 0.24 }, { x: -0.36, y: 0.28, rx: 0.42, ry: 0.17 }],
    });
    return 'bone';
  },

  pterosaur(A, r) {
    const fold = r.range(0.3, 0.6), thick = r.range(0.04, 0.05), claw = r.range(0.1, 0.13), s = r.range(0.92, 1.02);
    const bone = (a, b, w, o) => A.tube([[...a, w * 1.55], [lerp(a[0], b[0], 0.14), lerp(a[1], b[1], 0.14), w], [lerp(a[0], b[0], 0.86), lerp(a[1], b[1], 0.86), w * 0.92], [...b, w * 1.4]], 0.75, o);
    const shoulder = [0.34 * s, 0.86 * s], elbow = [0.72 * s, 0.4 * s], wrist = [0.12 * s, 0.02 * s], hand = [-0.24 * s, -0.24 * s];
    bone(shoulder, elbow, thick * 1.25);
    bone(elbow, wrist, thick * 1.1); bone([elbow[0] - 0.02, elbow[1] + 0.09], [wrist[0] + 0.01, wrist[1] + 0.08], thick * 0.6);
    A.blob(wrist[0] - 0.02, wrist[1] - 0.01, 0.075, 0.06, 0.5, 0.8);
    bone(wrist, hand, thick * 1.05);
    let p = hand, a = Math.PI * (1 + 0.05) + 0.1;
    // the wing finger, four long bones folded back up and across
    a = -fold;
    const lens = [0.42, 0.36, 0.27, 0.2];
    lens.forEach((L, i) => { const q = [p[0] + Math.cos(a) * L * s, p[1] + Math.sin(a) * L * s]; bone(p, q, thick * (0.9 - i * 0.18), { d: true }); p = q; a -= 0.03 + i * 0.03; });
    for (let i = 0; i < 3; i++) {
      const base = [hand[0] + 0.02 - i * 0.012, hand[1] + 0.05 + i * 0.05], u = Math.PI + 0.55 - i * 0.42;
      const k1 = [base[0] + Math.cos(u) * 0.13, base[1] + Math.sin(u) * 0.13], k2 = [k1[0] + Math.cos(u - 0.3) * 0.12, k1[1] + Math.sin(u - 0.3) * 0.12];
      bone(base, k1, 0.018, { d: true }); bone(k1, k2, 0.016, { d: true });
      tooth(A, k2[0], k2[1], claw, 0.032, u - 0.9, -1.1, 0.7, { d: true });
    }
    return 'bone';
  },

  flowering(A, r) {
    const wide = r.range(0.3, 0.38), n = r.int(6, 8), petals = r.int(5, 7), teeth = r.int(11, 15);
    const mid = curve([[-0.62, 0.86], [-0.34, 0.36], [-0.16, -0.2], [-0.12, -0.88]], false, 8);
    const W = (t) => (t < 0.18 ? 0.012 : wide * Math.max(0, Math.sin(Math.PI * Math.min(1, (t - 0.18) / 0.82) ** 0.72)) ** 0.85);
    const L = [], R = [];
    for (let i = 0; i <= teeth * 2; i++) {
      const t = 0.18 + (0.82 * i) / (teeth * 2), [x, y] = along(mid, t), a = angleAt(mid, t) + Math.PI / 2, w = W(t) * (i % 2 ? 1.07 : 0.95) + 0.004;
      L.push([x + Math.cos(a) * w, y + Math.sin(a) * w]); R.unshift([x - Math.cos(a) * w, y - Math.sin(a) * w]);
    }
    A.poly([...L, ...R], 0.44, 0.05);
    for (const s of [-1, 1]) {
      const list = [];
      for (let i = 1; i <= n; i++) {
        const t = 0.2 + (0.68 * i) / n, [x, y] = along(mid, t), a = angleAt(mid, t) + s * 0.8, q = W(t) * 1.1;
        const e = [x + Math.cos(a) * q, y + Math.sin(a) * q], h = [x + Math.cos(a) * q * 0.55, y + Math.sin(a) * q * 0.55];
        list.push([[x, y, 0.012], [...e, 0.006]], [[...h, 0.007], [h[0] + Math.cos(a - s * 0.6) * q * 0.4, h[1] + Math.sin(a - s * 0.6) * q * 0.4, 0.004]], [[...h, 0.006], [h[0] + Math.cos(a + s * 0.7) * q * 0.3, h[1] + Math.sin(a + s * 0.7) * q * 0.3, 0.004]]);
      }
      A.tubes(list, 0.16, { op: 'add', edge: 0.3 });
    }
    A.tube(mid.map(([x, y], i) => [x, y, 0.024 - 0.014 * (i / mid.length)]), 0.68);
    const fx = 0.52, fy = 0.34;
    A.tube(curve([[-0.5, 0.9, 0.018], [0.1, 0.84, 0.018], [fx, fy + 0.1, 0.016]], false), 0.45);
    for (let i = 0; i < petals; i++) { const a = (i / petals) * TAU + 0.3, x = fx + Math.cos(a) * 0.19, y = fy + Math.sin(a) * 0.19; A.blob(x, y, 0.155, 0.085, a, 0.5, { z: 0.04 * (i % 2) }); A.tube([[fx, fy, 0.006], [fx + Math.cos(a) * 0.29, fy + Math.sin(a) * 0.29, 0.004]], 0.1, { op: 'sub', edge: 0 }); }
    for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 0.07 * Math.sqrt(i / 12); A.blob(fx + Math.cos(a) * q, fy + Math.sin(a) * q, 0.02, 0.02, 0, 0.85); }
    A.blob(fx, fy, 0.34, 0.34, 0, 1, { op: 'diag' });
    A.blob(-0.18, -0.18, 0.3, 0.4, 0, 1, { op: 'diag' });
    return 'carbon';
  },

  horse(A, r) {
    const n = r.int(6, 7), tall = r.range(0.09, 0.13), nose = r.range(-0.93, -0.86), brow = r.range(-0.4, -0.34);
    skull(A, {
      teeth: [
        { n: 3, x0: nose + 0.05, x1: nose + 0.15, y0: 0.14, y1: 0.17, len: 0.12, w: 0.032, dir: 1, lean: 0.4 },
        { n: 3, x0: nose + 0.06, x1: nose + 0.16, y0: 0.37, y1: 0.37, len: 0.11, w: 0.03, dir: -1, lean: -0.4 },
        { n, x0: -0.26, x1: 0.3, y0: 0.13, y1: 0.13, len: tall, w: 0.045, dir: 1, block: true },
        { n, x0: -0.26, x1: 0.28, y0: 0.4, y1: 0.36, len: tall, w: 0.044, dir: -1, block: true },
      ],
      jaw: [[nose + 0.02, 0.32], [-0.5, 0.37], [-0.2, 0.38], [0.3, 0.34], [0.52, 0.0], [0.7, 0.0], [0.72, 0.4], [0.5, 0.66], [0.1, 0.58], [-0.5, 0.48], [nose + 0.02, 0.43]],
      head: [[nose, 0.1], [nose + 0.06, -0.02], [-0.5, -0.14], [-0.05, -0.27], [0.32, brow], [0.68, -0.34], [0.88, -0.14], [0.86, 0.06], [0.5, 0.12], [0.1, 0.17], [-0.35, 0.17], [-0.6, 0.13], [nose + 0.04, 0.18]],
      holes: [{ x: nose + 0.27, y: 0.03, rx: 0.12, ry: 0.032, rot: -0.2 }],
      eye: { x: 0.36, y: -0.16, r: 0.095 },
      ridges: [curve([[-0.02, 0.02, 0.022], [0.3, 0.0, 0.03], [0.7, -0.06, 0.025]], false)],
      diag: [{ x: 0.02, y: 0.25, rx: 0.42, ry: 0.19 }, { x: nose + 0.14, y: 0.25, rx: 0.2, ry: 0.2 }],
    });
    return 'bone';
  },

  mammoth(A, r) {
    const n = r.int(13, 19), w = r.range(0.34, 0.42), bend = r.range(0.06, 0.16), wave = r.range(0.008, 0.02), nz = makeNoise(`molar${r()}`);
    const y0 = (x) => bend * (x * x * 1.6 - 0.4);
    const out = [];
    for (let i = 0; i <= 18; i++) { const x = -0.88 + (1.76 * i) / 18, k = 1 - Math.abs(x) ** 6 * 1.4; out.push([x, y0(x) - w * k + (nz(i, 1) - 0.5) * 0.04]); }
    for (let i = 18; i >= 0; i--) { const x = -0.88 + (1.76 * i) / 18, k = 1 - Math.abs(x) ** 6 * 1.4; out.push([x, y0(x) + w * k + (nz(i, 5) - 0.5) * 0.04]); }
    A.poly(out, 0.56, 0.12, { edge: 0.45 });
    const loops = [], inner = [];
    for (let i = 0; i < n; i++) {
      const x = -0.79 + (1.58 * i) / (n - 1), k = w * (1 - Math.abs(x) ** 5) * 0.86, t = 0.6 / n;
      const side = (s) => Array.from({ length: 11 }, (_, j) => { const f = -1 + j / 5; return [x + s * t * Math.sqrt(1 - f * f * 0.92) + Math.sin(j * 1.9 + i) * wave, y0(x) + f * k, 0.0115]; });
      loops.push(side(-1), side(1));
      inner.push([[x, y0(x) - k * 0.8, t * 0.45], [x, y0(x) + k * 0.8, t * 0.45]]);
    }
    A.tubes(loops, 0.4, { op: 'add', edge: 0.4 });
    A.tubes(inner, 0.16, { op: 'sub', edge: 0 });
    A.blob(0, 0, 0.72, w * 0.95, 0, 1, { op: 'diag' });
    return 'enamel';
  },
};

const UPRIGHT = new Set(['ichthyosaur', 'mosasaur', 'synapsid', 'dinosaur', 'horse', 'placoderm']);

/**
 * makeArt('ammonoid', seed, { N, plain, rare, neutral })
 * plain: the simpler replacement specimen. neutral: upright reference plate for identification.
 */
export function makeArt(group, seed, { N = 480, plain = false, rare = null, neutral = false } = {}) {
  const A = new Canvas(N);
  const r = stream(seed, plain ? 'plain' : 'art');
  const flip = !neutral && r.chance(0.5);
  const turn = neutral ? 0 : UPRIGHT.has(group) ? r.range(-0.35, 0.35) : r.range(-0.6, 0.6);
  const size = (neutral ? 0.95 : r.range(0.84, 0.92)) * (plain ? 0.86 : 1);
  const params = r.int(0, 1e9);
  const second = !plain && rare === 'pair';
  A.place(size * (second ? 0.86 : 1), turn, second ? -0.1 : 0, second ? -0.1 : 0, flip);
  const material = GEN[group](A, stream(params, 'form'));

  if (!plain && rare === 'eggs') {
    for (const [x, y] of [[0.6, 0.7], [0.76, 0.52], [0.8, 0.78]]) { A.place(1, 0, 0, 0, false); A.blob(x, y, 0.12, 0.09, x * 3, 0.6, { edge: 0.4 }); }
  }
  if (second) {
    const B = new Canvas(N);
    B.place(0.34, turn + 0.9, 0.62, 0.62, !flip);
    GEN[group](B, stream(params + 1, 'form'));
    for (let i = 0; i < A.h.length; i++) if (B.m[i] && B.h[i] * 0.7 > A.h[i]) { A.h[i] = B.h[i] * 0.7; A.m[i] = 1; }
  }

  // Surface grain, and a soft-tissue film where it survives.
  const grain = makeNoise(`${params}|grain`), f = 480 / N, h = A.h;
  let top = 0.01;
  for (let i = 0; i < h.length; i++) if (A.m[i]) {
    const x = (i % N) * f, y = ((i / N) | 0) * f;
    h[i] += (grain(x * 0.11, y * 0.11) - 0.5) * 0.05 + (grain(x * 0.55, y * 0.55) - 0.5) * 0.035 + (A.grain ? A.grain(x, y) : 0);
    if (h[i] < 0.02) h[i] = 0.02;
    if (h[i] > top) top = h[i];
  }
  let film = null;
  if (!plain && rare === 'soft') {
    film = new Uint8Array(N * N);
    const R = Math.round(N * 0.035), nz = makeNoise(`${params}|film`);
    const reach = distance(A.m, N, R * 2);
    for (let i = 0; i < film.length; i++) if (!A.m[i] && reach[i] < R * (0.4 + 1.3 * nz((i % N) * 0.03 * f, ((i / N) | 0) * 0.03 * f))) film[i] = 1;
    for (let i = 0; i < film.length; i++) if (film[i]) { A.m[i] = 1; h[i] = 0.03; }
  }
  for (let i = 0; i < h.length; i++) h[i] /= top;
  return { N, h, m: A.m, d: A.d, film, material };
}

/** Rough distance to the mask, capped (two-pass chamfer). */
function distance(mask, N, cap) {
  const d = new Float32Array(N * N).fill(cap);
  for (let i = 0; i < d.length; i++) if (mask[i]) d[i] = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    if (x) d[i] = Math.min(d[i], d[i - 1] + 1);
    if (y) { d[i] = Math.min(d[i], d[i - N] + 1); if (x) d[i] = Math.min(d[i], d[i - N - 1] + 1.41); if (x < N - 1) d[i] = Math.min(d[i], d[i - N + 1] + 1.41); }
  }
  for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) {
    const i = y * N + x;
    if (x < N - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
    if (y < N - 1) { d[i] = Math.min(d[i], d[i + N] + 1); if (x < N - 1) d[i] = Math.min(d[i], d[i + N + 1] + 1.41); if (x) d[i] = Math.min(d[i], d[i + N - 1] + 1.41); }
  }
  return d;
}

export const ART_GROUPS = Object.keys(GEN);
