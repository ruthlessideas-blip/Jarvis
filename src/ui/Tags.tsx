import { useEffect, useRef, useState } from 'react';
import { applyKit, fits, startTag, TAGS, tagCanvas, tagOf } from '../lib/kit.ts';
import { pantone } from '../lib/pantone.ts';
import { sourceOf, type Ctx } from '../lib/render.ts';
import { addArt, art, edit, save, uid } from '../lib/store.ts';
import type { Brand, Design, Layer, Tag, TagAt } from '../lib/types.ts';
import { Field, FONTS, on, Range, Swatches } from './bits.tsx';

/** A trim drawn flat, kept in step with its settings. */
export function TagPic({ t, ctx, w = 420 }: { t: Tag; ctx: Ctx; w?: number }) {
  const c = useRef<HTMLCanvasElement>(null), [n, setN] = useState(0);
  useEffect(() => { const r = () => setN((x) => x + 1); document.fonts?.addEventListener('loadingdone', r); return () => document.fonts?.removeEventListener('loadingdone', r); }, []);
  useEffect(() => { const s = tagCanvas(t, ctx.art, w); if (!s || !c.current) return; c.current.width = s.width; c.current.height = s.height; c.current.getContext('2d')!.drawImage(s, 0, 0); }, [t, ctx, w, n]);
  return <canvas ref={c} role="img" aria-label={`${t.text || 'Logo'} ${t.at === 'hang' ? 'hangtag' : t.at}`} />;
}
const HOWS: Record<TagAt, [Tag['how'], string][]> = { neck: [['woven', 'Woven label'], ['printed', 'Printed on the cloth']], hem: [['woven', 'Woven tag']], patch: [['embroidered', 'Embroidered'], ['woven', 'Woven']], hang: [['card', 'Printed card']] };
export function TagFields({ t, brand, ctx, set }: { t: Tag; brand: Brand; ctx: Ctx; set: (p: Partial<Tag>) => void }) {
  const kit = brand.colors.map((c, i) => [`${brand.name} ${i + 1}`, c] as [string, string]).concat([['White', '#ffffff'], ['Black', '#111111']]), logos = [...(brand.logoId ? [{ id: 'logo', name: 'Logo', artId: brand.logoId }] : []), ...(brand.marks || [])], k = t.at;
  return <div className="tagedit"><div className="tagpic" style={t.how === 'printed' ? { background: brand.colors[1] } : undefined}><TagPic t={t} ctx={ctx} /></div>
    <Field label="Name on it"><input id={`tt-${k}`} value={t.text} onChange={(e) => set({ text: e.target.value })} /></Field>
    {k !== 'hem' && <Field label="Small print" hint={k === 'neck' ? 'Size, fabric, where it was made and care. Put each on its own line.' : undefined}><textarea id={`ts-${k}`} rows={2} value={t.sub} onChange={(e) => set({ sub: e.target.value })} /></Field>}
    {logos.length > 0 && <Field label="Logo"><select id={`tl-${k}`} value={t.artId || ''} onChange={(e) => set({ artId: e.target.value || undefined })}><option value="">None</option>{logos.map((m) => <option key={m.id} value={m.artId}>{m.name}</option>)}</select></Field>}
    <div className="two"><Field label="Lettering"><select id={`tf-${k}`} value={t.font} onChange={(e) => set({ font: e.target.value })}>{FONTS.map((x) => <option key={x}>{x}</option>)}</select></Field>{HOWS[k].length > 1 ? <Field label="Made as"><select id={`th-${k}`} value={t.how} onChange={(e) => set({ how: e.target.value as Tag['how'] })}>{HOWS[k].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></Field> : <span />}</div>
    {t.how !== 'printed' && <><small>Background</small><Swatches label="Label background" value={t.bg} options={kit} onPick={(c) => set({ bg: c })} /></>}<small>Lettering color</small><Swatches label="Label lettering" value={t.ink} options={kit} onPick={(c) => set({ ink: c })} />
    {k === 'patch' && <div className="chips"><button aria-pressed={t.shape === 'round'} onClick={() => set({ shape: 'round', ratio: 1 })}>Round</button><button aria-pressed={t.shape === 'rect'} onClick={() => set({ shape: 'rect', ratio: 0.6 })}>Rectangle</button></div>}
    <Range label="Width" min={0.5} max={k === 'patch' ? 8 : 4} step={0.125} value={t.w} show={`${t.w} in`} onChange={(w) => set({ w })} /><Range label="Height" min={0.25} max={2.5} step={0.05} value={t.ratio} show={`${(t.w * t.ratio).toFixed(2)} in`} onChange={(ratio) => set({ ratio })} /></div>;
}

/** Brand page: design the four trims once. */
export function KitTags({ brand, ctx }: { brand: Brand; ctx: Ctx }) {
  const put = (at: TagAt, t?: Tag) => { const tags = { ...brand.tags }; if (t) tags[at] = t; else delete tags[at]; save('brands', { ...brand, tags }); };
  return <section className="labels"><h2>Labels, tags and patch</h2><p>Design them once here. In the studio, Apply Brand Kit puts them on any garment. The patch joins in after you set one up.</p>
    <label className="check"><input id="autokit" type="checkbox" checked={!!brand.autoKit} onChange={(e) => save('brands', { ...brand, autoKit: e.target.checked })} />Put them on every new product for me</label>
    <div className="trims">{TAGS.map((x) => { const t = tagOf(brand, x.at), own = !!brand.tags?.[x.at]; return <section key={x.at}><h3>{x.name}</h3><small>{x.note}</small>{own ? <><TagFields t={t} brand={brand} ctx={ctx} set={(p) => put(x.at, { ...t, ...p })} /><button className="quiet" onClick={() => put(x.at)}>Start over from my logo and colors</button></> : <><div className="tagpic" style={t.how === 'printed' ? { background: brand.colors[1] } : undefined}><TagPic t={t} ctx={ctx} /></div><button onClick={() => put(x.at, startTag(brand, x.at))}>{x.at === 'patch' ? 'Set up a patch' : `Change the ${x.name.toLowerCase()}`}</button></>}</section>; })}</div></section>;
}
/** Extra marks beside the main logo, such as an icon or a wordmark. */
export function Marks({ brand, onBad }: { brand: Brand; onBad: (s: string) => void }) {
  const f = useRef<HTMLInputElement>(null), set = (marks: Brand['marks']) => save('brands', { ...brand, marks }), ms = brand.marks || [];
  return <><h3>Other marks</h3>{ms.length > 0 && <ul className="marks">{ms.map((m) => <li key={m.id}><MarkPic id={m.artId} bg={brand.colors[0]} /><input aria-label="Mark name" value={m.name} onChange={(e) => set(ms.map((x) => (x === m ? { ...m, name: e.target.value } : x)))} /><button className="quiet" onClick={() => set(ms.filter((x) => x !== m))}>Remove</button></li>)}</ul>}
    <button onClick={() => f.current?.click()}>Add an icon, wordmark or second logo</button><input ref={f} id="mark-file" hidden type="file" multiple accept="image/*" onChange={async (e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; const add: NonNullable<Brand['marks']> = []; for (const x of fs) try { add.push({ id: uid(), name: x.name.replace(/\.\w+$/, '').slice(0, 30) || 'Mark', artId: await addArt(x) }); } catch { onBad(`${x.name} could not be opened. Try a PNG or SVG.`); } if (add.length) set([...ms, ...add]); }} /></>;
}
function MarkPic({ id, bg }: { id: string; bg: string }) { const c = useRef<HTMLCanvasElement>(null), a = art(id); useEffect(() => { if (!a || !c.current) return; const k = 176 / Math.max(a.width, a.height); c.current.width = a.width * k; c.current.height = a.height * k; const g = c.current.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, a.width * k, a.height * k); }, [a]); return <span style={{ background: bg, padding: 8, color: on(bg) }}><canvas ref={c} /></span>; }
export function PmsRow({ brand }: { brand: Brand }) {
  return <><div className="pms">{brand.colors.map((c, i) => { const p = pantone(c); return <label key={i}><input aria-label={`Pantone code for color ${i + 1}`} placeholder={p.code.replace('PMS ', '')} value={brand.pms?.[i] || ''} onChange={(e) => save('brands', { ...brand, pms: { ...brand.pms, [i]: e.target.value } })} /></label>; })}</div><small>Gray codes are the nearest Pantone match to your screen color. Check them against a printed swatch book, then type the ones you choose. Production sheets use yours.</small></>;
}

