// Looks at the real pixels of a piece of art to find what will go wrong when it is made.
import { hex, lum } from './art.ts';
import { ppi } from './blanks.ts';
import { shapeOf } from './garments.ts';
import { sourceOf, type Ctx } from './render.ts';
import type { Design, Layer } from './types.ts';

export interface Report { thin: number; lost: number; dark: number; soft: number; off: number; sleeve: boolean; pocket: boolean; opening: boolean }
/** Finest line each method can hold, in inches. Common shop limits. */
export const FINEST: Partial<Record<Layer['tech'], number>> = { embroidery: 0.05, chenille: 0.25, applique: 0.15, patch: 0.04, puff: 0.06, screen: 0.014, cracked: 0.014, bleach: 0.02, foil: 0.03, dtf: 0.012, rhinestone: 0.12 };
/** Share of the ink that sits in lines thinner than `px` pixels: shrink the shape, grow it back, and see what never returned. */
export function thinShare(a: Uint8Array, w: number, h: number, px: number): number {
  const r = Math.max(1, Math.floor(px / 2)), run = (s: Uint8Array, bw: number, bh: number, dx: number, dy: number, want: 0 | 1) => { const o = new Uint8Array(s.length); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let v: number = want ? 0 : 1; for (let k = -r; k <= r; k++) { const X = x + k * dx, Y = y + k * dy, q = X < 0 || Y < 0 || X >= bw || Y >= bh ? 0 : s[Y * bw + X]; if (q === want) { v = want; break; } } o[y * bw + x] = v; } return o; };
  let s = run(run(a, w, h, 1, 0, 0), w, h, 0, 1, 0); s = run(run(s, w, h, 1, 0, 1), w, h, 0, 1, 1); let ink = 0, gone = 0; for (let i = 0; i < a.length; i++) if (a[i]) { ink++; if (!s[i]) gone++; } return ink ? gone / ink : 0;
}
const seen = new Map<string, Report>(), probe = () => (probeCtx ||= document.createElement('canvas').getContext('2d')!); let probeCtx: CanvasRenderingContext2D | undefined;
export function inspect(l: Layer, d: Design, ctx: Ctx): Report | undefined {
  const src = sourceOf(l, ctx); if (!src) return; const k = ppi(d, l.side), wIn = l.w / k, cloth = l.zone === 'sleeves' ? d.colors.sleeve : d.colors.body;
  const key = JSON.stringify([l.artId, l.text, l.font, l.color, l.arch, l.lockup, l.wear, l.removeBg, l.tech, l.look, l.x | 0, l.y | 0, l.w | 0, l.rot | 0, l.zone, l.side, d.family, cloth, k, src.width]), hit = seen.get(key); if (hit) return hit;
  const fine = FINEST[l.tech] || 0, W = Math.round(Math.max(60, Math.min(760, fine ? (wIn / fine) * 3 : 200))), H = Math.max(4, Math.min(1200, Math.round((W * src.height) / src.width))), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H);
  const p = g.getImageData(0, 0, W, H).data, on = new Uint8Array(W * H), cc = hex(cloth), night = lum(...cc) < 90; let ink = 0, lost = 0, dark = 0, soft = 0;
  for (let i = 0; i < on.length; i++) { const a = p[i * 4 + 3]; if (a > 110) { on[i] = 1; ink++; const r = p[i * 4], q = p[i * 4 + 1], b = p[i * 4 + 2]; if (Math.hypot(r - cc[0], q - cc[1], b - cc[2]) < 48) lost++; if (night && lum(r, q, b) < 70) dark++; } if (a > 30 && a < 225) soft++; }
  // Walk a grid over the art and ask which panel each inked point lands on.
  let off = 0, n = 0, inPocket = 0, sleeve = 0, body = 0, left = 0; const s = shapeOf(d.family, l.side), t = probe(), an = (l.rot * Math.PI) / 180, co = Math.cos(an), si = Math.sin(an), N = 26, M = Math.max(6, Math.round((N * H) / W)), inside = (z: string, x: number, y: number) => s.panels.some((q) => q.zone === z && t.isPointInPath(q.path, x, y));
  if (!(d.photoId && l.side === 'front') && !d.pieces?.length && !l.tag) for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const u = (i + 0.5) / N, v = (j + 0.5) / M; if (!on[Math.floor(v * H) * W + Math.floor(u * W)]) continue; n++; const dx = (u - 0.5) * l.w, dy = ((v - 0.5) * l.w * H) / W, x = l.x + dx * co - dy * si, y = l.y + dx * si + dy * co; const b = inside('body', x, y), a = inside('sleeves', x, y); if (b) body++; if (a && !b) sleeve++; if (x < 500) left++; if (l.zone === 'all' ? !b && !a && !inside('hood', x, y) : !inside(l.zone, x, y)) off++; if (s.pocket && t.isPointInPath(s.pocket, x, y)) inPocket++; }
  const out: Report = { thin: fine ? thinShare(on, W, H, (fine * W) / wIn) : 0, lost: ink ? lost / ink : 0, dark: ink ? dark / ink : 0, soft: ink ? soft / ink : 0, off: n ? off / n : 0, sleeve: l.zone === 'all' && sleeve > n * 0.02 && body > n * 0.02, pocket: inPocket > n * 0.03 && inPocket < n * 0.97, opening: !!s.opens && l.zone !== 'sleeves' && left > n * 0.03 && left < n * 0.97 };
  if (seen.size > 200) seen.clear(); seen.set(key, out); return out;
}
