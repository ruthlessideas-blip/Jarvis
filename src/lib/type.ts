// Merch lettering: ready-made layouts for a few words, and a worn-in finish. Both become part of the art, so they print as shown.
import type { Layer, Lockup } from './types.ts';

export const LOCKUPS: { id: Lockup; name: string; say: string; sample: (brand: string) => string }[] = [
  { id: 'arch', name: 'Arched', say: 'Line 1 arches over line 2. Line 3 sits small below.', sample: (b) => `${b}\nATHLETICS\nEST. ${new Date().getFullYear()}` },
  { id: 'badge', name: 'Round badge', say: 'Line 1 runs around the top, line 3 around the bottom, line 2 fills the middle.', sample: (b) => `${b}\nNo.1\nWORLDWIDE` },
  { id: 'college', name: 'College', say: 'Line 1 big, line 2 between two bars.', sample: (b) => `${b}\nPHYS. ED. DEPT.` },
  { id: 'stack', name: 'Block stack', say: 'Every line stretches to the same width.', sample: (b) => `${b}\nWORLD TOUR\n${new Date().getFullYear()}` },
  { id: 'bar', name: 'Cut-out bar', say: 'Line 1 is cut out of a solid bar, line 2 sits under it.', sample: (b) => `${b}\nSUPPLY CO.` },
  { id: 'swoosh', name: 'Ballpark tail', say: 'Line 1 tilts up over a tail with line 2 cut out of it.', sample: (b) => `${b}\nBASEBALL CLUB` },
];
const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

export function lockup(l: Layer): HTMLCanvasElement {
  const S = 1500, c = cv(S, S), g = c.getContext('2d', { willReadFrequently: true })!, face = `"${l.font || 'Archivo'}", Arial, sans-serif`, ink = l.color || '#fff', [a = '', b = '', d = ''] = (l.text || ' ').split('\n').map((x) => x.trim());
  g.fillStyle = g.strokeStyle = ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const set = (z: number) => { g.font = `800 ${z}px ${face}`; }, box = (s: string) => { const m = g.measureText(s || ' '); return { w: Math.max(1, m.width), up: m.actualBoundingBoxAscent || 1, down: m.actualBoundingBoxDescent || 0 }; };
  /** Draws a line exactly `w` wide with its top at y, no taller than `max`, and says where it ended. */
  const wide = (s: string, w: number, y: number, max = 900) => { if (!s) return y; set(200); let m = box(s), z = (200 * w) / m.w; if ((m.up * z) / 200 > max) z = (200 * max) / m.up; set(z); m = box(s); g.fillText(s, S / 2, y + m.up); return y + m.up + m.down; };
  const around = (s: string, r: number, z: number, top: boolean, span: number) => { if (!s) return; set(z); let w = [...s].reduce((t, ch) => t + g.measureText(ch).width + z * 0.07, 0); if (w > r * span) { z *= (r * span) / w; set(z); w = r * span; } let t = -w / r / 2; for (const ch of s) { const k = g.measureText(ch).width + z * 0.07, m = t + k / r / 2; g.save(); g.translate(S / 2, S / 2); g.rotate(top ? m : -m); g.fillText(ch, 0, top ? -r + z * 0.36 : r + z * 0.36); g.restore(); t += k / r; } };
  const out = (f: () => void) => { g.save(); g.globalCompositeOperation = 'destination-out'; f(); g.restore(); };
  if (l.lockup === 'arch') {
    const arc = 1150, z0 = 200; set(z0); let z = Math.min(300, (z0 * 1180) / box(a).w); set(z); const total = [...a].reduce((t, ch) => t + g.measureText(ch).width, 0); let t = -total / arc / 2;
    for (const ch of a) { const w = g.measureText(ch).width, m = t + w / arc / 2; g.save(); g.translate(S / 2, 330 + arc); g.rotate(m); g.fillText(ch, 0, -arc); g.restore(); t += w / arc; } let y = wide(b, 900, 410 + z * 0.12, 260); if (d) wide(d, 420, y + 60, 90);
  } else if (l.lockup === 'badge') {
    g.lineWidth = 26; for (const [r, w] of [[690, 30], [430, 12]]) { g.lineWidth = w; g.beginPath(); g.arc(S / 2, S / 2, r, 0, 7); g.stroke(); } around(a, 560, 170, true, 2.7); around(d, 560, 130, false, 1.9);
    for (const k of [-1, 1]) { g.beginPath(); g.arc(S / 2 + k * 560, S / 2 + 60, 22, 0, 7); g.fill(); } if (b) { set(200); let m = box(b), z = Math.min((200 * 680) / m.w, (200 * 420) / m.up); set(z); m = box(b); g.fillText(b, S / 2, S / 2 + (m.up - m.down) / 2); }
  } else if (l.lockup === 'college') {
    let y = wide(a, 1360, 200, 420) + 60; const h = 110; if (b) { set(h); const w = Math.min(980, box(b).w), z = (h * w) / box(b).w; set(z); const m = box(b); g.fillText(b, S / 2, y + m.up); const side = (1360 - w) / 2 - 50; if (side > 30) for (const x of [70, S - 70 - side]) { g.fillRect(x, y + m.up * 0.18, side, m.up * 0.2); g.fillRect(x, y + m.up * 0.62, side, m.up * 0.2); } y += m.up + 50; } if (d) wide(d, 700, y, 260);
  } else if (l.lockup === 'bar') {
    set(200); const m0 = box(a), z = Math.min((200 * 1240) / m0.w, 460), pad = 60; set(z); const m = box(a), w = m.w + pad * 2, h = m.up + m.down + pad * 1.7; g.fillRect((S - w) / 2, 300, w, h); out(() => g.fillText(a, S / 2, 300 + pad * 0.85 + m.up)); if (b) wide(b, w, 300 + h + 44, 230);
  } else if (l.lockup === 'swoosh') {
    g.translate(S / 2, S / 2); g.rotate(-0.14); g.translate(-S / 2, -S / 2); const y = wide(a, 1240, 420, 420) + 40; g.beginPath(); g.moveTo(1370, y - 10); g.quadraticCurveTo(700, y + 20, 170, y + 80); g.quadraticCurveTo(140, y + 150, 260, y + 170); g.quadraticCurveTo(820, y + 130, 1370, y - 10); g.fill();
    if (b) out(() => { set(74); const m = box(b), w = Math.min(560, m.w); set((74 * w) / m.w); g.save(); g.translate(560, y + 112); g.rotate(-0.07); g.fillText(b, 0, 0); g.restore(); });
  } else { let y = 60; const ls = [a, b, d].filter(Boolean); for (const s of ls) y = wide(s, 1360, y, 1300 / ls.length - 40) + 36; }
  return c;
}

