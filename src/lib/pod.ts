// Print on demand: which sites, what file each one wants, and how a design becomes something they can make.
import { FAMILIES, shapeOf } from './garments.ts';
import { hex } from './art.ts';
import { maxArea, aspectOf, printFile, type Ctx } from './render.ts';
import { blankOf, blanksFor, inches } from './craft.ts';
import { ppi, resize, firstSize } from './blanks.ts';
import { artOf, isTrim, tagCanvas } from './kit.ts';
import type { Blank, Brand, Design, Family, Layer, Side, Tech } from './types.ts';

export type SiteId = 'printful' | 'printify' | 'gelato' | 'apliiq';
export interface Site { id: SiteId; name: string; open: string; best: string; watch: string; sheet?: [number, number]; file: string; steps: string[] }
export const SITES: Site[] = [
  { id: 'printful', name: 'Printful', open: 'https://www.printful.com/dashboard', best: 'Best match. The product you picked is from its own catalog, so the colors, sizes and cost here are real.', watch: 'Usually costs more per piece.', sheet: [12, 16], file: '12 × 16 in sheet, 3600 × 4800',
    steps: ['Sign in, then start a new product template.', 'Search for {blank} and pick {color}.', 'Upload the print file to the {side}. It is already full size, so do not stretch it.', 'Save it, add it to your store, and order a sample.'] },
  { id: 'printify', name: 'Printify', open: 'https://printify.com/app/products', best: 'Most choice. Many print shops compete, so you pick the price.', watch: 'Quality changes from shop to shop. Sample the exact one you choose.', sheet: [15, 18], file: '15 × 18 in sheet, 4500 × 5400',
    steps: ['Sign in, then open the catalog.', 'Search for {blank}. Compare print shops by price, rating and location.', 'Pick {color}, then upload the print file to the {side}.', 'Save it, publish to your store, and order a sample.'] },
  { id: 'gelato', name: 'Gelato', open: 'https://dashboard.gelato.com', best: 'Best for selling worldwide. It prints near the customer.', watch: 'Smaller catalog, so your exact garment may not be there.', file: 'Art only, real size at 300 DPI',
    steps: ['Sign in, then create a product.', 'Look for {blank} or the closest match in {color}.', 'Upload the art to the {side} and set it to the width shown here.', 'Add it to your store and order a sample.'] },
  { id: 'apliiq', name: 'Apliiq', open: 'https://www.apliiq.com', best: 'Best for a streetwear brand feel. It sews on your woven labels.', watch: 'Labels start at 100 pieces.', file: 'Art only, real size at 300 DPI',
    steps: ['Sign in, then start a new design.', 'Look for {blank} or the closest match in {color}.', 'Upload the art to the {side} and set it to the width shown here.', 'Add a woven label if you want one, then order a sample.'] },
];
export const siteOf = (id?: string) => SITES.find((s) => s.id === id) || SITES[0];
export const stepsFor = (s: Site, d: Design) => { const b = blankOf(d), c = b?.colors.find(([, h]) => h.toLowerCase() === d.colors.body.toLowerCase()); const sides = [...new Set(artOf(d).map((l) => l.side))].join(' and ') || 'front'; return s.steps.map((t) => t.replace('{blank}', b ? `${b.brand} ${b.model}` : FAMILIES[d.family].label).replace('{color}', c?.[0] || 'your color').replace('{side}', sides)); };

