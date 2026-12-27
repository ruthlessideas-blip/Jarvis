// Photographs of people, prepared by scripts/build-photos.py: the cloth is stored as light and shadow only,
// so it can be dyed any color, printed on, or cut and joined to another garment. Credits: docs/photo-credits.md
import { fitOf, shapeOf } from './garments.ts';
import { armsOf, regionOf } from './stitch.ts';
import type { Design, Family, Layer, Side, View } from './types.ts';

const files = import.meta.glob('../photos/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const url = (n: string) => files[`../photos/${n}.webp`];
export interface Scene { id: string; w: number; h: number; cx: number; neck: number; ppi: number; /** Middle of each sleeve in the photo, right-hand side then left-hand side of the picture: x, y, turn. */ sleeve?: [number, number, number]; other?: [number, number, number]; set: string; /** Close-ups: where the usual spot for art lands, and how far it is turned. On full photos, the same for the center spot. */ at?: [number, number, number]; noArms?: boolean; /** Above this the garment is covered by another one, so no spots are offered. */ top?: number }
const S = { w: 1300, h: 1138, cx: 650, neck: 138, ppi: 47, set: 'studio' };
const SC: Record<string, Scene> = {
  'tee-front': { ...S, id: 'tee-front', sleeve: [1125, 430, 10], other: [162, 430, -10] }, 'tee-back': { ...S, id: 'tee-back', neck: 150, sleeve: [1138, 600, 10], other: [166, 600, -10] },
  'long-front': { ...S, id: 'long-front', sleeve: [1100, 560, 6], other: [182, 560, -6] }, 'long-back': { ...S, id: 'long-back', neck: 150, sleeve: [1118, 600, 6], other: [150, 600, -6] },
  'hoodie-front': { ...S, id: 'hoodie-front', neck: 208, sleeve: [1100, 560, 6], other: [182, 560, -6] }, 'zip-front': { ...S, id: 'zip-front', neck: 208, sleeve: [1100, 560, 6], other: [182, 560, -6] },
  'bomber-front': { ...S, id: 'bomber-front', sleeve: [1126, 520, 6], other: [155, 520, -6] }, 'wind-front': { ...S, id: 'wind-front', set: 'wind', sleeve: [1070, 420, 6] },
  'studio-tee': { id: 'studio-tee', w: 1100, h: 1103, cx: 545, neck: 192, ppi: 41, set: 'white', sleeve: [855, 340, 10], other: [198, 340, -10] },
  'street-hoodie': { id: 'street-hoodie', w: 1120, h: 1083, cx: 592, neck: 208, ppi: 41, set: 'street', sleeve: [985, 450, 12], other: [160, 430, -4] },
  'tank-front': { ...S, id: 'tank-front', cx: 635, neck: 150, ppi: 49, set: 'gym' }, 'dress-front': { ...S, id: 'dress-front', ppi: 20, set: 'garden', at: [660, 420, 0], noArms: true },
  'skirt-front': { ...S, id: 'skirt-front', ppi: 34, set: 'plain', at: [545, 640, 0] }, 'shorts-front': { ...S, id: 'shorts-front', ppi: 41, set: 'plain', at: [880, 560, -4], top: 420 },
  'cap-front': { ...S, id: 'cap-front', ppi: 118, set: 'plain', at: [632, 625, 0] }, 'bag-front': { ...S, id: 'bag-front', ppi: 70, set: 'plain', at: [650, 390, 0] }, 'socks-front': { ...S, id: 'socks-front', ppi: 92, set: 'plain', at: [925, 560, 0] },
  'polo-front': { ...S, id: 'polo-front', sleeve: [1125, 430, 10], other: [162, 430, -10] }, 'hood-back': { ...S, id: 'hood-back', neck: 150, sleeve: [1118, 600, 6], other: [150, 600, -6], top: 470 },
  'jersey-front': { ...S, id: 'jersey-front', cx: 626, neck: 294, ppi: 35, set: 'vneck', sleeve: [1049, 394, 12], other: [218, 394, -12] }, 'croptee-front': { ...S, id: 'croptee-front', cx: 659, neck: 180, ppi: 38, set: 'plain', sleeve: [1026, 333, 8], other: [298, 333, -8] },
  'leggings-front': { ...S, id: 'leggings-front', ppi: 31, set: 'plain', at: [690, 590, 0] }, 'tote-front': { ...S, id: 'tote-front', ppi: 52, set: 'plain', at: [650, 720, 0] },
  'beanie-front': { ...S, id: 'near-beanie', ppi: 148, set: 'plain', at: [590, 830, 0] },
  'set-hoodie': { id: 'set-hoodie', w: 1000, h: 1460, cx: 512, neck: 505, ppi: 38, set: 'set', sleeve: [800, 470, 0], top: 1020 },
};
type Look = { set: string; label: string; front: string; back?: string; note?: string; backNote?: string };
const jacketBack = 'The back photo is a crewneck, so your collar is not shown.';
export const LOOKS: Partial<Record<Family, Look[]>> = {
  tee: [{ set: 'studio', label: 'Blue studio', front: 'tee-front', back: 'tee-back' }, { set: 'white', label: 'White studio', front: 'studio-tee' }],
  jersey: [{ set: 'vneck', label: 'V neck', front: 'jersey-front', back: 'tee-back' }, { set: 'studio', label: 'Blue studio', front: 'tee-front', back: 'tee-back', note: 'Shown on a crew-neck cut. Your jersey has a V neck.', backNote: '' }],
  polo: [{ set: 'studio', label: 'Blue studio', front: 'polo-front', back: 'tee-back', note: 'Art in the center crosses the buttons. Left chest is the usual spot on a polo.', backNote: 'The back photo is a T-shirt, so your collar is not shown.' }],
  croptee: [{ set: 'plain', label: 'On a person', front: 'croptee-front', back: 'tee-back', note: 'Shown on a tee that ends at the waist. Yours is cut shorter.', backNote: 'Shown on a full-length tee. Yours is cut shorter.' }],
  longsleeve: [{ set: 'studio', label: 'Blue studio', front: 'long-front', back: 'long-back' }],
  crewneck: [{ set: 'studio', label: 'Blue studio', front: 'long-front', back: 'long-back' }],
  hoodie: [{ set: 'studio', label: 'Blue studio', front: 'hoodie-front', back: 'hood-back', backNote: 'Your hood hangs over the top of the back, so keep art below it.' }, { set: 'street', label: 'Daylight', front: 'street-hoodie' }, { set: 'set', label: 'Full set', front: 'set-hoodie' }],
  ziphoodie: [{ set: 'studio', label: 'Blue studio', front: 'zip-front', back: 'hood-back', backNote: 'Your hood hangs over the top of the back, so keep art below it.' }],
  jacket: [{ set: 'studio', label: 'Bomber', front: 'bomber-front', back: 'long-back', backNote: jacketBack }, { set: 'wind', label: 'Windbreaker', front: 'wind-front' }],
  varsity: [{ set: 'studio', label: 'Blue studio', front: 'bomber-front', back: 'long-back', backNote: jacketBack, note: 'Shown on a zip bomber. Your varsity jacket closes with snaps.' }],
  pants: [{ set: 'set', label: 'Full set', front: 'set-hoodie', note: 'The hoodie covers the hips here. For art on the hip, use Pattern.' }],
  leggings: [{ set: 'plain', label: 'On a person', front: 'leggings-front' }],
  tote: [{ set: 'plain', label: 'Photo', front: 'tote-front', back: 'tote-front' }],
  tank: [{ set: 'gym', label: 'On a person', front: 'tank-front' }],
  dress: [{ set: 'garden', label: 'On a person', front: 'dress-front', note: 'Shown on a long dress with straps. For sleeves, use Pattern.' }],
  skirt: [{ set: 'plain', label: 'On a person', front: 'skirt-front', note: 'Shown on a pleated skirt.' }],
  shorts: [{ set: 'plain', label: 'On a person', front: 'shorts-front', note: 'The shirt covers the hips here. For art on the hip, use Pattern.' }],
  cap: [{ set: 'plain', label: 'On a person', front: 'cap-front' }],
  beanie: [{ set: 'plain', label: 'On a person', front: 'beanie-front' }],
  bag: [{ set: 'plain', label: 'Photo', front: 'bag-front' }],
  socks: [{ set: 'plain', label: 'Photo', front: 'socks-front', back: 'socks-front', note: 'Shown on ankle socks.' }],
};
export const looksFor = (d: Design): Look[] => { const l = LOOKS[d.family] || []; return d.pieces?.length ? (d.pieces.every((p) => LOOKS[p.family]?.some((x) => x.set === 'studio')) ? l.filter((x) => x.set === 'studio') : []) : l; };
export interface Shot { scene: Scene; pieces: Scene[]; note?: string; /** Set on close-ups, with the garment (0 is the main one) that the body and sleeve cloth come from. */ near?: { view: View; body: number; sleeve: number } }

// ---------- close-ups ----------
const N = { w: 1300, h: 1138, cx: 650, neck: 0, set: 'near' }, close = (id: string, ppi: number, at: [number, number, number], left = true): Scene & { left: boolean } => ({ ...N, id: 'near-' + id, ppi, at, left });
const ARMS = { tee: close('tee-sleeve', 70, [526, 442, 14]), long: close('long-sleeve', 52, [378, 440, -8], false), hood: close('hood-sleeve', 41, [807, 473, 12]), jacket: close('jacket-sleeve', 74, [311, 525, -2], false) };
const ARM_OF: Partial<Record<Family, keyof typeof ARMS>> = { tee: 'tee', croptee: 'tee', polo: 'tee', jersey: 'tee', dress: 'tee', longsleeve: 'long', crewneck: 'long', hoodie: 'hood', ziphoodie: 'hood', jacket: 'jacket', varsity: 'jacket' };
const NECKS = { crew: close('neck', 115, [613, 617, 0]), collar: close('collar', 119, [649, 470, 0]), vee: close('vee', 103, [617, 580, 0]), scoop: close('scoop', 103, [617, 580, 0]), stand: close('stand', 103, [632, 385, 0]) };
const NECK_OF: Partial<Record<Family, keyof typeof NECKS>> = { polo: 'collar', jersey: 'vee', tank: 'scoop', bra: 'scoop', dress: 'scoop', jacket: 'stand', varsity: 'stand' };
const HEMS = { cap: close('cap', 130, [885, 409, -10]), beanie: close('beanie', 148, [735, 900, 6]), bag: close('bag', 150, [815, 795, 0]), tote: close('tote', 75, [873, 763, 0]), pants: close('pants', 103, [717, 396, -8]), shorts: close('shorts', 92, [449, 662, 0]), leggings: close('leggings', 44, [930, 420, 0]), fringe: close('fringe', 68, [836, 774, 0]), band: close('band', 96, [1044, 700, -5]), tee: close('hem', 80, [878, 602, -8]), long: close('hem-long', 96, [1044, 615, -5]), rib: close('hem-rib', 96, [1044, 700, -5]) };
const HEM_OF: Partial<Record<Family, keyof typeof HEMS>> = { tee: 'tee', croptee: 'tee', tank: 'tee', polo: 'tee', jersey: 'tee', longsleeve: 'long', crewneck: 'rib', hoodie: 'rib', ziphoodie: 'rib', jacket: 'rib', varsity: 'rib', bra: 'band', dress: 'fringe', skirt: 'fringe', cap: 'cap', beanie: 'beanie', bag: 'bag', tote: 'tote', pants: 'pants', shorts: 'shorts', leggings: 'leggings' };
const HEM_NOTE: Partial<Record<Family, string>> = { dress: 'Shown on a fringed hem.', skirt: 'Shown on a fringed hem. Your tag is sewn higher, near the waistband.', cap: 'The side of the cap, where a tag usually goes.' };
const mirrored = (s: Scene): Scene => ({ ...s, id: s.id + '~', at: [s.w - s.at![0], s.at![1], -s.at![2]] });
const within = ([x, y]: Pt, ps: Pt[][]) => ps.some((p) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on; });
/** The real photo for a close-up, or null when there is no such photo. */
export function nearShot(d: Design, view: View): Shot | null {
  if (view === 'front' || view === 'back' || d.photoId || d.model === 'flat') return null;
  const fit = fitOf(d.family, 'front'), sh = shapeOf(d.family, 'front'), ps = d.pieces || [], fam = (i: number) => (i ? ps[i - 1].family : d.family);
  const owner = (p: Pt) => { let o = 0; ps.forEach((q, i) => { if (within(p, regionOf(q, fit))) o = i + 1; }); return o; };
  if (view === 'neck') {
    if (!sh.tags.neck || fit.kind !== 'upper') return null; const b = owner([500, fit.neck + 40]);
    const f = fam(b), hood = ps.some((p) => p.kind === 'hood') || f === 'hoodie' || f === 'ziphoodie', k = hood ? 'crew' : NECK_OF[f] || 'crew';
    return { scene: NECKS[k], pieces: [], near: { view, body: 0, sleeve: 0 }, note: hood ? 'Shown on a crew neck, so you can see the label. Your neckline is a different shape.' : f === 'polo' ? 'Shown on a button-down collar.' : f === 'varsity' ? 'Shown on a zip bomber collar.' : undefined };
  }
  if (view === 'hem') { const t = sh.tags.hem; if (!t) return null; const f = fam(owner([t.x, t.y])), k = HEM_OF[f]; return k ? { scene: HEMS[k], pieces: [], near: { view, body: 0, sleeve: 0 }, note: HEM_NOTE[f] } : null; }
  const right = view === 'sleeveL', m = right ? 1 : -1; let a = 0; ps.forEach((p, i) => { if (p.kind !== 'under' && p.kind !== 'hood' && armsOf(p, fit, 'front')[right ? 'R' : 'L']) a = i + 1; });
  const k = ARM_OF[fam(a)], b = owner([500 + m * fit.bw * 0.7, fit.ay + 60]); if (!k || !sh.spots.sleeve) return null; const s = ARMS[k];
  return { scene: s.left === right ? s : mirrored(s), pieces: [], near: { view, body: b, sleeve: a }, note: fam(a) === 'varsity' ? 'Shown on a bomber sleeve.' : undefined };
}
/** Whether a close-up shows this piece of art. */
export const inNear = (v: View, l: Pick<Layer, 'zone' | 'x'>, f?: Family) => f === 'cap' ? l.x > 600 : (v === 'sleeveL' || v === 'sleeveR' ? l.zone === 'sleeves' && l.x > 500 === (v === 'sleeveL') : v === 'neck' ? l.zone === 'neck' || l.zone === 'body' : l.zone === 'body' || l.zone === 'all');
export function placeNear({ scene: c, near }: Shot, d: Design): Place {
  const sh = shapeOf(d.family, 'front'), v = near!.view, q = v === 'neck' || v === 'hem' ? sh.tags[v]! : sh.spots.sleeve, [x, y, rot] = c.at!; return { x, y, rot, s: c.ppi / sh.perInch, gx: v === 'sleeveR' ? 1000 - q.x : q.x, gy: q.y };
}
/** The photos needed to show this design on a person, or null when only the flat pattern can. */
export function shotOf(d: Design, side: Side, view: View = side): Shot | null {
  const near = nearShot(d, view); if (near) return near;
  if (d.photoId || d.model === 'flat') return null;
  const ls = looksFor(d), l = ls.find((x) => x.set === d.model) || ls[0]; if (!l) return null;
  const id = side === 'front' ? l.front : l.back; if (!id) return null;
  const pieces: Scene[] = []; for (const p of d.pieces || []) { const q = LOOKS[p.family]!.find((x) => x.set === 'studio')!, n = side === 'front' ? q.front : q.back; if (!n) return null; pieces.push(SC[n]); }
  return { scene: SC[id], pieces, note: side === 'front' ? l.note : l.backNote ?? l.note };
}
/** Why the pattern is showing instead of a person. */
export function flatReason(d: Design, side: Side): string {
  if (d.photoId || d.model === 'flat' || shotOf(d, side)) return '';
  if (!looksFor(d).length) return d.pieces?.length && LOOKS[d.family] ? 'No matching photos for every piece in this mix, so this is the pattern view.' : 'No photo of a person in this garment yet, so this is the pattern view.';
  return 'No back photo for this one yet, so this is the pattern view.';
}