let grain: Float32Array | undefined; const G = 512;
/** Seamless cloud and speck noise, made once. */
function grainMap() {
  if (grain) return grain; const o = new Float32Array(G * G), rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  for (const [cells, amp, seed] of [[10, 0.18, 1], [28, 0.26, 2], [70, 0.32, 3], [170, 0.34, 4]] as const) { const v = Float32Array.from({ length: cells * cells }, (_, i) => rnd(i + seed * 7919)); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const u = (x * cells) / G, w = (y * cells) / G, i = Math.floor(u), j = Math.floor(w), s = u - i, t = w - j, a = s * s * (3 - 2 * s), b = t * t * (3 - 2 * t), q = (p: number, r: number) => v[(r % cells) * cells + (p % cells)]; o[y * G + x] += amp * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b); } }
  const s = [...o].sort((p, q) => p - q); const rank = (v: number) => { let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < v) lo = m + 1; else hi = m; } return lo / s.length; }; return (grain = o.map(rank));
}
/** Share of ink worn away at a setting of 0 to 100. */
export const wornAt = (wear: number) => (Math.min(100, Math.max(0, wear)) / 100) * 0.55;
export function wearOff(src: HTMLCanvasElement, wear: number): HTMLCanvasElement {
  const m = grainMap(), cut = wornAt(wear), t = cv(G, G), tg = t.getContext('2d')!, im = tg.createImageData(G, G); for (let i = 0; i < m.length; i++) im.data[i * 4 + 3] = 255 * Math.min(1, Math.max(0, (cut - m[i]) / 0.035 + 0.5)); tg.putImageData(im, 0, 0);
  const c = cv(src.width, src.height), g = c.getContext('2d', { willReadFrequently: true })!, z = Math.max(src.width, src.height) / 1.3; g.drawImage(src, 0, 0); g.globalCompositeOperation = 'destination-out'; g.imageSmoothingQuality = 'high'; for (let y = 0; y < src.height; y += z) for (let x = 0; x < src.width; x += z) g.drawImage(t, x, y, z + 1, z + 1); return c;
}
