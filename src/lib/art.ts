// Turns any picture into something a garment can actually wear.
// "Look" redraws the picture; "technique" rebuilds it as thread, ink, yarn, foil or an inset panel.
// Output is two images: color, and a surface map (R = height, 128 is flush; G = shine; B = how far it soaks into cloth).
import type { Look, Tech } from './types.ts';

export type RGB = [number, number, number];
export const hex = (h: string): RGB => { const n = parseInt(h.replace('#', '').slice(0, 6).padEnd(6, '0'), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const toHex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(xi, yi) * (1 - a) + hash(xi + 1, yi) * a) * (1 - b) + (hash(xi, yi + 1) * (1 - a) + hash(xi + 1, yi + 1) * a) * b;
}

export function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  let a = src, b = new Float32Array(src.length);
  r = Math.max(1, Math.round(r));
  const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      let s = 0; const o = y * w;
      for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    const c = new Float32Array(src.length);
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += b[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) { c[y * w + x] = s / n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
    }
    a = c;
  }
  return a;
}

/** Reduces a picture to its main colors (k-means), which is how ink, thread and yarn are bought. */
export function palette(d: Uint8ClampedArray, k: number): RGB[] {
  const pts: RGB[] = [], step = Math.max(1, Math.floor(d.length / 4 / 3500)) * 4;
  for (let i = 0; i < d.length; i += step) if (d[i + 3] > 140) pts.push([d[i], d[i + 1], d[i + 2]]);
  if (!pts.length) return [[0, 0, 0]];
  const cs: RGB[] = [pts[0]];
  const dist = (p: RGB, c: RGB) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
  while (cs.length < k) {
    let best = pts[0], bd = -1;
    for (const p of pts) { let m = Infinity; for (const c of cs) m = Math.min(m, dist(p, c)); if (m > bd) { bd = m; best = p; } }
    if (bd < 500) break;
    cs.push(best);
  }
  for (let it = 0; it < 7; it++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const p of pts) { let bi = 0, bd = Infinity; cs.forEach((c, i) => { const q = dist(p, c); if (q < bd) { bd = q; bi = i; } }); const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    sum.forEach((s, i) => { if (s[3]) cs[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  return cs;
}

/** Clears a flat background by flooding in from the edges. */
export function dropBackground(img: ImageData, tol = 46): ImageData {
  const { width: w, height: h, data: d } = img;
  if ([0, w - 1, (h - 1) * w, h * w - 1].filter((i) => d[i * 4 + 3] < 40).length >= 2) return img;
  const c = [0, 1, 2].map((k) => [0, w - 1, (h - 1) * w, h * w - 1].map((i) => d[i * 4 + k]).sort((a, b) => a - b)).map((v) => (v[1] + v[2]) / 2);
  const seen = new Uint8Array(w * h), stack: number[] = [];
  const push = (i: number) => { if (seen[i]) return; const o = i * 4; if (Math.hypot(d[o] - c[0], d[o + 1] - c[1], d[o + 2] - c[2]) < tol) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) { const i = stack.pop()!, x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w); }
  const m = new Float32Array(w * h); for (let i = 0; i < m.length; i++) m[i] = seen[i] ? 0 : 1;
  const s = blur(m, w, h, 1);
  for (let i = 0; i < m.length; i++) d[i * 4 + 3] = Math.min(d[i * 4 + 3], 255 * smooth(0.35, 0.75, s[i]));
  return img;
}

export function applyLook(img: ImageData, look: Look, ink: string, ink2: string) {
  if (look === 'original') return;
  const { width: w, height: h, data: d } = img, A = hex(ink), B = hex(ink2), n = w * h;
  const L = new Float32Array(n); let lo = 255, hi = 0;
  for (let i = 0; i < n; i++) { const o = i * 4; L[i] = lum(d[o], d[o + 1], d[o + 2]); if (d[o + 3] > 128) { lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]); } }
  const range = Math.max(30, hi - lo);
  for (let i = 0; i < n; i++) L[i] = clamp((L[i] - lo) / range);
  const flat = hi - lo < 30, soft = blur(L, w, h, Math.max(1, w / 260)), wide = blur(L, w, h, w / 14);
  const src = look === 'pixel' ? d.slice() : d;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = i * 4;
    let c: RGB, a = 1;
    if (look === 'stencil') { c = A; if (!flat) a = smooth(0.03, -0.02, soft[i] - (0.5 * wide[i] + 0.24)); }
    else if (look === 'duotone') { const t = smooth(0.08, 0.92, soft[i]); c = [0, 1, 2].map((k) => A[k] + (B[k] - A[k]) * t) as RGB; }
    else if (look === 'mono') { const v = 255 * smooth(0.15, 0.85, L[i]); c = [v, v, v]; }
    else if (look === 'poster') { const q = (v: number) => clamp((v - 128) * 1.45 + 128, 0, 255); c = [q(d[o]), q(d[o + 1]), q(d[o + 2])]; const t = Math.round(L[i] * 4) / 4 - L[i]; c = c.map((v) => clamp(v + t * 150, 0, 255)) as RGB; }
    else if (look === 'lineart') {
      const X = Math.min(w - 1, x + 1), Y = Math.min(h - 1, y + 1), xx = Math.max(0, x - 1), yy = Math.max(0, y - 1);
      const ea = Math.abs(d[(y * w + X) * 4 + 3] - d[(y * w + xx) * 4 + 3]) / 255;
      c = A; a = smooth(0.05, 0.17, Math.hypot(soft[y * w + X] - soft[y * w + xx], soft[Y * w + x] - soft[yy * w + x]) + ea * 0.2);
    } else { const z = Math.max(5, Math.round(w / 44)), p = (Math.min(h - 1, Math.floor(y / z) * z + (z >> 1)) * w + Math.min(w - 1, Math.floor(x / z) * z + (z >> 1))) * 4; c = [src[p], src[p + 1], src[p + 2]]; d[o + 3] = src[p + 3] > 110 ? 255 : 0; }
    d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] *= a;
  }
}