export const PRODUCTS: Family[] = ['tee', 'hoodie', 'crewneck', 'longsleeve', 'ziphoodie', 'tank', 'pants', 'cap', 'beanie', 'tote'];
const PRINT = ['DTG', 'DTFILM', 'DIRECT-TO-FABRIC', 'SUBLIMATION', 'CUT-SEW'], CLEAN = ['DTG', 'DTFILM'];
const can = (b: Blank, t: Tech) => (t === 'embroidery' ? b.techniques.includes('EMBROIDERY') : t === 'dtf' ? b.techniques.includes('DTFILM') : b.techniques.some((x) => PRINT.includes(x)));
export const techsOf = (b?: Blank): Tech[] => (!b ? ['print'] : (['print', 'dtf', 'embroidery'] as Tech[]).filter((t) => can(b, t)));
/** The well-known blank most brands would start with, not simply the cheapest. */
const FIRST: Partial<Record<Family, number>> = { tee: 71, hoodie: 380, crewneck: 145, longsleeve: 356, ziphoodie: 692, tank: 248, pants: 412, cap: 100, beanie: 266 };
const KIDS = /kid|youth|toddler|baby|infant/i;
export function pickBlank(f: Family): Blank | undefined { const all = blanksFor(f).filter((b) => !KIDS.test(b.title) && techsOf(b).length); return all.find((b) => b.id === FIRST[f]) || all.find((b) => b.techniques.some((t) => CLEAN.includes(t))) || all[0]; }
export const podBlanks = (f: Family) => blanksFor(f).filter((b) => !KIDS.test(b.title) && techsOf(b).length);
export function nearest(c: string, list: [string, string][]): string { const a = hex(c); let best = c, bd = 1e9; for (const [, h] of list) { const b = hex(h), q = 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2; if (q < bd) { bd = q; best = h; } } return best; }
/** Puts a design on a stock garment and swaps anything a print site cannot do for the closest thing it can. */
export function onBlank(d: Design, b: Blank | undefined): Design {
  const c = b?.colors.length ? nearest(d.colors.body, b.colors) : d.colors.body, ok = techsOf(b);
  const n = resize({ ...d, photoId: undefined }, { blankId: b?.id, blankCost: undefined, size: d.size && firstSize(b) }); d = n;
  return { ...d, pieces: undefined, wash: 'none', colors: { body: c, sleeve: c, trim: c }, layers: d.layers.map((l) => (isTrim(l) ? l : { ...l, tech: ok.includes(l.tech) ? l.tech : ok[0], ...(ok.includes(l.tech) ? {} : { inks: Math.max(l.inks, 4) }) })) };
}
/** What changes when a design moves over, in plain words. */
export function lost(d: Design): string[] { const out: string[] = [], ls = artOf(d).filter((l) => !['print', 'dtf', 'embroidery'].includes(l.tech)); if (d.pieces?.length) out.push('stitched-on pieces'); if (ls.length) out.push('special techniques such as ' + [...new Set(ls.map((l) => l.tech))].join(' and ')); if (d.wash !== 'none') out.push('the wash finish'); if (d.colors.sleeve !== d.colors.body || d.colors.trim !== d.colors.body) out.push('contrast sleeves and trim'); return out; }

