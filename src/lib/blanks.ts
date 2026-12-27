// What the catalog says about each stock garment: fabric weight, fit, wash, real measurements and where it can be printed.
import sizes from '../data/sizes.json';
import { shapeOf } from './garments.ts';
import { hex } from './art.ts';
import type { Blank, Design, Family, Layer, Side, View } from './types.ts';

/** Size, body length, flat chest width and sleeve in inches, from Printful's public size guides. */
export type Row = [size: string, length: number, width: number, sleeve?: number];
export const SIZES = sizes as unknown as Record<string, Row[]>;
export const sizesFor = (id?: number): Row[] => (id ? SIZES[id] || [] : []);
export const gsmOf = (b: Blank) => { const oz = parseFloat(b.weight || ''); return oz ? Math.round(oz * 33.906) : 0; };
export type FitName = 'Oversized' | 'Boxy' | 'Relaxed' | 'Slim' | 'Cropped' | 'Regular';
export const FITS: FitName[] = ['Oversized', 'Boxy', 'Relaxed', 'Regular', 'Slim', 'Cropped'];
export function fitName(b: Blank): FitName { const t = b.title; return /oversized|drop.?shoulder/i.test(t) ? 'Oversized' : /\bbox(y)?\b/i.test(t) ? 'Boxy' : /crop/i.test(t) ? 'Cropped' : /relaxed|loose|wide|baggy/i.test(t) ? 'Relaxed' : /slim|fitted|muscle|baby tee/i.test(t) ? 'Slim' : 'Regular'; }
export type WashName = 'Garment-dyed' | 'Washed or faded' | 'Tie-dye' | 'Plain';
export const WASHED: WashName[] = ['Garment-dyed', 'Washed or faded', 'Tie-dye', 'Plain'];
export function washName(b: Blank): WashName { const t = b.title; return /tie.?dye/i.test(t) ? 'Tie-dye' : /garment.?dye|pigment/i.test(t) ? 'Garment-dyed' : /wash|faded|vintage|mineral|acid/i.test(t) || b.colors.length > 2 && b.colors.filter(([n]) => /washed|faded/i.test(n)).length > b.colors.length / 2 ? 'Washed or faded' : 'Plain'; }
export const HUES = ['Black', 'White', 'Grey', 'Brown and tan', 'Red', 'Pink', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple'] as const;
export function hueOf(c: string): (typeof HUES)[number] {
  const [r, g, b] = hex(c), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 510, s = hi === lo ? 0 : (hi - lo) / (255 - Math.abs(hi + lo - 255)); if (l < 0.13 || (l < 0.19 && s < 0.2)) return 'Black'; if (l > 0.9) return 'White'; if (s < 0.12) return 'Grey';
  const h = (hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4) * 60;
  if (h < 14 || h >= 338) return l > 0.68 ? 'Pink' : 'Red'; if (h < 48 && (l < 0.4 || s < 0.45)) return 'Brown and tan'; if (h < 40) return 'Orange'; if (h < 68) return s < 0.35 ? 'Brown and tan' : 'Yellow'; if (h < 165) return 'Green'; if (h < 255) return 'Blue'; return h < 300 ? 'Purple' : 'Pink';
}

/** A short list to start from. Everything said here comes from the catalog entry or its size guide. */
export const STARTERS: { id: number; name: string; feel: string }[] = [
  { id: 917, name: 'Boxy heavyweight tee', feel: 'Thick cotton, dropped shoulder, wide and square.' },
  { id: 1626, name: 'Oversized tee', feel: 'The heaviest tee here. Garment-dyed with a drop shoulder.' },
  { id: 1771, name: 'Washed tee', feel: 'Already faded, so it looks like a mineral wash. DTF print only.' },
  { id: 586, name: 'Garment-dyed tee', feel: 'Soft and lived-in, with the widest color range.' },
  { id: 748, name: 'Heavy long sleeve', feel: 'Dense cotton that holds its shape.' },
  { id: 1658, name: '500 gsm hoodie', feel: 'Boxy, stiff and heavy. Black or stone.' },
  { id: 1540, name: 'Super heavy hoodie', feel: 'The heaviest hoodie in the catalog.' },
  { id: 897, name: 'Oversized crewneck', feel: 'Roomy heavyweight fleece.' },
  { id: 1629, name: 'Heavyweight zip hoodie', feel: 'Relaxed fit with a silver metal zip.' },
  { id: 895, name: 'Heavyweight sweatpants', feel: 'Matches the heavyweight fleece tops.' },
  { id: 206, name: 'Dad cap', feel: 'Soft, low crown. Best with embroidery.' },
  { id: 641, name: 'Canvas tote', feel: 'Heavy cotton with room for a big print.' },
];

type Measured = Pick<Design, 'family'> & Partial<Pick<Design, 'blankId' | 'size' | 'photoId'>>;
export const rowOf = (d: Measured): Row | undefined => (d.size && !d.photoId ? sizesFor(d.blankId).find((r) => r[0] === d.size) : undefined);
/** Pattern units per inch. With a stock garment and a size picked, the pattern is measured to that garment's real chest width. */
export function ppi(d: Measured, side: Side): number { const s = shapeOf(d.family, side), r = rowOf(d); return r && s.fit.kind === 'upper' ? (2 * s.fit.bw) / r[2] : s.perInch; }
/** The size to show first: medium-large sells most, and one-size goods have just the one. */
export const firstSize = (b?: Blank) => { const r = sizesFor(b?.id); return (r.find((x) => x[0] === 'L') || r[Math.floor(r.length / 2)])?.[0]; };
/** Moves a design to another garment or size without changing how big anything prints. */
export function resize(d: Design, p: Partial<Pick<Design, 'blankId' | 'size' | 'blankCost'>>): Design {
  const n = { ...d, ...p }, k = { front: ppi(n, 'front') / ppi(d, 'front'), back: ppi(n, 'back') / ppi(d, 'back') }; return k.front === 1 && k.back === 1 ? n : { ...n, layers: n.layers.map((l) => ({ ...l, w: l.w * k[l.side] })) };
}

export interface Zone4 { x: number; y: number; w: number; h: number; wIn: number; hIn: number; note: string }
const AREA: Partial<Record<Family, Partial<Record<Side, [number, number]>>>> = { cap: { front: [5, 2.25] }, beanie: { front: [4.5, 1.75] }, tote: { front: [12, 14], back: [12, 14] }, pants: { front: [5, 14] }, shorts: { front: [4, 5] } };
/** The usual print area in pattern units. Printers differ by an inch or so, and the exact one shows once Printful is connected. */
export function printArea(d: Measured, side: Side): Zone4 | null {
  const s = shapeOf(d.family, side), k = ppi(d, side), upper = s.fit.kind === 'upper';
  if (upper && s.top) { const wIn = Math.min(12, (s.fit.hw * 2) / k - 2), y = s.top.y + 3 * k, end = Math.min(s.pocketTop ?? 1e9, s.hem.y - 0.75 * k), hIn = Math.min(16, (end - y) / k); return { x: 500 - (wIn * k) / 2, y, w: wIn * k, h: hIn * k, wIn, hIn, note: s.pocketTop && side === 'front' ? 'Usual print area, stopping above the pocket' : 'Usual print area' }; }
  const a = AREA[d.family]?.[side], c = s.spots.center; if (!a || !c) return null; const q = side === 'back' && s.spots.fullBack ? s.spots.fullBack : c; return { x: q.x - (a[0] * k) / 2, y: q.y - (a[1] * k) / 2, w: a[0] * k, h: a[1] * k, wIn: a[0], hIn: a[1], note: d.family === 'cap' || d.family === 'beanie' ? 'Usual embroidery area' : 'Usual print area' };
}

export const VIEWS: [View, string][] = [['front', 'Front'], ['back', 'Back'], ['sleeveL', 'Left sleeve'], ['sleeveR', 'Right sleeve'], ['neck', 'Inside neck'], ['hem', 'Hem']];
export const sideOf = (v: View): Side => (v === 'back' ? 'back' : 'front');
/** The part of the pattern a close-up shows, or null for the whole garment. Left and right are the wearer's. */
export function cropOf(d: Measured, v: View): [number, number, number, number] | null {
  if (v === 'front' || v === 'back' || d.photoId) return null; const c = shapeOf(d.family, 'front').crops, k = c[v === 'neck' || v === 'hem' ? v : 'sleeve']; if (!k) return null; return v === 'sleeveR' ? [1000 - k[0] - k[2], k[1], k[2], k[3]] : k;
}
export const viewsFor = (d: Measured) => VIEWS.filter(([v]) => v === 'front' || v === 'back' || cropOf(d, v)).map(([v, n]): [View, string] => [v, v === 'hem' && shapeOf(d.family, 'front').fit.kind === 'item' ? 'Tag' : n]);
/** Named places for art in this view. On the right sleeve they are mirrored. */
export function spotsIn(d: Measured, v: View) {
  const s = shapeOf(d.family, sideOf(v)).spots; if (v === 'neck' || v === 'hem') return {}; if (v === 'front' || v === 'back') return Object.fromEntries(Object.entries(s).filter(([, p]) => p.side === v)); return s.sleeve ? { sleeve: v === 'sleeveR' ? { ...s.sleeve, x: 1000 - s.sleeve.x } : s.sleeve } : {};
}
/** Sleeves hang at an angle, so art on them starts turned to match. */
export const lean = (d: Measured, zone: string, x: number) => (zone === 'sleeves' && d.family !== 'cap' ? (x < 500 ? 12 : -12) : 0);

export interface Gap { inches: number; name: string; y: number }
/** The upright distance from a real seam to the art, which is how a print shop is told where to put it. */
export function gap(l: Pick<Layer, 'side' | 'zone' | 'x' | 'y' | 'w' | 'rot' | 'tag'>, d: Measured, aspect: number): Gap | null {
  if (d.photoId && l.side === 'front') return null; const s = shapeOf(d.family, l.side), k = ppi(d, l.side), a = (l.rot * Math.PI) / 180, half = (Math.abs(l.w * Math.sin(a)) + Math.abs(l.w * aspect * Math.cos(a))) / 2, top = l.y - half, low = l.y + half;
  if (l.zone === 'neck' && s.label) return { inches: (top - s.label.y + 16) / k, name: 'below the back neck seam', y: s.label.y - 16 };
  if (l.zone === 'sleeves') { const w = s.cuff; if (!w) return null; const m = l.x < 500 ? -1 : 1, dx = (w.x - 500) * m + 500 - l.x, dy = w.y - l.y, far = dx * w.dx * m + dy * w.dy; return { inches: Math.max(0, (far - half) / k), name: w.name, y: NaN }; }
  if (l.zone === 'hood') return null;
  if (l.tag?.at === 'hem' || low > s.hem.y - 3 * k) return { inches: (s.hem.y - low) / k, name: `above the ${s.hem.name}`, y: s.hem.y };
  return { inches: (top - s.collar.y) / k, name: `below the ${s.collar.name}`, y: s.collar.y };
}
export const inch1 = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)} in`;
export const gapText = (g: Gap) => (g.inches < 0 ? `${inch1(-g.inches)} over the ${g.name.replace(/^(above|below) the /, '')}` : `${inch1(g.inches)} ${g.name}`);
