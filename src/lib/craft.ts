// Production know-how: which route can make a design, what it is likely to cost, and what will go wrong.
// Costs outside the Printful catalog are planning estimates, always editable in the app. Sources: docs/apparel-knowledge.md
import catalog from '../data/catalog.json';
import { FAMILIES, shapeOf } from './garments.ts';
import { hex, lum, TECHS } from './art.ts';
import { aspectOf, sourceOf, type Ctx } from './render.ts';
import type { Blank, Brand, Design, Family, Layer, Tech } from './types.ts';

export const CATALOG = catalog as unknown as { source: string; fetched: string; currency: string; products: Blank[] };
export const blanksFor = (f: Family) => CATALOG.products.filter((p) => p.family === f).sort((a, b) => a.from - b.from);
export const blankOf = (d: Design) => CATALOG.products.find((p) => p.id === d.blankId);

export type Route = 'pod' | 'shop' | 'factory';
export const ROUTES: Record<Route, { label: string; min: number; time: string; note: string; partners: { name: string; url: string; note: string }[] }> = {
  pod: { label: 'Print on demand', min: 1, time: 'Made per order', note: 'No stock and no minimum. The highest cost per piece.', partners: [
    { name: 'Printful', url: 'https://www.printful.com', note: 'Runs most of its own facilities. The blanks here are its live catalog.' },
    { name: 'Printify', url: 'https://printify.com', note: 'Marketplace of 70+ print providers, so price and quality vary by provider.' },
    { name: 'Gelato', url: 'https://www.gelato.com', note: 'Routes each order to a partner near the customer.' }] },
  shop: { label: 'Local decorator', min: 24, time: 'Ask for a quote', note: 'You buy blanks, a shop decorates them. Best value from about 24 pieces.', partners: [
    { name: 'Rush Order Tees', url: 'https://www.rushordertees.com', note: 'Screen print, DTG and embroidery.' },
    { name: 'Custom Ink', url: 'https://www.customink.com', note: 'Group orders with design help.' },
    { name: 'Real Thread', url: 'https://www.realthread.com', note: 'Soft-hand screen printing for brands.' }] },
  factory: { label: 'Cut and sew', min: 100, time: '6 to 10 weeks from sample approval in the US', note: 'Made from your own pattern. Minimums commonly run 50 to 500 per style, per color.', partners: [
    { name: "Maker's Row", url: 'https://makersrow.com', note: 'Directory of US factories.' },
    { name: 'Indie Source', url: 'https://www.indiesource.com', note: 'Los Angeles, full development, listed at 150 per style.' },
    { name: 'Wonnda', url: 'https://wonnda.com', note: 'Sourcing directory for apparel manufacturers.' }] },
};
const FACTORY: Tech[] = ['inlay', 'jacquard'];
const POD: Partial<Record<Tech, string[]>> = { print: ['DTG', 'DTFILM', 'SUBLIMATION', 'CUT-SEW', 'DIRECT-TO-FABRIC', 'DIGITAL'], embroidery: ['EMBROIDERY'], halftone: ['DTG', 'DTFILM', 'DIGITAL'], cracked: ['DTG', 'DTFILM', 'DIGITAL'], screen: ['DTG', 'DTFILM', 'DIGITAL'] };

const shown = (d: Design) => d.layers.filter((l) => !l.hidden);
export function routeFit(d: Design, r: Route): string | null {
  const ls = shown(d), b = blankOf(d);
  const need = ls.find((l) => FACTORY.includes(l.tech));
  if (r === 'factory') return null;
  const name = (t: Tech) => TECHS.find((x) => x.id === t)!.label;
  if (need) return `${name(need.tech)} is built while the garment is being made, so it needs cut and sew.`;
  if (r === 'shop') return null;
  if (d.photoId) return 'You are using your own garment photo, so there is no on-demand blank to order.';
  if (!b) return blanksFor(d.family).length ? 'Pick a blank in the Garment tab first.' : 'No on-demand blank for this garment in the catalog.';
  const bad = ls.find((l) => !POD[l.tech]); if (bad) return `${name(bad.tech)} is not offered on demand. Use a decorator.`;
  const off = ls.find((l) => !POD[l.tech]!.some((t) => b.techniques.includes(t))); if (off) return `${b.brand} ${b.model} is not set up for ${name(off.tech).toLowerCase()}. Pick another blank or technique.`;
  return null;
}
export const bestRoute = (d: Design): Route => { const p = !routeFit(d, 'pod'), s = !routeFit(d, 'shop'); return p && (d.qty < 24 || !s) ? 'pod' : s ? 'shop' : 'factory'; };

