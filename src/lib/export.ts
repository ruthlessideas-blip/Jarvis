import { FAMILIES, shapeOf, SPOT_LABELS } from './garments.ts';
import { palette, TECHS } from './art.ts';
import { aspectOf, printFile, render, type Ctx } from './render.ts';
import { blankOf, costOf, fabricLine, inches, review, ROUTES, sizeSpec, type Route } from './craft.ts';
import { inchFmt } from './units.ts';
export { inchFmt };
import type { Brand, Design, Layer } from './types.ts';

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'file';
/** Resolves true when the file was handed to the viewer. */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  const use = (window as any).claude?.use;
  if (use) { const d = await use('downloads'); if (!d) throw new Error('Downloads are not available in this view.'); try { await d.save({ filename, data }); return true; } catch (e) { const m = String((e as any)?.code || (e as Error)?.message || ''); if (/declin|cancel|abort|denied/i.test(m)) return false; throw e; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
export const blobOf = (c: HTMLCanvasElement, type = 'image/png', q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Image too large for this browser'))), type, q));
/** Writes the print resolution into the PNG so print software opens it at real size. */
export async function pngAt300(c: HTMLCanvasElement): Promise<Blob> {
  const b = new Uint8Array(await (await blobOf(c)).arrayBuffer()), p = new Uint8Array(21), v = new DataView(p.buffer);
  v.setUint32(0, 9); p.set([112, 72, 89, 115], 4); v.setUint32(8, 11811); v.setUint32(12, 11811); p[16] = 1;
  let crc = ~0; for (const x of p.subarray(4, 17)) { crc ^= x; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); } v.setUint32(17, ~crc >>> 0);
  return new Blob([b.subarray(0, 33), p, b.subarray(33)], { type: 'image/png' });
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const near = (l: Layer, d: Design) => { const s = shapeOf(d.family, l.side).spots; let best = '', bd = 1e9; for (const [k, v] of Object.entries(s)) if (v.side === l.side) { const q = Math.hypot(v.x - l.x, v.y - l.y); if (q < bd) { bd = q; best = k; } } return bd < 40 ? SPOT_LABELS[best] : 'Custom'; };

/** Horizontal offset from the center line, and the drop from the top of the garment to the top of the art. */
export function where(l: Layer, d: Design): string {
  const sh = shapeOf(d.family, l.side), off = (l.x - 500) / sh.perInch, out = [Math.abs(off) < 0.07 ? 'Centered' : `${inchFmt(Math.abs(off))} from center, wearer's ${off > 0 === (l.side === 'front') ? 'left' : 'right'}`];
  if (!d.photoId && sh.top && l.zone !== 'sleeves' && l.zone !== 'hood') out.push(`${inchFmt((l.y - sh.top.y) / sh.perInch)} below the ${sh.top.name} to the middle of the art`);
  return out.join('<br>');
}
export function techPack(d: Design, b: Brand, ctx: Ctx, route: Route): string {
  const shot = (s: 'front' | 'back') => { const c = document.createElement('canvas'); render(c, d, s, ctx, { scale: 1.2, bg: '#ffffff' }); return c.toDataURL('image/jpeg', 0.88); };
  const spec = sizeSpec(d), cost = costOf(d, route, ctx), bk = blankOf(d), ls = d.layers.filter((l) => !l.hidden), checks = review(d, ctx);
  const art = ls.map((l) => {
    const p = printFile(l, d, ctx); let sw = l.kind === 'text' ? [l.color!] : [], pic = '';
    if (p) { const c = document.createElement('canvas'), k = 260 / p.canvas.width; c.width = 260; c.height = Math.max(1, p.canvas.height * k); const g = c.getContext('2d')!; g.drawImage(p.canvas, 0, 0, c.width, c.height); if (l.kind === 'image') sw = palette(g.getImageData(0, 0, c.width, c.height).data, l.inks).map((x) => '#' + x.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')); pic = c.toDataURL('image/png'); }
    const w = inches(l, d), t = TECHS.find((x) => x.id === l.tech)!;
    return `<tr><td><img src="${pic}" alt="" style="max-width:120px;max-height:90px;background:#ddd"></td><td><b>${esc(l.name)}</b><br>${l.side}, ${near(l, d).toLowerCase()}</td><td>${t.label}<br><small>${t.note}</small></td><td>${inchFmt(w)} wide<br>${inchFmt(w * aspectOf(l, ctx))} high${l.rot ? `<br>${Math.round(l.rot)}° turn` : ''}</td><td>${where(l, d)}</td><td>${l.tech === 'print' ? 'Full color' : (['halftone', 'foil'].includes(l.tech) ? [l.border] : sw).map((c) => `<span style="background:${esc(c)}"></span>${esc(c)}`).join('<br>')}${['chenille', 'applique', 'patch'].includes(l.tech) ? `<br>Edge <span style="background:${esc(l.border)}"></span>${esc(l.border)}` : ''}</td></tr>`;
  }).join('');
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>${esc(d.name)} tech pack</title><style>body{font:14px/1.5 Archivo,Arial,sans-serif;max-width:1040px;margin:32px auto;padding:0 20px;color:#111;background:#fff}h1{font-size:34px;line-height:1.05;margin:0}h2{margin:34px 0 8px;font-size:19px}table{border-collapse:collapse;width:100%}td,th{border-top:1px solid #bbb;padding:8px 10px 8px 0;text-align:left;vertical-align:top}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.two img{width:100%}span{display:inline-block;width:13px;height:13px;border:1px solid #999;margin-right:6px;vertical-align:-2px}small{color:#555}@media print{h2{break-after:avoid}tr{break-inside:avoid}}</style>
<h1>${esc(d.name)}</h1><p>${esc(b.name)}. ${FAMILIES[d.family].label}. ${new Date().toLocaleDateString()}. Status: ${d.status}.</p>
<div class="two"><img src="${shot('front')}" alt="Front"><img src="${shot('back')}" alt="Back"></div>
<h2>Materials</h2><table><tr><th>Garment</th><td>${bk ? esc(`${bk.brand} ${bk.model}, ${bk.title}`) : 'Custom made, no stock blank chosen'}</td></tr><tr><th>Fabric</th><td>${esc(fabricLine(d))}${d.wash !== 'none' ? `, ${d.wash} finish` : ''}</td></tr><tr><th>Colors</th><td>Body <span style="background:${esc(d.colors.body)}"></span>${esc(d.colors.body)} &nbsp; Sleeve or panel <span style="background:${esc(d.colors.sleeve)}"></span>${esc(d.colors.sleeve)} &nbsp; Trim <span style="background:${esc(d.colors.trim)}"></span>${esc(d.colors.trim)}<br><small>Screen values. Confirm against Pantone TCX swatches before sampling.</small></td></tr></table>
<h2>Artwork</h2><table><tr><th>Art</th><th>Placement</th><th>Technique</th><th>Size</th><th>Position</th><th>Colors</th></tr>${art || '<tr><td>None</td></tr>'}</table>
${spec ? `<h2>Measurements, inches</h2><p><small>Starting spec from the drawn sample. Your factory should confirm it against a fit sample.</small></p><table><tr><th>Point</th>${spec.sizes.map((s) => `<th>${s}</th>`).join('')}<th>Tolerance</th></tr>${spec.rows.map(([n, v, t]) => `<tr><td>${n}</td>${v.map((x) => `<td>${Math.round(x * 4) / 4}</td>`).join('')}<td>${t}</td></tr>`).join('')}</table>` : ''}
<h2>Production</h2><table><tr><th>Route</th><td>${ROUTES[route].label}</td></tr><tr><th>Quantity</th><td>${d.qty}</td></tr><tr><th>Target cost</th><td>$${cost.unit.toFixed(2)} each <small>(planning figure, not a quote)</small></td></tr><tr><th>Retail</th><td>$${d.retail.toFixed(2)}</td></tr></table>
<h2>US label checklist</h2><ul><li>Fiber content by generic name and percentage, in order of weight</li><li>Country of origin, inside center of the neck on garments with a neck</li><li>Maker's name or RN</li><li>Care instructions that match the fabric and the decoration</li><li>Brand on the neck label and hang tag, which also supports a trademark filing</li></ul>
${checks.length ? `<h2>Open points</h2><ul>${checks.map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}</html>`;
}