export interface TechInfo { id: Tech; label: string; group: string; note: string; raised: boolean; flat: boolean }
export const TECHS: TechInfo[] = [
  { id: 'print', label: 'DTG print', group: 'Most used', note: 'Ink sprayed into the cloth. Soft and matte, holds photos, no minimum. Needs mostly cotton.', raised: false, flat: false },
  { id: 'dtf', label: 'DTF transfer', group: 'Most used', note: 'A thin printed film pressed on. Sharp and bright on any fabric or color, but you can feel it.', raised: false, flat: false },
  { id: 'screen', label: 'Screen print', group: 'Most used', note: 'Solid spot colors. Cheapest per piece at volume.', raised: false, flat: true },
  { id: 'embroidery', label: 'Embroidery', group: 'Most used', note: 'Thread fill. No gradients, and small text closes up.', raised: true, flat: true },
  { id: 'inlay', label: 'Inlaid panel', group: 'Built into the cloth', note: 'Art is cut and sewn into the garment, flush, with a topstitched seam. Factory work.', raised: false, flat: true },
  { id: 'jacquard', label: 'Jacquard knit', group: 'Built into the cloth', note: 'Art is knitted into the fabric itself, stitch by stitch. Factory work.', raised: false, flat: true },
  { id: 'bleach', label: 'Discharge', group: 'Built into the cloth', note: 'Removes the dye, so there is nothing to feel. Best on dark cotton.', raised: false, flat: true },
  { id: 'deboss', label: 'Deboss', group: 'Built into the cloth', note: 'Heat pressed down into heavy fabric. Tonal.', raised: false, flat: true },
  { id: 'emboss', label: 'Emboss', group: 'Built into the cloth', note: 'Pressed up out of heavy fleece. Tonal.', raised: true, flat: true },
  { id: 'halftone', label: 'Halftone', group: 'Ink', note: 'Photos rebuilt as dots in one ink. Classic band tee look.', raised: false, flat: false },
  { id: 'cracked', label: 'Vintage crack', group: 'Ink', note: 'Broken, washed-out ink.', raised: false, flat: true },
  { id: 'puff', label: 'Puff print', group: 'Ink', note: 'Ink that rises when cured. Keep shapes bold.', raised: true, flat: true },
  { id: 'foil', label: 'Metallic foil', group: 'Ink', note: 'Mirror finish. Wash inside out.', raised: false, flat: false },
  { id: 'chenille', label: 'Chenille', group: 'Thread and trim', note: 'Varsity letter pile on a felt backing.', raised: true, flat: true },
  { id: 'applique', label: 'Appliqué', group: 'Thread and trim', note: 'Cut fabric sewn on with a satin edge.', raised: true, flat: true },
  { id: 'patch', label: 'Embroidered patch', group: 'Thread and trim', note: 'Badge with a thick stitched border, sewn or heat-pressed on.', raised: true, flat: true },
  { id: 'woven', label: 'Woven label', group: 'Thread and trim', note: 'Fine satin thread, for name tags and labels. Usually ordered from 100.', raised: true, flat: false },
  { id: 'rhinestone', label: 'Rhinestone', group: 'Thread and trim', note: 'Heat-set stones on a grid.', raised: true, flat: true },
];