const BLANK: Record<Family, number> = { tee: 4.5, croptee: 5.5, longsleeve: 7, tank: 4.5, polo: 11, jersey: 12, bra: 11, hoodie: 17, ziphoodie: 21, crewneck: 14, jacket: 28, varsity: 48, dress: 16, skirt: 14, pants: 17, leggings: 14, shorts: 13, cap: 5.5, bucket: 6.5, beanie: 4.5, tote: 4, bag: 18, socks: 3 };
export const inches = (l: Layer, d: Design) => l.w / shapeOf(d.family, l.side).perInch;
function decorate(l: Layer, d: Design, ctx: Ctx): { unit: number; setup: number } {
  const w = inches(l, d), area = Math.min(260, w * w * aspectOf(l, ctx)), k = Math.max(1, l.inks);
  switch (l.tech) {
    case 'print': return { unit: 2.5 + area * 0.035, setup: 0 };
    case 'screen': case 'cracked': case 'bleach': return { unit: 0.9 + 0.35 * k, setup: 25 * k };
    case 'halftone': return { unit: 1.3, setup: 30 };
    case 'puff': return { unit: 1.5 + 0.45 * k, setup: 30 * k };
    case 'foil': return { unit: 2.6 + area * 0.01, setup: 45 };
    case 'embroidery': return { unit: Math.max(3, area * 0.85), setup: 45 };
    case 'chenille': return { unit: 5 + area * 0.22, setup: 90 };
    case 'applique': return { unit: 4.5 + area * 0.12, setup: 60 };
    case 'patch': return { unit: 2.4 + area * 0.09, setup: 60 };
    case 'rhinestone': return { unit: 3 + area * 0.16, setup: 40 };
    case 'emboss': case 'deboss': return { unit: 3.2, setup: 150 };
    case 'inlay': return { unit: 5 + area * 0.09, setup: 220 };
    case 'jacquard': return { unit: 4, setup: 320 };
  }
}
export interface Cost { lines: [string, number][]; unit: number; cash: number }
export function costOf(d: Design, r: Route, ctx: Ctx): Cost {
  const ls = shown(d), b = blankOf(d), q = Math.max(1, d.qty), lines: [string, number][] = [];
  if (r === 'pod') {
    const base = d.blankCost ?? b?.from ?? BLANK[d.family] * 2.6; lines.push([b ? 'Garment with first placement' : 'Garment (estimate)', base]);
    const spots = new Set(ls.map((l) => l.side + l.zone)).size, ex = Object.values(b?.extra || {}); if (spots > 1) lines.push([`${spots - 1} more placement${spots > 2 ? 's' : ''}`, (spots - 1) * (ex.length ? Math.max(...ex) : 5.95)]);
    const em = Object.entries(b?.extra || {}).filter(([k]) => k.startsWith('embroidery')).map(([, v]) => v);
    if (spots === 1 && em.length && ls[0].tech === 'embroidery') lines.push(['Embroidery', Math.min(...em)]);
  } else {
    const g = d.blankCost ?? BLANK[d.family] * (r === 'factory' ? (q < 100 ? 2.1 : q < 300 ? 1.65 : q < 1000 ? 1.35 : 1.1) : 1);
    lines.push([r === 'factory' ? 'Cut, sew and fabric' : 'Blank garment', g]);
    let u = 0, s = 0; for (const l of ls) { const c = decorate(l, d, ctx); u += c.unit; s += c.setup; }
    if (u) lines.push(['Decoration', u]); if (s) lines.push(['Setup, spread over the run', s / q]);
    if (r === 'factory') lines.push(['Samples and pattern, spread over the run', 900 / q]);
    lines.push(['Freight and handling', (g + u) * (r === 'factory' ? 0.2 : 0.08)]);
  }
  const unit = lines.reduce((a, x) => a + x[1], 0); return { lines, unit, cash: r === 'pod' ? 0 : unit * q };
}
export const TIERS: Record<Brand['tier'], { label: string; margin: number }> = { value: { label: 'Value', margin: 0.5 }, core: { label: 'Core', margin: 0.6 }, premium: { label: 'Premium', margin: 0.68 }, luxury: { label: 'Luxury', margin: 0.76 } };
export const suggestRetail = (unit: number, b: Brand) => Math.max(5, Math.ceil(unit / (1 - TIERS[b.tier].margin)));