/** Garment space to photo pixels, for one layer of artwork. */
export interface Place { x: number; y: number; s: number; rot: number; gx: number; gy: number; kx?: number }
export function placeOn(c: Scene, d: Design, side: Side, l?: Pick<Layer, 'zone' | 'x'>): Place {
  const sh = shapeOf(d.family, side), s = c.ppi / sh.perInch;
  if (d.family === 'pants') return { x: 800, y: 1160, s, rot: 0, gx: sh.spots.center.x, gy: sh.spots.center.y };
  if (c.at) { const q = side === 'back' ? sh.spots.fullBack : sh.spots.center; return { x: c.at[0], y: c.at[1], s, rot: c.at[2], gx: q.x, gy: q.y }; }
  if (l?.zone === 'sleeves' && c.sleeve && sh.spots.sleeve) { const m = l.x < 500 ? -1 : 1, q = sh.spots.sleeve, [x, y, rot] = m < 0 ? c.other || [2 * c.cx - c.sleeve[0], c.sleeve[1], -c.sleeve[2]] : c.sleeve; return { x, y, s, rot, gx: 500 + m * (q.x - 500), gy: q.y }; }
  return { x: c.cx, y: c.neck, s, rot: 0, gx: 500, gy: fitOf(d.family, side).neck, kx: 0.8 }; // a body curves away, so side placements sit closer in than on a flat garment
}

