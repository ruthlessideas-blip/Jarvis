import { FAMILIES, shapeOf, spotName } from './garments.ts';
import { hex, lum, palette, TECHS } from './art.ts';
import { kindOf } from './stitch.ts';
import { aspectOf, frameOf, printFile, render, type Ctx } from './render.ts';
import { blankOf, costOf, EXTRAS, fabricLine, inches, review, ROUTES, sizeRun, sizeSpec, type Route } from './craft.ts';
import { inchFmt } from './units.ts';
export { inchFmt };
import { gap, gapText, ppi } from './blanks.ts';
import { artOf } from './kit.ts';
import { mainSide } from './render.ts';
import type { Brand, Design, Layer } from './types.ts';

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'file';
/** Resolves true when the file was handed to the viewer. */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  const use = (window as any).claude?.use;
  if (use) { const d = await use('downloads'); if (!d) throw new Error('Downloads are not available in this view.'); try { await d.save({ filename, data }); return true; } catch (e) { const m = String((e as any)?.code || (e as Error)?.message || ''); if (/declin|cancel|abort|denied/i.test(m)) return false; throw e; } }
  // Phones hand the file to the share sheet, so a picture can go straight to Photos.
  const file = new File([data], filename, { type: data.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) try { await navigator.share({ files: [file] }); return true; } catch (e) { if ((e as Error).name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
export const blobOf = (c: HTMLCanvasElement, type = 'image/png', q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Image too large for this browser'))), type, q));
/** Writes the print resolution into the PNG so print software opens it at real size. */
export async function pngAt300(c: HTMLCanvasElement): Promise<Blob> {
  const b = new Uint8Array(await (await blobOf(c)).arrayBuffer()), p = new Uint8Array(21), v = new DataView(p.buffer);
  v.setUint32(0, 9); p.set([112, 72, 89, 115], 4); const m = Math.round((Number(c.dataset.dpi) || 300) / 0.0254); v.setUint32(8, m); v.setUint32(12, m); p[16] = 1;
  let crc = ~0; for (const x of p.subarray(4, 17)) { crc ^= x; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); } v.setUint32(17, ~crc >>> 0);
  return new Blob([b.subarray(0, 33), p, b.subarray(33)], { type: 'image/png' });
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const near = (l: Layer, d: Design) => { const s = shapeOf(d.family, l.side).spots; let best = '', bd = 1e9; for (const [k, v] of Object.entries(s)) if (v.side === l.side) { const q = Math.hypot(v.x - l.x, v.y - l.y); if (q < bd) { bd = q; best = k; } } return bd < 40 ? spotName(d.family, best) : 'Custom'; };

/** Horizontal offset from the center line, and the drop from the top of the garment to the top of the art. */
export function where(l: Layer, d: Design, ctx?: Ctx): string {
  const sh = shapeOf(d.family, l.side), pi = ppi(d, l.side), off = (l.x - 500) / pi, g = ctx && gap(l, d, aspectOf(l, ctx)), out = [Math.abs(off) < 0.07 ? 'Centered' : `${inchFmt(Math.abs(off))} from center, wearer's ${off > 0 === (l.side === 'front') ? 'left' : 'right'}`];
  if (!d.photoId && sh.top && l.zone !== 'sleeves' && l.zone !== 'hood') out.push(`${inchFmt((l.y - sh.top.y) / pi)} below the ${sh.top.name} to the middle of the art`); if (g) out.unshift(gapText(g));
  return out.join('<br>');
}
export const SOCIAL: [string, number, number][] = [['Square', 1080, 1080], ['Portrait', 1080, 1350], ['Story', 1080, 1920], ['Banner', 1600, 900]];
/** A ready-to-post picture: the product, its name, price and brand. */
export function shareImage(d: Design, b: Brand, ctx: Ctx, w: number, h: number): HTMLCanvasElement {
  const p = document.createElement('canvas'), c = document.createElement('canvas'), side = mainSide(d); if (!render(p, d, side, ctx, { scale: 2 })) throw new Error('the picture could not be drawn');
  c.width = w; c.height = h; const g = c.getContext('2d')!, bg = b.colors[0], ink = lum(...hex(bg)) > 140 ? '#111' : '#fff', wide = w > h, foot = wide ? 0 : Math.round(w * 0.2), pw = wide ? Math.round(w * 0.58) : w, ph = h - foot, person = frameOf(d, side).person;
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.save(); g.beginPath(); g.rect(0, 0, pw, ph); g.clip();
  const k = (person ? Math.max : Math.min)(pw / p.width, ph / p.height); g.drawImage(p, (pw - p.width * k) / 2, person ? 0 : (ph - p.height * k) / 2, p.width * k, p.height * k); g.restore();
  const m = Math.round(Math.min(w, h) * 0.05), x = wide ? pw + m : m, room = w - x - m, fit = (t: string, f: string, s: number, max: number) => { let z = s; do { g.font = `${f.replace('$', String(z))}`; z -= 2; } while (g.measureText(t).width > max && z > 14); };
  g.fillStyle = ink; g.textBaseline = 'alphabetic'; const price = `$${d.retail % 1 ? d.retail.toFixed(2) : d.retail}`;
  if (wide) { fit(b.name, `400 $px "${b.font}", Archivo, sans-serif`, 92, room); g.fillText(b.name, x, h * 0.42); fit(d.name, '700 $px Archivo, Arial, sans-serif', 46, room); g.fillText(d.name, x, h * 0.42 + 74); g.fillText(price, x, h * 0.42 + 134); }
  else { const y = h - foot; fit(b.name, `400 $px "${b.font}", Archivo, sans-serif`, 74, room - 190); g.fillText(b.name, x, y + foot * 0.47); fit(d.name, '600 $px Archivo, Arial, sans-serif', 38, room - 190); g.fillText(d.name, x, y + foot * 0.76); g.textAlign = 'right'; g.font = '700 56px Archivo, Arial, sans-serif'; g.fillText(price, w - m, y + foot * 0.6); g.textAlign = 'left'; }
  return c;
}
const page = (title: string, css: string, body: string) => `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font:15px/1.5 Archivo,Arial,sans-serif;max-width:1100px;margin:32px auto;padding:0 20px;color:#111;background:#fff}h1{font-size:36px;line-height:1.05;margin:0 0 6px}h2{font-size:18px;margin:10px 0 2px}p{margin:0}small{color:#555}${css}</style>${body}</html>`;
const sizesOf = (d: Design) => blankOf(d)?.sizes || (FAMILIES[d.family].group === 'Accessories' ? ['One size'] : ['S', 'M', 'L', 'XL', '2XL']);
/** Wholesale line sheet: what a shop buyer needs to place an order. */
export function lineSheet(ds: Design[], b: Brand, o: { off: number; min: number }): string {
  return page(`${b.name} line sheet`, '.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:28px 22px;margin-top:26px}.g img{width:100%;aspect-ratio:400/440;object-fit:cover}.sw span{display:inline-block;width:14px;height:14px;border:1px solid #999;margin-right:4px}b.t{background:#111;color:#fff;padding:1px 7px;font-size:12px}article{break-inside:avoid}',
    `<h1>${esc(b.name)}</h1><p>${esc(b.tagline)}</p><p>Wholesale line sheet, ${new Date().toLocaleDateString()}. Minimum ${o.min} pieces per style.</p><div class="g">${ds.map((d) => `<article><img src="${d.thumb || ''}" alt="" style="background:${esc(b.colors[0])}">${d.badge ? `<b class="t">${esc(d.badge)}</b>` : ''}<h2>${esc(d.name)}</h2><p><small>${esc([d, ...(d.pieces || [])].map((x) => FAMILIES[x.family].label).join(' + '))}. ${esc(fabricLine(d))}</small></p><p>Wholesale <b>$${(d.retail * (1 - o.off)).toFixed(2)}</b>, retail $${d.retail.toFixed(2)}</p><p><small>${sizesOf(d).join(', ')}</small></p><p class="sw">${[...new Set([...Object.values(d.colors), ...(d.pieces || []).flatMap((p) => Object.values(p.colors))])].map((c) => `<span style="background:${esc(c)}"></span>`).join('')}</p></article>`).join('')}</div>`);
}
/** Product import file for a Shopify store. Everything arrives as a draft. */
export function shopifyCsv(ds: Design[], b: Brand, ctx: Ctx, route: (d: Design) => Route): string {
  const q = (v: unknown) => { let s = String(v ?? ''); if (/^[=+@\-\t]/.test(s) && !/^-?\d/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const seen = new Map<string, number>(), rows = [['Handle', 'Title', 'Body (HTML)', 'Vendor', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Inventory Policy', 'Variant Fulfillment Service', 'Variant Price', 'Variant Requires Shipping', 'Variant Taxable', 'Cost per item', 'Status']];
  for (const d of ds) { let id = slug(d.name); const n = (seen.get(id) || 0) + 1; seen.set(id, n); if (n > 1) id += `-${n}`; const cost = costOf(d, route(d), ctx).unit.toFixed(2);
    sizesOf(d).forEach((s, i) => rows.push([id, ...(i ? ['', '', '', '', '', ''] : [d.name, `<p>${esc(FAMILIES[d.family].label)}. ${esc(fabricLine(d))}.</p>`, b.name, FAMILIES[d.family].label, d.badge || '', 'FALSE']), i ? '' : 'Size', s, `${id}-${slug(s)}`.toUpperCase(), 'deny', 'manual', d.retail.toFixed(2), 'TRUE', 'TRUE', cost, i ? '' : 'draft'])); }
  return rows.map((r) => r.map(q).join(',')).join('\r\n');
}
export function techPack(d: Design, b: Brand, ctx: Ctx, route: Route): string {
  const shot = (s: 'front' | 'back', flat = true) => { const c = document.createElement('canvas'); render(c, flat ? { ...d, model: 'flat' } : d, s, ctx, { scale: 1.2, bg: '#ffffff' }); return c.toDataURL('image/jpeg', 0.88); };
  const spec = sizeSpec(d), cost = costOf(d, route, ctx), bk = blankOf(d), ls = artOf(d), checks = review(d, ctx);
  const art = ls.map((l) => {
    const p = printFile(l, d, ctx); let sw = l.kind === 'text' ? [l.color!] : [], pic = '';
    if (p) { const c = document.createElement('canvas'), k = 260 / p.canvas.width; c.width = 260; c.height = Math.max(1, p.canvas.height * k); const g = c.getContext('2d')!; g.drawImage(p.canvas, 0, 0, c.width, c.height); if (l.kind === 'image') sw = palette(g.getImageData(0, 0, c.width, c.height).data, l.inks).map((x) => '#' + x.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')); pic = c.toDataURL('image/png'); }
    const w = inches(l, d), t = TECHS.find((x) => x.id === l.tech)!;
    return `<tr><td><img src="${pic}" alt="" style="max-width:120px;max-height:90px;background:#ddd"></td><td><b>${esc(l.name)}</b><br>${l.side}, ${near(l, d).toLowerCase()}</td><td>${t.label}<br><small>${t.note}</small></td><td>${inchFmt(w)} wide<br>${inchFmt(w * aspectOf(l, ctx))} high${l.rot ? `<br>${Math.round(l.rot)}° turn` : ''}</td><td>${where(l, d, ctx)}</td><td>${l.tech === 'print' ? 'Full color' : (['halftone', 'foil'].includes(l.tech) ? [l.border] : sw).map((c) => `<span style="background:${esc(c)}"></span>${esc(c)}`).join('<br>')}${['chenille', 'applique', 'patch'].includes(l.tech) ? `<br>Edge <span style="background:${esc(l.border)}"></span>${esc(l.border)}` : ''}</td></tr>`;
  }).join('');
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>${esc(d.name)} tech pack</title><style>body{font:14px/1.5 Archivo,Arial,sans-serif;max-width:1040px;margin:32px auto;padding:0 20px;color:#111;background:#fff}h1{font-size:34px;line-height:1.05;margin:0}h2{margin:34px 0 8px;font-size:19px}table{border-collapse:collapse;width:100%}td,th{border-top:1px solid #bbb;padding:8px 10px 8px 0;text-align:left;vertical-align:top}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.two img{width:100%}span{display:inline-block;width:13px;height:13px;border:1px solid #999;margin-right:6px;vertical-align:-2px}small{color:#555}@media print{h2{break-after:avoid}tr{break-inside:avoid}}</style>
<h1>${esc(d.name)}</h1><p>${esc(b.name)}. ${FAMILIES[d.family].label}. ${new Date().toLocaleDateString()}. Status: ${d.status}.</p>
<div class="two"><img src="${shot('front')}" alt="Front"><img src="${shot('back')}" alt="Back"></div>${!d.photoId && frameOf(d, 'front').person ? `<p><img src="${shot('front', false)}" alt="On a person" style="max-width:520px;width:100%;margin-top:12px"><br><small>On a person, for feel. Build from the pattern views above.</small></p>` : ''}
<h2>Materials</h2><table><tr><th>Garment</th><td>${bk ? esc(`${bk.brand} ${bk.model}, ${bk.title}`) : 'Custom made, no stock blank chosen'}</td></tr><tr><th>Fabric</th><td>${esc(fabricLine(d))}${d.wash !== 'none' ? `, ${d.wash} finish` : ''}</td></tr><tr><th>Colors</th><td>Body <span style="background:${esc(d.colors.body)}"></span>${esc(d.colors.body)} &nbsp; Sleeve or panel <span style="background:${esc(d.colors.sleeve)}"></span>${esc(d.colors.sleeve)} &nbsp; Trim <span style="background:${esc(d.colors.trim)}"></span>${esc(d.colors.trim)}<br><small>Screen values. Confirm against Pantone TCX swatches before sampling.</small></td></tr></table>
${d.pieces?.length ? `<h2>Stitched pieces</h2><table><tr><th>Piece</th><th>Where, seen from the front</th><th>Seam</th><th>Fabric</th><th>Colors</th></tr>${[{ ...d, kind: null, pos: 0, angle: 0 }, ...d.pieces].map((p, i) => `<tr><td>${i ? '' : 'Main: '}${FAMILIES[p.family].label}</td><td>${p.kind ? kindOf(p.kind).label : 'Everything not listed below'}</td><td>${p.kind && kindOf(p.kind).angle != null ? `${Math.round(p.angle)}° from upright, moved ${Math.round(p.pos * 100)}% off center` : p.kind && kindOf(p.kind).pos ? `Panels ${inchFmt((p.pos * shapeOf(d.family, 'front').fit.bw * (p.kind === 'center' ? 2 : 1)) / shapeOf(d.family, 'front').perInch)} wide` : p.kind ? 'Existing seam line' : ''}</td><td>${p.fabric}${p.wash !== 'none' ? `, ${p.wash}` : ''}</td><td>${Object.entries(p.colors).map(([k, c]) => `${k} <span style="background:${esc(c)}"></span>${esc(c)}`).join('<br>')}</td></tr>`).join('')}</table><p>Seam finish: ${d.seam?.finish || 'flatlock'}, thread ${esc(d.seam?.thread || '#f4f1ea')}. Prewash all garments before cutting.</p>` : ''}
<h2>Artwork</h2><table><tr><th>Art</th><th>Placement</th><th>Technique</th><th>Size</th><th>Position</th><th>Colors</th></tr>${art || '<tr><td>None</td></tr>'}</table>
${spec ? `<h2>Measurements, inches</h2><p><small>Starting spec from the drawn sample. Your factory should confirm it against a fit sample.</small></p><table><tr><th>Point</th>${spec.sizes.map((s) => `<th>${s}</th>`).join('')}<th>Tolerance</th></tr>${spec.rows.map(([n, v, t]) => `<tr><td>${n}</td>${v.map((x) => `<td>${Math.round(x * 4) / 4}</td>`).join('')}<td>${t}</td></tr>`).join('')}</table>` : ''}
<h2>Production</h2><table><tr><th>Route</th><td>${ROUTES[route].label}</td></tr><tr><th>Quantity</th><td>${d.qty}</td></tr><tr><th>Target cost</th><td>$${cost.unit.toFixed(2)} each <small>(planning figure, not a quote)</small></td></tr><tr><th>Retail</th><td>$${d.retail.toFixed(2)}</td></tr></table>
${sizeRun(d) || d.extras?.length ? `<table>${sizeRun(d) ? `<tr><th>Size split</th><td>${sizeRun(d)!.map(([n, q]) => `${n} ${q}`).join(', ')} <small>(starting point, adjust to your own sales)</small></td></tr>` : ''}${d.extras?.length ? `<tr><th>Branded extras</th><td>${EXTRAS.filter((x) => d.extras!.includes(x.id)).map((x) => x.label).join(', ')}</td></tr>` : ''}</table>` : ''}
<h2>US label checklist</h2><ul><li>Fiber content by generic name and percentage, in order of weight</li><li>Country of origin, inside center of the neck on garments with a neck</li><li>Maker's name or RN</li><li>Care instructions that match the fabric and the decoration</li><li>Brand on the neck label and hang tag, which also supports a trademark filing</li></ul>
${checks.length ? `<h2>Open points</h2><ul>${checks.map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}</html>`;
}