export interface Check { level: 'stop' | 'warn' | 'tip'; text: string }
export function review(d: Design, ctx: Ctx): Check[] {
  const out: Check[] = [], ls = shown(d), cloth = hex(d.colors.body), thick = ['fleece', 'twill', 'leather', 'knit'].includes(d.fabric), add = (level: Check['level'], text: string) => out.push({ level, text });
  for (const l of ls) {
    const w = inches(l, d), src = sourceOf(l, ctx), h = w * aspectOf(l, ctx), n = l.name, t = TECHS.find((x) => x.id === l.tech)!;
    if (l.kind === 'image' && src && !['jacquard', 'rhinestone'].includes(l.tech)) { const dpi = Math.round(src.width / w); if (dpi < 100) add('stop', `${n}: only ${dpi} DPI at ${w.toFixed(1)} in wide. It will print blurry. Use a larger file or shrink it.`); else if (dpi < 200) add('warn', `${n}: ${dpi} DPI at this size. Printers ask for 300.`); }
    if (l.tech === 'embroidery') { if (w * h > 60) add('warn', `${n}: ${w.toFixed(1)} x ${h.toFixed(1)} in of solid thread will be stiff and expensive. Try chenille or appliqué at this size.`); if (!thick && w > 4.5) add('warn', `${n}: large embroidery puckers thin fabric. Use heavier cloth or keep it under 4.5 in.`); if (w < 1.2) add('warn', `${n}: under 1.2 in wide, thread detail closes up.`); }
    if (l.kind === 'text' && l.tech === 'embroidery' && h / (l.text!.split('\n').length) < 0.25) add('stop', `${n}: letters are under a quarter inch tall and will not stitch cleanly.`);
    if (['emboss', 'deboss'].includes(l.tech) && d.fabric !== 'fleece') add('warn', `${n}: ${t.label.toLowerCase()} needs heavy fleece to hold its shape.`);
    if (l.tech === 'bleach' && lum(...cloth) > 110) add('warn', `${n}: discharge needs a dark, natural-fiber garment to show.`);
    if (l.tech === 'jacquard' && d.fabric !== 'knit') add('tip', `${n}: jacquard sets the fabric. Switch the fabric to knit to see the real result.`);
    if (l.tech === 'print' && lum(...cloth) < 90) add('tip', `${n}: dark garment, so the printer lays white ink underneath first. That adds cost and a slightly heavier feel.`);
    if (!d.photoId && l.kind === 'text' && l.color && !['emboss', 'deboss', 'bleach', 'halftone', 'foil'].includes(l.tech)) { const c = hex(l.color); if (Math.hypot(c[0] - cloth[0], c[1] - cloth[1], c[2] - cloth[2]) < 60) add('warn', `${n}: nearly the same color as the cloth, so it will be hard to read.`); }
    if (w > 14.5 && !['inlay', 'jacquard'].includes(l.tech)) add('warn', `${n}: ${w.toFixed(1)} in is wider than a normal 12 to 14 in print area.`);
  }
  if (new Set(ls.map((l) => l.tech)).size > 3) add('warn', 'More than three techniques on one garment. Each is a separate setup and a separate chance of rejects.');
  if (['jersey', 'mesh'].includes(d.fabric) && ls.some((l) => ['chenille', 'rhinestone'].includes(l.tech))) add('warn', 'Heavy trim on light fabric will sag. Move it to fleece or wool.');
  if (ls.some((l) => l.kind === 'text' && l.side === 'front' && inches(l, d) > 7)) add('tip', 'A big name across the chest reads as decoration to the US trademark office. Put the brand on the neck label and hang tag too.');
  if (!ls.length) add('tip', 'Blank for now. Add artwork to see checks for it.');
  return out;
}
export const fabricLine = (d: Design) => blankOf(d)?.material || `${d.fabric}, ${FAMILIES[d.family].oz}`;

/** Starting measurement spec, graded from the drawn sample size. */
export function sizeSpec(d: Design): { sizes: string[]; rows: [string, number[], string][] } | null {
  const g = FAMILIES[d.family].group; if (g === 'Accessories') return null;
  const sizes = ['S', 'M', 'L', 'XL', '2XL'], lower = ['pants', 'shorts', 'leggings', 'skirt'].includes(d.family), s = shapeOf(d.family, 'front');
  const row = (n: string, l: number, step: number, tol: string): [string, number[], string] => [n, sizes.map((_, i) => l + (i - 2) * step), tol];
  if (lower) { const hip = { pants: 22, shorts: 23, leggings: 16, skirt: 19 }[d.family as 'pants']; return { sizes, rows: [row('Half hip', hip, 1.25, '± 1/2 in'), row('Half waist, relaxed', hip * 0.8, 1.25, '± 1/2 in'), row('Outseam', { pants: 41, shorts: 20, leggings: 38, skirt: 18 }[d.family as 'pants'], 0.5, '± 1/2 in')] }; }
  const chest = { tee: 22, croptee: 19, longsleeve: 22, tank: 21, polo: 22, jersey: 24, bra: 15, dress: 18 }[d.family as 'tee'] ?? 24;
  const len = { tee: 30, croptee: 21, longsleeve: 30, tank: 30, polo: 30, jersey: 31, bra: 13, dress: 37 }[d.family as 'tee'] ?? 28;
  const rows = [row('Half chest, 1 in below armhole', chest, 2, '± 1/2 in'), row('Body length from high shoulder', len, 1, '± 1/2 in'), row('Shoulder, seam to seam', chest * 0.88, 1, '± 1/2 in')];
  if (s.spots.sleeve) rows.push(row('Sleeve length', ['tee', 'croptee', 'polo', 'jersey', 'dress'].includes(d.family) ? 9 : 25, 0.5, '± 1/4 in'));
  return { sizes, rows };
}
