// A brand's reusable trims: neck label, hem tag, patch and hangtag. Designed once, then put on any garment in one tap.
import { hex, lum } from './art.ts';
import { ppi } from './blanks.ts';
import { shapeOf } from './garments.ts';
import type { Brand, Design, Layer, Tag, TagAt, Tech } from './types.ts';

export const TAGS: { at: TagAt; name: string; note: string; extra?: string }[] = [
  { at: 'neck', name: 'Neck label', note: 'Inside the collar. US rules want fiber content, country of origin and care somewhere on the garment.', extra: 'neck' },
  { at: 'hem', name: 'Hem tag', note: 'A small woven tag sewn near the hem.', extra: 'woven' },
  { at: 'patch', name: 'Patch', note: 'An embroidered badge for the chest, sleeve or cap.' },
  { at: 'hang', name: 'Hangtag', note: 'The card tied on with string. It goes in the production files.', extra: 'hang' },
];
export const tagName = (at: TagAt) => TAGS.find((t) => t.at === at)!.name;
/** Neck labels and hem tags are trims, not artwork, so they never go into a print file or count as a print. */
export const isTrim = (l: Pick<Layer, 'tag'>) => l.tag?.at === 'neck' || l.tag?.at === 'hem';
export const artOf = (d: Pick<Design, 'layers'>) => d.layers.filter((l) => !l.hidden && !isTrim(l));
const HOW: Record<Tag['how'], Tech> = { printed: 'screen', woven: 'woven', embroidered: 'patch', card: 'print' };
export const techFor = (t: Tag) => HOW[t.how];

export function startTag(b: Brand, at: TagAt): Tag {
  const dark = b.colors.reduce((a, c) => (lum(...hex(c)) < lum(...hex(a)) ? c : a)), pale = b.colors.reduce((a, c) => (lum(...hex(c)) > lum(...hex(a)) ? c : a)), base = { at, font: b.font, artId: b.logoId, text: b.name, bg: dark, ink: pale, shape: 'rect' as const };
  if (at === 'neck') return { ...base, sub: 'SIZE L', w: 2.25, ratio: 0.62, how: 'woven' };
  if (at === 'hem') return { ...base, artId: undefined, sub: '', w: 1.25, ratio: 0.42, how: 'woven', bg: pale, ink: dark };
  if (at === 'patch') return { ...base, sub: '', w: 3, ratio: 1, shape: 'round', how: 'embroidered', bg: b.colors[0], ink: lum(...hex(b.colors[0])) > 140 ? dark : pale };
  return { ...base, sub: b.tagline, w: 2, ratio: 1.75, how: 'card' };
}
export const tagOf = (b: Brand, at: TagAt): Tag => b.tags?.[at] || startTag(b, at);
export const tagKey = (t: Tag) => [t.at, t.text, t.sub, t.font, t.bg, t.ink, t.artId, t.ratio, t.shape, t.how].join('~');

/** Draws a trim flat, the way its file is sent to a label maker. */
export function tagCanvas(t: Tag, art: (id: string) => HTMLCanvasElement | undefined, W = 900): HTMLCanvasElement | undefined {
  const pic = t.artId ? art(t.artId) : undefined; if (t.artId && !pic) return;
  const H = Math.round(W * t.ratio), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high';
  if (t.how !== 'printed') { g.fillStyle = t.bg; g.beginPath(); if (t.shape === 'round') g.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, 7); else g.roundRect(0, 0, W, H, t.how === 'card' ? 26 : 8); g.fill(); if (t.shape === 'round') { g.strokeStyle = t.ink; g.lineWidth = W * 0.018; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.44, H * 0.44, 0, 0, 7); g.stroke(); } }
  let top = H * 0.08; const room = t.shape === 'round' ? 0.62 : 0.84, end = H * 0.92;
  if (t.how === 'card') { g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(W / 2, W * 0.1, W * 0.035, 0, 7); g.fill(); g.restore(); top = W * 0.2; }
  if (t.shape === 'round') top = H * 0.17;
  const sub = t.sub.split('\n').map((x) => x.trim()).filter(Boolean), text = t.text.trim(), rest = end - top - (t.shape === 'round' ? H * 0.09 : 0), parts = (pic ? 3 : 0) + (text ? 2 : 0) + sub.length * 0.62 || 1, unit = rest / parts;
  const line = (s: string, h: number, font: string) => { let z = h * 0.86; g.font = `800 ${z}px ${font}`; const w = g.measureText(s).width, max = W * room; if (w > max) z *= max / w; g.font = `800 ${z}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = t.ink; g.fillText(s, W / 2, top + h / 2 + z * 0.04); top += h; };
  if (pic) { const h = unit * 3, k = Math.min((W * room) / pic.width, (h * 0.92) / pic.height); g.drawImage(pic, (W - pic.width * k) / 2, top + (h - pic.height * k) / 2, pic.width * k, pic.height * k); top += h; }
  if (text) line(text, unit * 2, `"${t.font}", Archivo, Arial, sans-serif`); for (const s of sub) line(s, unit * 0.62, 'Archivo, Arial, sans-serif'); return c;
}

const id = () => Math.random().toString(36).slice(2, 9);
/** The trim as a layer on this garment, or null when the garment has nowhere for it. */
export function tagLayer(d: Pick<Design, 'family' | 'blankId' | 'size' | 'photoId'>, t: Tag): Layer | null {
  if (t.at === 'hang') return null; const p = shapeOf(d.family, 'front').tags[t.at]; if (!p) return null; const k = ppi(d, 'front');
  return { id: id(), kind: 'image', name: tagName(t.at), side: 'front', zone: p.zone, look: 'original', tech: techFor(t), inks: 5, border: t.ink, removeBg: false, x: p.x, y: p.y, w: t.w * k, rot: 0, tag: { ...t } };
}
export const fits = (d: Pick<Design, 'family'>, at: TagAt) => at === 'hang' || !!shapeOf(d.family, 'front').tags[at];
/** One tap: swaps in the brand's neck label, hem tag, patch and hangtag. Art is left alone. A trim already moved by hand keeps its place. */
export function applyKit(d: Design, b: Brand, at: TagAt[] = ['neck', 'hem', 'hang', ...(b.tags?.patch ? ['patch' as const] : [])]): Design {
  let layers = d.layers; for (const k of at) { const n = tagLayer(d, tagOf(b, k)); if (!n) continue; const old = layers.find((l) => l.tag?.at === k); layers = old ? layers.map((l) => (l === old ? { ...n, id: old.id, x: old.x, y: old.y, rot: old.rot, zone: old.zone, side: old.side } : l)) : [...layers, n]; }
  return { ...d, layers, extras: at.includes('hang') && !d.extras?.includes('hang') ? [...(d.extras || []), 'hang'] : d.extras };
}
/** Trims follow a garment change: each goes to the new garment's own spot, or comes off if there is none. */
export const moveTags = (ls: Layer[], to: Pick<Design, 'family' | 'photoId'>) => ls.flatMap((l) => { if (!l.tag) return [l]; const n = tagLayer(to, l.tag); return n ? [{ ...n, id: l.id, hidden: l.hidden, w: l.tag.w * ppi(to, 'front') }] : []; });
