// Deterministic randomness. Nothing in gen/ or logic/ may use Math.random().

export function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function mulberry32(a) {
  a >>>= 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An independent, named stream for one seed, with a few helpers attached. */
export function stream(seed, name) {
  const r = mulberry32(hashString(`${seed}|${name}`));
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.chance = (p) => r() < p;
  r.shuffle = (list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return r;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** Value noise in 2D, returning 0 to 1. */
export function makeNoise(seed) {
  const r = mulberry32(hashString(`noise|${seed}`));
  const table = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) table[i] = r();
  const at = (x, y) => table[(Math.imul(x, 1597) + Math.imul(y, 3643) + Math.imul(x ^ y, 911)) & 4095];
  const noise = (x, y = 0) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const u = smooth(x - xi), v = smooth(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  noise.fbm = (x, y, octaves = 3) => {
    let sum = 0, amp = 0.5, total = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise(x, y);
      total += amp;
      amp *= 0.5;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 9.7;
    }
    return sum / total;
  };
  return noise;
}