export interface Slot { x: number; y: number; w: number; h: number }
/** Where art sits on a print sheet, in inches. Sheets start about 3 in below the shoulder point. */
export function slot(l: Pick<Layer, 'x' | 'y' | 'w' | 'side'>, d: Pick<Design, 'family' | 'blankId' | 'size' | 'photoId'>, aspect: number, sheet: [number, number]): Slot {
  const sh = shapeOf(d.family, l.side), pi = ppi(d, l.side); let w = l.w / pi, h = w * aspect; const k = Math.min(1, sheet[0] / w, sheet[1] / h); w *= k; h *= k;
  const x = sheet[0] / 2 + (l.x - 500) / pi - w / 2, y = (l.y - (sh.top?.y ?? 0)) / pi - 3 - h / 2;
  return { x: Math.min(sheet[0] - w, Math.max(0, x)), y: Math.min(sheet[1] - h, Math.max(0, y)), w, h };
}
export interface PodFile { id: string; label: string; make: () => HTMLCanvasElement }
const TOPS: Family[] = ['tee', 'croptee', 'longsleeve', 'tank', 'jersey', 'hoodie', 'ziphoodie', 'crewneck'];
const turned = (src: HTMLCanvasElement, rot: number) => { if (!rot) return src; const a = (rot * Math.PI) / 180, s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a)), o = document.createElement('canvas'); o.width = Math.ceil(src.width * c + src.height * s); o.height = Math.ceil(src.width * s + src.height * c); const g = o.getContext('2d')!; g.translate(o.width / 2, o.height / 2); g.rotate(a); g.drawImage(src, -src.width / 2, -src.height / 2); return o; };
/** Draws art at its real place on a print sheet measured in inches. */
export function sheetOf(d: Design, a: Layer[], sheet: [number, number], ctx: Ctx): HTMLCanvasElement {
  const c = document.createElement('canvas'), k = Math.min(300, 6000 / Math.max(...sheet), Math.sqrt(maxArea() / (sheet[0] * sheet[1]))); c.dataset.dpi = String(k); c.width = Math.round(sheet[0] * k); c.height = Math.round(sheet[1] * k); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
  for (const l of a) { const p = printFile(l, d, ctx); if (!p) throw new Error('artwork is still loading'); const q = slot(l, d, aspectOf(l, ctx), sheet); g.save(); g.translate((q.x + q.w / 2) * k, (q.y + q.h / 2) * k); g.rotate((l.rot * Math.PI) / 180); g.drawImage(p.canvas, (-q.w / 2) * k, (-q.h / 2) * k, q.w * k, q.h * k); g.restore(); } return c;
}
/** Why the server cannot send this one by itself, or null when it can. */
export function noDirect(d: Design): string | null { const ls = artOf(d), b = blankOf(d); if (!ls.length) return 'Add art first.'; if (!TOPS.includes(d.family)) return 'Direct sending covers shirts, tanks and hoodies so far.'; if (!b?.techniques.some((t) => CLEAN.includes(t))) return 'This garment cannot be printed on directly.'; if (ls.some((l) => l.tech === 'embroidery')) return 'Embroidery needs thread colors picked on Printful.'; if (ls.some((l) => l.zone === 'sleeves' || l.zone === 'hood')) return 'Sleeve and hood art has to be placed on Printful.'; return null; }
/** One file per printed side, plus one per embroidery or sleeve piece. */
export function podFiles(d: Design, s: Site, ctx: Ctx): PodFile[] {
  const ls = artOf(d), sheet = TOPS.includes(d.family) ? s.sheet : undefined, whole = (l: Layer) => !!sheet && l.tech !== 'embroidery' && l.zone !== 'sleeves' && l.zone !== 'hood', out: PodFile[] = [];
  const get = (l: Layer) => { const p = printFile(l, d, ctx); if (!p) throw new Error('artwork is still loading'); return p.canvas; };
  if (sheet) for (const side of ['front', 'back'] as Side[]) { const a = ls.filter((l) => l.side === side && whole(l)); if (a.length) out.push({ id: side, label: `${side === 'front' ? 'Front' : 'Back'} print file`, make: () => sheetOf(d, a, sheet, ctx) }); }
  for (const l of ls.filter((x) => !whole(x))) out.push({ id: l.id, label: `${l.name}, ${inches(l, d).toFixed(1)} in wide`, make: () => turned(get(l), l.zone === 'sleeves' ? 0 : l.rot) });
  for (const l of d.layers.filter((x) => isTrim(x) && !x.hidden)) out.push({ id: l.id, label: `${l.name}, ${inches(l, d).toFixed(1)} in wide`, make: () => { const c = tagCanvas(l.tag!, ctx.art, Math.round(l.tag!.w * 300)); if (!c) throw new Error('artwork is still loading'); return c; } });
  return out;
}
/** Listing words built only from facts in the design. */
export function listing(d: Design, b: Brand) {
  const k = blankOf(d), f = FAMILIES[d.family].label, sizes = k?.sizes || [], emb = d.layers.some((l) => !l.hidden && l.tech === 'embroidery');
  return { title: `${d.name} | ${b.name}`, text: [`${d.name} by ${b.name}.`, d.dream ? `Artwork: ${d.dream.replace(/[.\s]+$/, '')}.` : '', `${f}, ${emb ? 'embroidered' : 'printed'} when you order it.`, k?.material ? `${k.material}.` : '', sizes.length > 1 ? `Sizes ${sizes[0]} to ${sizes.at(-1)}.` : ''].filter(Boolean).join('\n'), tags: [...new Set([b.name, f, emb ? 'embroidered' : 'graphic', ...d.name.split(/\s+/).filter((w) => w.length > 3)].map((x) => x.toLowerCase()))].slice(0, 12).join(', ') };
}
export const httpsLink = (u?: string) => { try { const x = new URL(u || ''); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

// ---------- tools ----------
export type Kit = [string, [string, string][]][];
const HAND: [Tech[], string, [string, string][]][] = [
  [['print', 'halftone', 'cracked'], 'For printed art', [['DTF transfers', 'Order your print file as ready-to-press sheets.'], ['Heat press', 'A home iron rarely gives even heat and pressure.'], ['Parchment or a press cloth', 'Protects the print on the second press.']]],
  [['screen', 'puff'], 'For screen printing', [['Screen, one per color', 'Mesh around 110 to 160 for most shirt inks.'], ['Emulsion and a lamp', 'Burns your art into the screen.'], ['Squeegee and ink', 'Use puff ink for the raised look.'], ['Heat press or flash dryer', 'Ink has to cure or it washes out.']]],
  [['embroidery'], 'For embroidery', [['Hoop and embroidery needles', 'Keeps the cloth flat while you stitch.'], ['Cutaway stabilizer', 'Goes behind the cloth so it does not pucker.'], ['Embroidery thread', 'Match it to the colors in the art.'], ['Small curved scissors', 'For trimming thread ends.']]],
  [['chenille', 'applique', 'patch', 'inlay', 'jacquard'], 'For patches and panels', [['Fusible web', 'Holds each shape in place before you sew.'], ['Felt or twill', 'The base for letters and patches.'], ['Small sharp scissors', 'For clean curves.'], ['Zigzag or satin stitch', 'Covers the cut edge.']]],
  [['bleach'], 'For discharge', [['Discharge paste or a bleach pen', 'Test inside a hem first. It only works on some dyes.'], ['Gloves and open windows', 'The fumes are strong. Never mix with other cleaners.']]],
  [['foil', 'rhinestone'], 'For foil and stones', [['Heat transfer foil or hotfix stones', 'Both use heat-set glue.'], ['Heat press', 'Check the maker\'s heat and time.']]],
  [['emboss', 'deboss'], 'For embossing', [['A shop with a mold press', 'This one does not work at home.']]],
];
const SEW: [string, string][] = [['Sewing machine with a zigzag stitch', 'A straight stitch snaps when knit cloth stretches. A serger is a nice extra.'], ['Ballpoint or stretch needles', 'The round tip slides between knit threads instead of cutting them.'], ['Polyester thread', 'It has some give and holds up in the wash.'], ['Seam ripper', 'Opens the old seams so you keep the full panel.'], ['Fabric scissors, or a rotary cutter and mat', 'Keep them off paper so they stay sharp.'], ['Clips or pins', 'Clips hold thick fleece better.'], ['Tailor\'s chalk, ruler and soft tape measure', 'Mark the cut line on both garments before you cut.'], ['Walking foot', 'Feeds thick and thin layers at the same speed.'], ['Knit stay tape', 'Stops shoulders and long seams from stretching out.'], ['Iron', 'Press each seam before sewing across it.']];
/** Everything needed to make this design by hand. */
export function kitFor(d: Design): Kit { const used = new Set(artOf(d).map((l) => l.tech)), out: Kit = []; if (d.pieces?.length || used.has('inlay')) out.push(['Sewing kit', SEW]); for (const [t, n, items] of HAND) if (t.some((x) => used.has(x))) out.push([n, items]); if (!out.length) out.push(['To start', [['Soft tape measure', 'Check the garment against your size chart.']]]); return out; }
export const FINISH: [string, string][] = [['Soft tape measure', 'Check your sample against the size chart.'], ['Hang tags and a tagging gun', 'Only if you ship orders yourself. Use a fine needle on knits.'], ['Lint roller and good window light', 'For your own product photos.']];
