// Stitching: joins any garment to any other. Each added piece claims part of the garment below it.
// The same claims drive the flat pattern and the on-person photos, so both views agree.
import type { Design, Family, Piece, PieceKind, Side } from './types.ts';

export interface Fit { kind: 'upper' | 'lower' | 'item'; y0: number; ay: number; hy: number; bw: number; hw: number; sw: number; neck: number; arms: boolean; hood: boolean; box: [number, number, number, number] }
export const KINDS: { id: PieceKind; label: string; pos: [number, number, number] | null; angle?: number }[] = [
  { id: 'right', label: 'Right half', pos: [-0.8, 0.8, 0], angle: 0 }, { id: 'left', label: 'Left half', pos: [-0.8, 0.8, 0], angle: 180 },
  { id: 'lower', label: 'Bottom half', pos: [-0.8, 0.9, 0], angle: 90 }, { id: 'upper', label: 'Top half', pos: [-0.8, 0.9, 0], angle: 270 },
  { id: 'diagonal', label: 'Diagonal', pos: [-0.8, 0.8, 0], angle: 35 }, { id: 'center', label: 'Center panel', pos: [0.1, 0.9, 0.42] },
  { id: 'panels', label: 'Alternating panels', pos: [0.15, 0.6, 0.34] }, { id: 'sleeves', label: 'Both sleeves', pos: null }, { id: 'sleeveL', label: 'Left sleeve', pos: null }, { id: 'sleeveR', label: 'Right sleeve', pos: null },
  { id: 'hood', label: 'Hood', pos: null }, { id: 'under', label: 'Layered under', pos: null }];
export const kindOf = (k: PieceKind) => KINDS.find((x) => x.id === k)!;
export const MAX_PIECES = 4;

/** Why this join is not possible for the pair, or null when it is. */
export function joinBlock(kind: PieceKind, base: Fit, add: Fit): string | null {
  if (kind.startsWith('sleeve')) return !base.arms && base.kind !== 'upper' ? 'The main garment has no armholes' : add.arms ? null : 'The added garment has no sleeves';
  if (kind === 'hood') return add.hood ? (base.kind === 'upper' ? null : 'Hoods need a neckline to sew to') : 'The added garment has no hood';
  if (kind === 'under') return base.kind === 'upper' && add.kind === 'upper' ? null : 'Layering works with two tops';
  return null;
}
type Pt = [number, number];
const extent = (f: Fit, a: number) => Math.abs(Math.cos(a)) * f.bw + (Math.abs(Math.sin(a)) * (f.hy - f.y0)) / 2;
const plane = (p: Piece, f: Fit) => { const a = (p.angle * Math.PI) / 180, n: Pt = [Math.cos(a), Math.sin(a)], c: Pt = [500, (f.y0 + f.hy) / 2]; return { n, c, off: p.pos * extent(f, a) }; };
const isPlane = (k: PieceKind) => ['left', 'right', 'lower', 'upper', 'diagonal'].includes(k);
/** A point on the seam and the direction toward the added piece. */
export const seamLine = (p: Piece, f: Fit) => { if (!isPlane(p.kind)) return; const { n, c, off } = plane(p, f); return { x: c[0] + n[0] * off, y: c[1] + n[1] * off, n }; };
export const inPlane = (p: Piece, f: Fit, [x, y]: Pt) => { const { n, c, off } = plane(p, f); return (x - c[0]) * n[0] + (y - c[1]) * n[1] > off; };
/** Which sleeves, as seen in the picture, come from the added piece. */
export function armsOf(p: Piece, f: Fit, side: Side): { L: boolean; R: boolean } {
  const see = (r: boolean) => (side === 'front' ? r : !r); // "Right sleeve" is the right of the picture from the front
  if (p.kind === 'sleeves') return { L: true, R: true };
  if (p.kind === 'sleeveL' || p.kind === 'sleeveR') { const r = see(p.kind === 'sleeveR'); return { L: !r, R: r }; }
  if (isPlane(p.kind)) return { L: inPlane(p, f, [500 - f.sw, f.y0 + 120]), R: inPlane(p, f, [500 + f.sw, f.y0 + 120]) };
  if (p.kind === 'panels') { const r = see(true); return { L: !r, R: r }; }
  return { L: false, R: false };
}
/** From behind, a garment is mirrored, so a right half moves to the left of the picture. */
export const facing = (p: Piece, side: Side): Piece => (side === 'back' ? { ...p, angle: 180 - p.angle } : p);
/** Torso area taken by the piece, as closed polygons in garment space. */
export function regionOf(p: Piece, f: Fit): Pt[][] {
  if (isPlane(p.kind)) { const { n, c, off } = plane(p, f), B = 4000, o: Pt = [c[0] + n[0] * off, c[1] + n[1] * off], t: Pt = [-n[1], n[0]]; return [[[o[0] - t[0] * B, o[1] - t[1] * B], [o[0] + t[0] * B, o[1] + t[1] * B], [o[0] + t[0] * B + n[0] * B, o[1] + t[1] * B + n[1] * B], [o[0] - t[0] * B + n[0] * B, o[1] - t[1] * B + n[1] * B]]]; }
  const top = f.neck - 6, bar = (a: number, b: number): Pt[] => [[a, top], [b, top], [b, 4000], [a, 4000]]; // panels start below the neckline
  if (p.kind === 'center') return [bar(500 - p.pos * f.bw, 500 + p.pos * f.bw)];
  if (p.kind === 'panels') { const w = Math.max(24, p.pos * f.bw), out: Pt[][] = []; for (let x = 500 - w / 2 - Math.ceil(400 / (2 * w)) * 2 * w; x < 900; x += 2 * w) out.push(bar(x, x + w)); return out; }
  return [];
}
export const isOnePiece = (d: Pick<Design, 'pieces'>, base: Fit, fit: (f: Family) => Fit) => !!d.pieces?.some((p) => joinsBelow(p, base, fit(p.family)));
/** A bottom sewn below a top hangs from the seam at its own waist, like a jumpsuit or a dress. */
export const joinsBelow = (p: Piece, base: Fit, add: Fit) => p.kind === 'lower' && base.kind === 'upper' && add.kind === 'lower';
export const seamY = (p: Piece, f: Fit) => { const { c, off } = plane(p, f); return c[1] + off; };

/** Scale and shift that lines the added garment up with the main one: neck to neck, armhole to armhole, chest to chest. */
export function align(p: Piece, b: Fit, a: Fit): [number, number, number, number] {
  if (b.kind === 'upper' && a.kind === 'upper') { const sx = b.bw / a.bw, sy = Math.min(1.3, Math.max(0.75, (b.ay - b.y0) / (a.ay - a.y0))); return [sx, sy, 500 - 500 * sx, b.y0 - a.y0 * sy]; }
  if (joinsBelow(p, b, a)) { const s = (b.hw * 0.98) / a.sw; return [s, s, 500 - 500 * s, seamY(p, b) - a.y0 * s - 4]; }
  const [x0, y0, x1, y1] = b.box, [u0, v0, u1, v1] = a.box; let sx = (x1 - x0) / (u1 - u0), sy = (y1 - y0) / (v1 - v0); const r = sx / sy; if (r > 1.7) sx = sy * 1.7; if (r < 0.59) sy = sx * 1.7;
  return [sx, sy, (x0 + x1) / 2 - ((u0 + u1) / 2) * sx, (y0 + y1) / 2 - ((v0 + v1) / 2) * sy];
}