export interface StyleOpts { tech: Tech; inks: number; border: string; cloth: string }

export const PAD = 26;
/** `img` must already carry a transparent margin of PAD pixels so borders and stitching have room. */
export function stylize(img: ImageData, o: StyleOpts): { color: ImageData; surface: ImageData } {
  const { width: w, height: h, data: s } = img, n = w * h;
  const color = new ImageData(w, h), surface = new ImageData(w, h), c = color.data, f = surface.data;
  const info = TECHS.find((t) => t.id === o.tech)!;
  const alpha = new Float32Array(n); for (let i = 0; i < n; i++) alpha[i] = s[i * 4 + 3] / 255;
  const cloth = hex(o.cloth), border = hex(o.border), T = o.tech, night = clamp((110 - lum(...cloth)) / 70);

  // Spot colors, with speckle removed so every area is printable or stitchable.
  let idx: Uint8Array | null = null, cols: RGB[] = [];
  if (info.flat && T !== 'emboss' && T !== 'deboss') {
    cols = palette(s, o.inks); idx = new Uint8Array(n);
    const score = cols.map((p) => { const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = -((s[i * 4] - p[0]) ** 2 + (s[i * 4 + 1] - p[1]) ** 2 + (s[i * 4 + 2] - p[2]) ** 2) * (alpha[i] > 0.3 ? 1 : 0.02); return blur(m, w, h, T === 'screen' || T === 'cracked' ? 1 : 2); });
    for (let i = 0; i < n; i++) { let b = 0; for (let k = 1; k < cols.length; k++) if (score[k][i] > score[b][i]) b = k; idx[i] = b; }
  }
  let tone: Float32Array | null = null;
  if (T === 'emboss' || T === 'deboss') {
    const L = new Float32Array(n); let lo = 1, hi = 0;
    for (let i = 0; i < n; i++) { L[i] = lum(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]) / 255; if (alpha[i] > 0.5) { lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]); } }
    for (let i = 0; i < n; i++) L[i] = hi - lo < 0.08 ? 1 : 0.25 + 0.75 * clamp((L[i] - lo) / (hi - lo));
    tone = blur(L, w, h, 2);
  }
  const at = (x: number, y: number) => clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1);
  const e2 = blur(alpha, w, h, 2), e5 = blur(alpha, w, h, 5), e9 = blur(alpha, w, h, 9);
  const put = (i: number, r: number, g: number, b: number, a: number, height: number, shine: number, soak: number) => {
    const p = i * 4; c[p] = r; c[p + 1] = g; c[p + 2] = b; c[p + 3] = a * 255;
    f[p] = 128 + height * 127; f[p + 1] = shine * 255; f[p + 2] = soak * 255; f[p + 3] = a > 0.01 ? 255 * Math.min(1, a * 1.6) : 0;
  };
  /** Satin or merrow thread that runs across the edge of a shape. */
  const satin = (x: number, y: number, field: Float32Array, col: RGB, pitch: number) => {
    const gx = field[at(x + 2, y)] - field[at(x - 2, y)], gy = field[at(x, y + 2)] - field[at(x, y - 2)], l = Math.hypot(gx, gy) || 1;
    const t = Math.abs(gx) > Math.abs(gy) ? y + (x * gy * 0.35) / l : x + (y * gx * 0.35) / l;
    const v = 0.72 + 0.4 * Math.abs(Math.sin((t * Math.PI) / pitch));
    return [col[0] * v, col[1] * v, col[2] * v, v] as const;
  };

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = i * 4, a = alpha[i];
    if (a < 0.004 && e9[i] < 0.004) continue;
    const q = idx ? cols[idx[i]] : ([s[p], s[p + 1], s[p + 2]] as RGB);
    if (T === 'print') { // Ink sinks in and dries matte. On dark cloth a white base goes down first, so soft edges turn milky and brights lose a little.
      const v = 0.965 + 0.07 * noise(x / 1.6, y / 1.6), k = night * 0.09, m = night * (1 - a) * 0.4 * 235; put(i, (q[0] * (1 - k) + cloth[0] * k) * v * (1 - night * (1 - a) * 0.4) + m, (q[1] * (1 - k) + cloth[1] * k) * v * (1 - night * (1 - a) * 0.4) + m, (q[2] * (1 - k) + cloth[2] * k) * v * (1 - night * (1 - a) * 0.4) + m, a, 0.01, 0.03, 0.9); }
    else if (T === 'dtf') { // Film cannot fade out, so see-through areas become a fine dot pattern.
      const z = 4, u = x / z, w2 = y / z, dd = Math.hypot(u - Math.floor(u) - 0.5, w2 - Math.floor(w2) - 0.5), soft = a > 0.08 && a < 0.92 && e2[i] < 0.93 && Math.abs(e5[i] - a) < 0.14 ? smooth(Math.sqrt(a) * 0.74 + 0.08, Math.sqrt(a) * 0.74 - 0.08, dd) : smooth(0.35, 0.6, a); put(i, q[0], q[1], q[2], soft, 0.07 * smooth(0.3, 0.9, e2[i]), 0.34, 0.06); }
    else if (T === 'woven') { const t = 0.86 + 0.14 * Math.sin(y * 2.1) * (0.6 + 0.4 * Math.sin(x * 0.9 + (y >> 1))); put(i, q[0] * t, q[1] * t, q[2] * t, smooth(0.35, 0.65, a), 0.24 * smooth(0.2, 0.75, e5[i]), 0.3, 0.02); }
    else if (T === 'screen') { const v = 0.98 + 0.04 * noise(x / 2.2, y / 2.2); put(i, q[0] * v, q[1] * v, q[2] * v, smooth(0.3, 0.62, a), 0.05 * smooth(0.3, 0.8, e2[i]), 0.2, 0.5); }
    else if (T === 'cracked') {
      const big = noise(x / 46 + 9, y / 46), r1 = Math.abs(noise(x / 9, y / 13) - 0.5), r2 = Math.abs(noise(x / 17 + 40, y / 11 + 7) - 0.5), grain = noise(x / 2, y / 2);
      const wear = smooth(0.012, 0.055 * (0.4 + big), Math.min(r1, r2 * 1.2)) * smooth(0.1, 0.34, grain * 0.55 + 0.5 - big * 0.32);
      put(i, q[0] * 0.94 + 10, q[1] * 0.94 + 9, q[2] * 0.94 + 7, smooth(0.3, 0.62, a) * wear * 0.95, 0.05 * wear, 0.06, 0.8);
    } else if (T === 'puff') {
      const k = smooth(0.42, 0.6, e2[i]), dome = Math.sqrt(smooth(0.35, 1, e5[i])), v = 0.97 + 0.05 * noise(x / 1.7, y / 1.7);
      put(i, q[0] * v, q[1] * v, q[2] * v, k, 0.85 * dome, 0.12, 0);
    } else if (T === 'halftone') {
      const z = 6.2, r = 0.7071, u = (x * r + y * r) / z, v = (y * r - x * r) / z, cu = Math.floor(u) + 0.5, cv = Math.floor(v) + 0.5;
      const j = at((cu - cv) * r * z, (cu + cv) * r * z), jp = j * 4, light = lum(...border) > 128;
      const L = lum(s[jp], s[jp + 1], s[jp + 2]) / 255, cover = (light ? L : 1 - L) * alpha[j];
      const rad = Math.sqrt(clamp(cover * 1.06 - 0.03)) * 0.76, dd = Math.hypot(u - cu, v - cv);
      put(i, ...border, smooth(rad + 0.09, rad - 0.09, dd) * (cover > 0.04 ? 1 : 0), 0.03, 0.15, 0.55);
    } else if (T === 'foil') {
      const L = lum(...q) / 255, k = 0.3 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(L * 4 + x / 70 + y / 38 + noise(x / 30, y / 30) * 4), 1.6);
      put(i, clamp(border[0] * k * 1.15 + 20 * k, 0, 255), clamp(border[1] * k * 1.15 + 20 * k, 0, 255), clamp(border[2] * k * 1.15 + 20 * k, 0, 255), smooth(0.35, 0.6, a), 0.05, 1, 0.12);
    } else if (T === 'embroidery') {
      const g = (idx![i] * 1.13 + 0.35) % 3.14, cs = Math.cos(g), sn = Math.sin(g), u = x * cs + y * sn, v = y * cs - x * sn, pitch = 3.1;
      const row = Math.floor(v / pitch), fr = v / pitch - row, st = u / 23 + row * 0.382, stF = st - Math.floor(st);
      const wob = (hash(row, 7) - 0.5) * 2.6, j = at(x + cs * wob, y + sn * wob), k = smooth(0.4, 0.58, e2[j]);
      const qq = cols[idx![j]], prof = Math.sin(Math.PI * fr), v2 = 0.66 + 0.4 * prof - (stF < 0.07 ? 0.13 : 0) + (hash(row, Math.floor(st)) - 0.5) * 0.09;
      const outline = smooth(0.0, 0.5, e5[i] - 0.5);
      put(i, qq[0] * v2, qq[1] * v2, qq[2] * v2, k, (0.3 + 0.24 * prof) * (0.45 + 0.55 * outline), 0.55, 0);
    } else if (T === 'chenille') {
      const k = smooth(0.5, 0.64, e2[i]), felt = smooth(0.05, 0.1, e9[i]);
      if (k > 0.5) {
        const z = 7.5, gy = Math.floor(y / z), gx = Math.floor(x / z + (gy % 2) * 0.5), dx = x / z + (gy % 2) * 0.5 - gx - 0.5 + (hash(gx, gy) - 0.5) * 0.35, dy = y / z - gy - 0.5 + (hash(gy, gx) - 0.5) * 0.35;
        const loop = 1 - clamp(Math.hypot(dx, dy) * 1.55), v = 0.6 + 0.5 * loop + 0.1 * (hash(x, y) - 0.5);
        put(i, q[0] * v, q[1] * v, q[2] * v, 1, 0.62 + 0.34 * loop, 0.03, 0);
      } else { const v = 0.92 + 0.13 * noise(x / 1.4, y / 1.4); put(i, border[0] * v, border[1] * v, border[2] * v, felt, 0.32, 0.02, 0); }
    } else if (T === 'applique') {
      const inside = e5[i], edge = smooth(0.06, 0.14, e5[i]);
      if (inside > 0.8) { const v = 0.9 + 0.1 * (((x >> 1) + (y >> 1)) % 2) + 0.05 * noise(x / 1.5, y / 1.5); put(i, q[0] * v, q[1] * v, q[2] * v, 1, 0.3, 0.12, 0); }
      else { const t = satin(x, y, e5, border, 2.6); put(i, t[0], t[1], t[2], edge, 0.3 + 0.36 * Math.sin(Math.PI * clamp((inside - 0.06) / 0.76)), 0.5, 0); }
    } else if (T === 'patch') {
      const edge = smooth(0.03, 0.09, e9[i]);
      if (e9[i] > 0.62) { const v = 0.86 + 0.16 * ((x + (y % 2)) % 2) + 0.06 * Math.sin(y * 1.9); put(i, q[0] * v, q[1] * v, q[2] * v, 1, 0.36, 0.16, 0); }
      else { const t = satin(x, y, e9, border, 3.4); put(i, t[0], t[1], t[2], edge, 0.34 + 0.42 * Math.sin(Math.PI * clamp((e9[i] - 0.03) / 0.6)), 0.4, 0); }
    } else if (T === 'emboss' || T === 'deboss') {
      const k = smooth(0.4, 0.62, e2[i]), up = T === 'emboss' ? 1 : -1, m = up > 0 ? 1.04 : 0.86;
      put(i, cloth[0] * m, cloth[1] * m, cloth[2] * m, k * 0.9, up * 0.75 * smooth(0.35, 0.95, e5[i]) * tone![i], 0.05, 1);
    } else if (T === 'bleach') {
      const spread = smooth(0.32, 0.72, e2[i] + (noise(x / 5, y / 5) - 0.5) * 0.24), L = lum(...q) / 255, t = 0.5 + 0.42 * L, u = noise(x / 22, y / 22) * 0.18;
      put(i, cloth[0] + (238 - cloth[0]) * (t - u * 0.5), cloth[1] + (214 - cloth[1]) * (t - u), cloth[2] + (178 - cloth[2]) * (t - u * 1.3), spread * 0.96, 0, 0, 1);
    } else if (T === 'rhinestone') {
      const z = 9.5, gy = Math.floor(y / (z * 0.87)), ox = (gy % 2) * 0.5, gx = Math.floor(x / z + ox), cx = (gx + 0.5 - ox) * z, cy = (gy + 0.5) * z * 0.87, j = at(cx, cy);
      if (e2[j] < 0.55) continue;
      const dx = (x - cx) / z, dy = (y - cy) / z, r = Math.hypot(dx, dy) * 2.25; if (r > 1.05) continue;
      const qq = cols[idx![j]], facet = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 8), spark = hash(gx * 9 + facet, gy), tb = r < 0.5 ? 1.12 : 0.62 + spark * 0.8, glint = r < 0.5 && hash(gx, gy * 3) > 0.62 ? 90 : 0;
      put(i, qq[0] * tb + glint + 18, qq[1] * tb + glint + 18, qq[2] * tb + glint + 22, smooth(1.05, 0.88, r), 0.5 * Math.sqrt(1 - Math.min(1, r * r)) + 0.12, 1, 0);
    } else if (T === 'jacquard') {
      const z = 7, gx = Math.floor(x / z), gy = Math.floor((y + Math.abs(((x / z) % 1) - 0.5) * -z * 1.1) / (z * 0.8)), j = at((gx + 0.5) * z, (gy + 0.9) * z * 0.8);
      if (alpha[j] < 0.5) continue;
      const qq = cols[idx![j]], fx = (x / z) % 1, leg = 1 - Math.abs(Math.abs(fx - 0.5) - 0.25) * 3.4, fy = ((y + Math.abs(fx - 0.5) * -z * 1.1) / (z * 0.8)) % 1, v = 0.62 + 0.42 * clamp(leg) * (0.6 + 0.4 * Math.sin(Math.PI * Math.abs(fy)));
      put(i, qq[0] * v, qq[1] * v, qq[2] * v, 1, 0.02 + 0.07 * leg, 0.03, 0.25);
    } else {
      // Inlay: the art replaces the cloth. Cloth texture carries straight through, and the join is a sunk seam with topstitch each side.
      const k = smooth(0.42, 0.58, e2[i]), same = Math.min(idx![at(x + 3, y)], idx![at(x, y + 3)]) === idx![i] && Math.max(idx![at(x + 3, y)], idx![at(x, y + 3)]) === idx![i];
      const joint = Math.exp(-(((e2[i] - 0.5) / 0.24) ** 2)), inner = !same && e5[i] > 0.85 ? 0.75 : 0, groove = Math.max(joint, inner);
      const line = Math.exp(-(((e9[i] - 0.83) / 0.05) ** 2)) + Math.exp(-(((e9[i] - 0.17) / 0.05) ** 2)), dash = (Math.abs(e9[at(x + 2, y)] - e9[at(x - 2, y)]) > Math.abs(e9[at(x, y + 2)] - e9[at(x, y - 2)]) ? y : x) % 11 < 7 ? 1 : 0, st = clamp(line * dash);
      const base = k > 0.5 ? q : cloth, d = 1 - 0.5 * groove, B = lum(...base) > 120 ? 0.68 : 1.0, lift = lum(...base) > 120 ? 0 : 70;
      put(i, base[0] * d * (1 - st + st * B) + lift * st, base[1] * d * (1 - st + st * B) + lift * st, base[2] * d * (1 - st + st * B) + lift * st, Math.max(k, joint * 0.9, k < 0.5 ? st * 0.95 : 0), -0.5 * groove + 0.1 * st, 0.03, 1);
    }
  }
  return { color, surface };
}
