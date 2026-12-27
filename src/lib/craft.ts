// Production know-how: which route can make a design, what it is likely to cost, and what will go wrong.
// Costs outside the Printful catalog are planning estimates, always editable in the app. Sources: docs/apparel-knowledge.md
import catalog from '../data/catalog.json';
import { FAMILIES, shapeOf } from './garments.ts';
import { ppi, printArea, rowOf, sizesFor } from './blanks.ts';
import { FINEST, inspect } from './inspect.ts';
import { artOf } from './kit.ts';
import { hex, lum, TECHS } from './art.ts';
import { aspectOf, sourceOf, type Ctx } from './render.ts';
import type { Blank, Brand, Design, Family, Layer, Tech } from './types.ts';

export const CATALOG = catalog as unknown as { source: string; fetched: string; currency: string; products: Blank[] };
export const blanksFor = (f: Family) => CATALOG.products.filter((p) => p.family === f).sort((a, b) => a.from - b.from);
export const blankOf = (d: Design) => CATALOG.products.find((p) => p.id === d.blankId);

export type Route = 'pod' | 'shop' | 'rework' | 'factory';
export const ROUTES: Record<Route, { label: string; min: number; time: string; note: string; partners: { name: string; url: string; note: string }[] }> = {
  pod: { label: 'Print on demand', min: 1, time: 'Made per order', note: 'No stock and no minimum. The highest cost per piece.', partners: [
    { name: 'Printful', url: 'https://www.printful.com', note: 'Runs most of its own facilities. The blanks here are its live catalog.' },
    { name: 'Printify', url: 'https://printify.com', note: 'Marketplace of 70+ print providers, so price and quality vary by provider.' },
    { name: 'Gelato', url: 'https://www.gelato.com', note: 'Routes each order to a partner near the customer.' },
    { name: 'Apliiq', url: 'https://www.apliiq.com', note: 'Streetwear focus. Sews your woven labels on as orders come in, from 100 labels.' }] },
  rework: { label: 'Rework studio', min: 1, time: 'Ask for a quote', note: 'Buys finished garments, cuts them apart and sews them back together. Best for one-offs and small drops.', partners: [
    { name: 'Frankie Collective', url: 'https://frankiecollective.ca', note: 'Reworks garments you mail in, such as a jersey into a zip hoodie.' },
    { name: "Maker's Row", url: 'https://makersrow.com', note: 'Post the project and ask small-batch US factories for a rework quote.' }] },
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
const POD: Partial<Record<Tech, string[]>> = { dtf: ['DTFILM'], print: ['DTG', 'DTFILM', 'SUBLIMATION', 'CUT-SEW', 'DIRECT-TO-FABRIC', 'DIGITAL'], embroidery: ['EMBROIDERY'], halftone: ['DTG', 'DTFILM', 'DIGITAL'], cracked: ['DTG', 'DTFILM', 'DIGITAL'], screen: ['DTG', 'DTFILM', 'DIGITAL'] };

const shown = artOf;
export function routeFit(d: Design, r: Route): string | null {
  const ls = shown(d), b = blankOf(d);
  const need = ls.find((l) => FACTORY.includes(l.tech));
  if (r === 'factory') return null;
  if (r === 'rework') return !d.pieces?.length ? 'For garments stitched from two or more. Add one in the Stitch tab.' : need ? `${TECHS.find((x) => x.id === need.tech)!.label} is built while the garment is being made, so it needs cut and sew.` : null;
  if (d.pieces?.length) return r === 'pod' ? 'On-demand printers decorate finished garments. They will not cut two apart and sew them together.' : 'Decorators print on finished garments. Have it sewn first by a rework studio, or use cut and sew.';
  const name = (t: Tech) => TECHS.find((x) => x.id === t)!.label;
  if (need) return `${name(need.tech)} is built while the garment is being made, so it needs cut and sew.`;
  if (r === 'shop') return null;
  if (d.photoId) return 'You are using your own garment photo, so there is no on-demand blank to order.';
  if (!b) return blanksFor(d.family).length ? 'Pick a blank in the Garment tab first.' : 'No on-demand blank for this garment in the catalog.';
  const bad = ls.find((l) => !POD[l.tech]); if (bad) return `${name(bad.tech)} is not offered on demand. Use a decorator.`;
  const off = ls.find((l) => !POD[l.tech]!.some((t) => b.techniques.includes(t))); if (off) return `${b.brand} ${b.model} is not set up for ${name(off.tech).toLowerCase()}. Pick another blank or technique.`;
  return null;
}
export const bestRoute = (d: Design): Route => { if (d.pieces?.length) return routeFit(d, 'rework') || d.qty >= 50 ? 'factory' : 'rework'; const p = !routeFit(d, 'pod'), s = !routeFit(d, 'shop'); return p && (d.qty < 24 || !s) ? 'pod' : s ? 'shop' : 'factory'; };

const BLANK: Record<Family, number> = { tee: 4.5, croptee: 5.5, longsleeve: 7, tank: 4.5, polo: 11, jersey: 12, bra: 11, hoodie: 17, ziphoodie: 21, crewneck: 14, jacket: 28, varsity: 48, dress: 16, skirt: 14, pants: 17, leggings: 14, shorts: 13, cap: 5.5, bucket: 6.5, beanie: 4.5, tote: 4, bag: 18, socks: 3 };
export const inches = (l: Layer, d: Design) => l.w / ppi(d, l.side);
function decorate(l: Layer, d: Design, ctx: Ctx): { unit: number; setup: number } {
  const w = inches(l, d), area = Math.min(260, w * w * aspectOf(l, ctx)), k = Math.max(1, l.inks);
  switch (l.tech) {
    case 'print': return { unit: 2.5 + area * 0.035, setup: 0 };
    case 'dtf': return { unit: 2 + area * 0.03, setup: 0 };
    case 'woven': return { unit: 1.2, setup: 60 };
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
/** Finishing touches customers associate with a real brand. Planning costs. */
export const EXTRAS: { id: string; label: string; unit: number; note: string }[] = [
  { id: 'neck', label: 'Printed neck label', unit: 1.5, note: 'Your name inside the collar in place of the maker\'s tag.' },
  { id: 'woven', label: 'Woven label', unit: 1.2, note: 'Sewn at the neck, hem or cuff. Label makers usually start at 100.' },
  { id: 'hang', label: 'Hang tag', unit: 0.4, note: 'Also shows trademark use on the goods.' },
  { id: 'insert', label: 'Thank-you card', unit: 0.3, note: 'Room for a story, a care note or a code for next time.' },
  { id: 'mailer', label: 'Branded mailer', unit: 0.75, note: 'The first thing the customer sees.' }];
/** Extras ticked by hand plus the trims placed on the garment. */
export const extrasOf = (d: Design) => { const on = d.layers.filter((l) => l.tag && !l.hidden).map((l) => l.tag!), has = (id: string) => d.extras?.includes(id) || (id === 'neck' && on.some((t) => t.at === 'neck' && t.how === 'printed')) || (id === 'woven' && on.some((t) => t.at === 'hem' || (t.at === 'neck' && t.how !== 'printed'))); return EXTRAS.filter((x) => has(x.id)); };
const RUN: [string, number][] = [['S', 0.15], ['M', 0.28], ['L', 0.29], ['XL', 0.19], ['2XL', 0.09]];
/** A starting split across sizes that always adds up to the quantity. */
export function sizeRun(d: Pick<Design, 'family' | 'qty'>): [string, number][] | null {
  if (FAMILIES[d.family].group === 'Accessories' || d.qty < 5) return null; const out = RUN.map(([n, k]) => [n, Math.floor(d.qty * k)] as [string, number]); let left = d.qty - out.reduce((t, x) => t + x[1], 0);
  for (const i of [2, 1, 3, 0, 4]) if (left > 0) { out[i][1]++; left--; } return out;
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
    const ps = d.pieces || [], cloth = BLANK[d.family] + ps.reduce((t, p) => t + BLANK[p.family] * (r === 'rework' ? 1 : 0.35), 0), g = d.blankCost ?? cloth * (r === 'factory' ? (q < 100 ? 2.1 : q < 300 ? 1.65 : q < 1000 ? 1.35 : 1.1) : 1);
    lines.push([r === 'factory' ? 'Cut, sew and fabric' : r === 'rework' ? `${ps.length + 1} garments to cut up` : 'Blank garment', g]);
    const sew = !ps.length ? 0 : r === 'rework' ? 24 + 12 * (ps.length - 1) : 3.5 * ps.length; if (sew) lines.push([r === 'rework' ? 'Unpicking and sewing by hand' : 'Extra seams', sew]);
    let u = 0, s = 0; for (const l of ls) { const c = decorate(l, d, ctx); u += c.unit; s += c.setup; }
    if (u) lines.push(['Decoration', u]); if (s) lines.push(['Setup, spread over the run', s / q]);
    if (r === 'factory') lines.push(['Samples and pattern, spread over the run', 900 / q]);
    lines.push(['Freight and handling', (g + u) * (r === 'factory' ? 0.2 : 0.08)]);
  }
  const ex = extrasOf(d); if (ex.length) lines.push(['Branded extras', ex.reduce((t, x) => t + x.unit, 0)]);
  const unit = lines.reduce((a, x) => a + x[1], 0); return { lines, unit, cash: r === 'pod' ? 0 : unit * q };
}
export const TIERS: Record<Brand['tier'], { label: string; margin: number }> = { value: { label: 'Value', margin: 0.5 }, core: { label: 'Core', margin: 0.6 }, premium: { label: 'Premium', margin: 0.68 }, luxury: { label: 'Luxury', margin: 0.76 } };
export const suggestRetail = (unit: number, b: Brand) => Math.max(5, Math.ceil(unit / (1 - TIERS[b.tier].margin)));

export interface Check { level: 'stop' | 'warn' | 'tip'; text: string }
export function review(d: Design, ctx: Ctx): Check[] {
  const out: Check[] = [], ls = shown(d), cloth = hex(d.colors.body), b = blankOf(d), thick = ['fleece', 'twill', 'leather', 'knit'].includes(d.fabric), add = (level: Check['level'], text: string) => out.push({ level, text });
  for (const l of ls) {
    const w = inches(l, d), src = sourceOf(l, ctx), h = w * aspectOf(l, ctx), n = l.name, t = TECHS.find((x) => x.id === l.tech)!;
    if (l.kind === 'image' && src && !['jacquard', 'rhinestone'].includes(l.tech)) { const dpi = Math.round(src.width / w); if (dpi < 100) add('stop', `${n}: only ${dpi} DPI at ${w.toFixed(1)} in wide. It will print blurry. Use a larger file or shrink it.`); else if (dpi < 200) add('warn', `${n}: ${dpi} DPI at this size. Printers ask for 300.`); }
    if (l.tech === 'embroidery') { if (w * h > 60) add('warn', `${n}: ${w.toFixed(1)} x ${h.toFixed(1)} in of solid thread will be stiff and expensive. Try chenille or appliqué at this size.`); if (!thick && w > 4.5) add('warn', `${n}: large embroidery puckers thin fabric. Use heavier cloth or keep it under 4.5 in.`); if (w < 1.2) add('warn', `${n}: under 1.2 in wide, thread detail closes up.`); }
    if (l.kind === 'text' && l.tech === 'embroidery' && h / (l.text!.split('\n').length) < 0.25) add('stop', `${n}: letters are under a quarter inch tall and will not stitch cleanly.`);
    if (['emboss', 'deboss'].includes(l.tech) && d.fabric !== 'fleece') add('warn', `${n}: ${t.label.toLowerCase()} needs heavy fleece to hold its shape.`);
    if (l.tech === 'bleach' && lum(...cloth) > 110) add('warn', `${n}: discharge needs a dark, natural-fiber garment to show.`);
    if (l.tech === 'jacquard' && d.fabric !== 'knit') add('tip', `${n}: jacquard sets the fabric. Switch the fabric to knit to see the real result.`);
    if (l.tech === 'print' && lum(...cloth) < 90) add('tip', `${n}: dark garment, so the printer lays white ink underneath first. That adds cost and a slightly heavier feel.`);
    if (l.tech === 'print' && b && b.techniques.includes('DTFILM') && !b.techniques.includes('DTG')) add('warn', `${n}: this blank is printed with DTF film, not DTG. Switch the technique to DTF to see it the way it will arrive.`);
    if (l.tech === 'print' && ['mesh', 'nylon', 'leather'].includes(d.fabric)) add('warn', `${n}: DTG ink needs cotton to hold. Use DTF on this fabric.`);
    const p = inspect(l, d, ctx), full = !['emboss', 'deboss', 'bleach', 'halftone', 'foil', 'inlay', 'jacquard'].includes(l.tech);
    if (p) {
      if (p.thin > 0.05) add(l.tech === 'embroidery' && p.thin > 0.3 ? 'stop' : 'warn', `${n}: about ${Math.round(p.thin * 100)}% of it is lines finer than ${FINEST[l.tech]} in. ${l.tech === 'embroidery' ? 'A needle cannot stitch those. Thicken them or make it bigger.' : 'They can fill in or drop out. Thicken them or make it bigger.'}`);
      if (full && !d.photoId && l.kind === 'image' && l.look === 'original' && p.lost > 0.12) add('warn', `${n}: ${Math.round(p.lost * 100)}% of the art is close to the cloth color and will disappear. Add an outline or change the garment color.`);
      else if (full && l.kind === 'image' && p.dark > 0.35 && l.tech !== 'embroidery') add('warn', `${n}: a lot of dark detail on dark cloth. It tends to print muddy, so brighten the shadows first.`);
      if ((l.tech === 'dtf' || l.tech === 'screen') && p.soft > 0.12) add('tip', `${n}: it has soft, see-through edges. ${l.tech === 'dtf' ? 'Film prints those as tiny dots.' : 'Screen print needs them turned into halftone dots.'}`);
      else if (l.tech === 'print' && lum(...cloth) < 90 && p.soft > 0.12) add('warn', `${n}: soft, see-through edges show the white base as a milky haze on dark cloth. Use solid edges.`);
      if (p.off > 0.03) add('warn', `${n}: ${Math.round(p.off * 100)}% of it runs past the ${l.zone === 'all' ? 'edge of the garment' : l.zone === 'sleeves' ? 'sleeve seam' : l.zone === 'hood' ? 'hood seam' : 'body seams'} and gets cut off.`);
      if (p.sleeve && !['inlay', 'jacquard'].includes(l.tech)) add('warn', `${n}: crosses the armhole seam. Presses skip at a seam, so expect a gap there.`);
      if (p.pocket) add('warn', `${n}: crosses the pocket seam. Move it above the pocket or fully onto it.`);
      if (p.opening) add('warn', `${n}: crosses the ${shapeOf(d.family, 'front').opens === 'zip' ? 'zip' : 'snaps'}, so it has to be printed in two halves.`);
    }
    const zn = l.zone === 'body' && ['print', 'dtf', 'screen', 'halftone', 'cracked'].includes(l.tech) ? printArea(d, l.side) : null;
    if (zn && (w > zn.wIn + 0.3 || h > zn.hIn + 0.3)) add('warn', `${n}: ${w.toFixed(1)} × ${h.toFixed(1)} in is bigger than the usual ${zn.wIn.toFixed(0)} × ${zn.hIn.toFixed(0)} in print area here.`);
    if (!d.photoId && l.kind === 'text' && l.color && !['emboss', 'deboss', 'bleach', 'halftone', 'foil'].includes(l.tech)) { const c = hex(l.color); if (Math.hypot(c[0] - cloth[0], c[1] - cloth[1], c[2] - cloth[2]) < 60) add('warn', `${n}: nearly the same color as the cloth, so it will be hard to read.`); }
    if (w > 14.5 && !zn && !['inlay', 'jacquard'].includes(l.tech)) add('warn', `${n}: ${w.toFixed(1)} in is wider than a normal 12 to 14 in print area.`);
  }
  if (new Set(ls.map((l) => l.tech)).size > 3) add('warn', 'More than three techniques on one garment. Each is a separate setup and a separate chance of rejects.');
  if (['jersey', 'mesh'].includes(d.fabric) && ls.some((l) => ['chenille', 'rhinestone'].includes(l.tech))) add('warn', 'Heavy trim on light fabric will sag. Move it to fleece or wool.');
  if (ls.some((l) => l.kind === 'text' && l.side === 'front' && inches(l, d) > 7)) add('tip', 'A big name across the chest reads as decoration to the US trademark office. Put the brand on the neck label and hang tag too.');
  const all = [d, ...(d.pieces || [])], fabs = new Set(all.map((x) => x.fabric)), stretchy = ['jersey', 'rib', 'mesh', 'knit', 'fleece'];
  if (d.pieces?.length) {
    if (all.some((x) => stretchy.includes(x.fabric)) && all.some((x) => !stretchy.includes(x.fabric))) add('warn', 'This joins a stretchy fabric to one that does not stretch. The seam will pucker unless the maker eases it in or adds stretch tape.');
    else if (fabs.has('fleece') && (fabs.has('jersey') || fabs.has('mesh'))) add('warn', 'Fleece is much heavier than the fabric beside it and will pull the seam down. Ask for a tape-reinforced seam, or a tee of 6.5 oz or more.');
    add('tip', 'Prewash both garments before they are cut. Different fabrics shrink by different amounts.');
    if (d.seam?.finish === 'raw') add('warn', 'Raw edges keep fraying in the wash. Ask for a stay stitch about a quarter inch in.');
    if (ls.length) add('tip', 'Print or embroider after the seams are sewn if the art crosses a join, so it lines up.');
    if (d.pieces.some((p) => p.kind === 'hood')) add('tip', 'Check the neck size on both garments. A hood sewn to a smaller neckline will gather.');
  }
  if (!ls.length) add('tip', 'Blank for now. Add artwork to see checks for it.');
  return out;
}
export const fabricLine = (d: Design) => blankOf(d)?.material || `${d.fabric}, ${FAMILIES[d.family].oz}`;

/** Starting measurement spec, graded from the drawn sample size. */
export function sizeSpec(d: Design): { sizes: string[]; rows: [string, number[], string][]; real?: boolean } | null {
  const real = d.photoId ? [] : sizesFor(d.blankId); if (real.length) return { real: true, sizes: real.map((r) => r[0]), rows: [[d.family === 'tote' || d.family === 'bag' ? 'Width' : 'Chest width, laid flat', real.map((r) => r[2]), '± 1 in'], [d.family === 'tote' || d.family === 'bag' ? 'Height' : 'Body length', real.map((r) => r[1]), '± 1 in'], ...(real.every((r) => r[3]) ? [['Sleeve length', real.map((r) => r[3]!), '± 1 in'] as [string, number[], string]] : [])] };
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
export const sizeNote = (d: Design) => { const r = rowOf(d); return r ? `Size ${r[0]}: ${r[2]} in ${d.family === 'tote' || d.family === 'bag' ? 'wide' : 'across the chest'}, ${r[1]} in long` : ''; };