/** Studio: edit the label, tag or patch that is on this garment. */
export function TagLayer({ d, l, brand, ctx }: { d: Design; l: Layer; brand: Brand; ctx: Ctx }) {
  const t = l.tag!, [say, setSay] = useState(''), set = (p: Partial<Tag>) => { setSay(''); edit((q) => ({ ...q, layers: q.layers.map((x) => { if (x.id !== l.id) return x; const n = { ...t, ...p }, k = x.w / t.w; return { ...x, tag: n, w: n.w * k, border: n.ink, tech: n.how === 'printed' ? 'screen' : n.how === 'woven' ? 'woven' : 'patch' }; }) })); };
  return <><h3>{l.name}</h3><TagFields t={t} brand={brand} ctx={ctx} set={set} /><button onClick={() => { save('brands', { ...brand, tags: { ...brand.tags, [t.at]: t } }); setSay(`Saved. ${brand.name} uses this ${l.name.toLowerCase()} from now on.`); }}>Save to {brand.name}'s kit</button>{say && <p className="note" role="status">{say}</p>}{!sourceOf(l, ctx) && <p className="note">Loading the logo...</p>}{d.photoId && t.at === 'neck' && <p className="note">The neck label shows on the drawn garment, not on your photo.</p>}</>;
}
export function KitButton({ d, brand, onDone }: { d: Design; brand: Brand; onDone: (at?: TagAt) => void }) {
  const any = d.layers.some((l) => l.tag), can = fits(d, 'neck') || fits(d, 'hem');
  return <button onClick={() => { edit((q) => applyKit(q, brand)); onDone(fits(d, 'neck') ? 'neck' : fits(d, 'hem') ? 'hem' : undefined); }} title={can ? undefined : 'Adds the hangtag'}>{any ? 'Refresh Brand Kit' : 'Apply Brand Kit'}</button>;
}