// Shared cutting lines for the studio photos, which all have the same person in the same frame.
type Pt = [number, number];
const ARM: Record<Side, { L: Pt[]; R: Pt[] }> = {
  front: { L: [[176, 60], [186, 150], [212, 215], [230, 290], [236, 380], [242, 490], [252, 628], [254, 1200]], R: [[1112, 60], [1092, 130], [1064, 205], [1050, 338], [1056, 458], [1064, 600], [1062, 1200]] },
  back: { L: [[140, 180], [178, 300], [195, 449], [217, 546], [250, 700], [264, 830], [264, 1200]], R: [[1135, 180], [1110, 268], [1083, 385], [1070, 503], [1056, 610], [1030, 700], [1022, 800], [1022, 1200]] } };
const HOOD: Pt[] = [[508, -200], [452, -162], [408, -118], [374, -62], [348, -21], [346, 10], [362, 55], [403, 111], [475, 162], [557, 191], [620, 205], [658, 208], [722, 200], [792, 176], [861, 126], [915, 55], [932, -2], [922, -52], [902, -115], [870, -180]];
const HOOD_BACK: Pt[] = [[500, 32], [527, 20], [572, 44], [600, 92], [740, 86], [746, 56], [772, 8], [796, -6], [850, 8], [904, 52], [912, 142], [888, 256], [820, 368], [744, 454], [698, 494], [662, 462], [586, 386], [508, 302], [464, 226], [440, 142], [444, 82]];
const poly = (...ps: Pt[][]) => { const o = new Path2D(); for (const p of ps) { p.forEach(([x, y], i) => (i ? o.lineTo(x, y) : o.moveTo(x, y))); o.closePath(); } return o; };
const smooth = (p: Pt[]) => { let q = p; for (let i = 0; i < 2; i++) q = [q[0], ...q.slice(1).flatMap((b, j): Pt[] => { const a = q[j]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), q.at(-1)!]; return q; };
export const cuts = (side: Side) => {
  const L = smooth(ARM[side].L), R = smooth(ARM[side].R), hem = side === 'front' ? [505, 542, 566, 500] : [668, 700, 690, 650];
  return { L: poly([[-9, -200], [L[0][0] - 60, -200], ...L, [-9, 1200]]), R: poly([[1310, -200], [R[0][0] + 60, -200], ...R, [1310, 1200]]), torso: poly([[L[0][0] - 60, -200], ...L, ...[...R].reverse(), [R[0][0] + 60, -200]]), hood: poly(side === 'front' ? HOOD : HOOD_BACK),
    underL: poly([[-9, hem[0]], [262, hem[1]], [262, 1200], [-9, 1200]]), underR: poly([[1050, hem[2]], [1310, hem[3]], [1310, 1200], [1050, 1200]]) };
};
export const toPath = (ps: Pt[][], m: Place) => poly(...ps.map((p) => p.map(([x, y]): Pt => [(x - m.gx) * m.s + m.x, (y - m.gy) * m.s + m.y])));

// ---------- loading ----------
export type ZoneKey = 'body' | 'sleeve' | 'trim' | 'bottoms';
export interface Loaded { photo: HTMLImageElement | HTMLCanvasElement; shade: HTMLImageElement | HTMLCanvasElement; zones: Record<ZoneKey, HTMLCanvasElement> }
const ready = new Map<string, Loaded>(), wait = new Map<string, Promise<void>>();
const img = async (n: string) => { const i = new Image(); i.src = url(n); await i.decode(); return i; };
let tell = () => {}; export const onPhoto = (f: () => void) => { tell = f; };
async function load(id: string) {
  const flip = id.endsWith('~'), n = flip ? id.slice(0, -1) : id, turn = (i: HTMLImageElement) => { if (!flip) return i; const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = i.naturalWidth; c.height = i.naturalHeight; g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(i, 0, 0); return c; };
  const [photo, shade, mask] = (await Promise.all([img(n), img(n + '-shade'), img(n + '-mask')])).map(turn);
  const w = mask instanceof HTMLImageElement ? mask.naturalWidth : mask.width, h = mask instanceof HTMLImageElement ? mask.naturalHeight : mask.height, mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const c = mk(), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(mask, 0, 0); const d = g.getImageData(0, 0, w, h).data, zones = {} as Loaded['zones'];
  for (const [k, v] of [['body', 0], ['sleeve', 85], ['trim', 170], ['bottoms', 255]] as [ZoneKey, number][]) { const z = mk(), zg = z.getContext('2d')!, o = zg.createImageData(w, h); for (let i = 0; i < d.length; i += 4) if (d[i + 1] && Math.abs(d[i + 2] - v) < 40) { o.data[i] = o.data[i + 1] = o.data[i + 2] = 255; o.data[i + 3] = d[i + 1]; } zg.putImageData(o, 0, 0); zones[k] = z; }
  ready.set(id, { photo, shade, zones }); tell();
}
const need = (id: string) => { let p = wait.get(id); if (!p) { p = load(id); p.catch(() => wait.delete(id)); wait.set(id, p); } return p; };
export function loaded(s: Scene): Loaded | undefined { const l = ready.get(s.id); if (!l) void need(s.id).catch(() => {}); return l; }
export async function preload(d: Design) { for (const side of ['front', 'back'] as Side[]) { const s = shotOf(d, side); if (s) await Promise.all([s.scene, ...s.pieces].map((x) => need(x.id))); } }
