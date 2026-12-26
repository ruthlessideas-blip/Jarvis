import { useEffect, useMemo, useRef, useState } from 'react';
import { aspectOf, defaultFabric, printFile, render, sourceOf, thumb, type Ctx } from '../lib/render.ts';
import { FAMILIES, shapeOf, SPOT_LABELS } from '../lib/garments.ts';
import { TECHS } from '../lib/art.ts';
import { bestRoute, blankOf, blanksFor, CATALOG, costOf, EXTRAS, inches, sizeRun, review, routeFit, ROUTES, suggestRetail, TIERS, type Route } from '../lib/craft.ts';
import { blobOf, inchFmt, pngAt300, saveFile, shareImage, slug, SOCIAL, techPack } from '../lib/export.ts';
import { newLayer } from '../lib/samples.ts';
import { addArt, art, canRedo, canUndo, edit, redo, save, uid, undo, type State } from '../lib/store.ts';
import type { Brand, Design, Fabric, Family, Layer, Look, Side, Status, Tech, Wash } from '../lib/types.ts';
import { dropBackground } from '../lib/art.ts';
import { trim } from '../lib/render.ts';
import { Bigger, panelTop, Field, FONTS, money, Num, on, Range, Swatches } from './bits.tsx';
import { Stage } from './Stage.tsx';
import { Stitch } from './Stitch.tsx';
import { Kit } from './Kit.tsx';
import { toPod } from './Pod.tsx';
import { lost } from '../lib/pod.ts';
import { flatReason, looksFor, preload, shotOf } from '../lib/people.ts';

/** Bump when product pictures should be redrawn for everyone. */
export const TV = 2;

export const ctxFor = (b?: Brand): Ctx => ({ art, brandName: b?.name || '', ink: b?.colors[1] || '#111111', ink2: b?.colors[2] || '#ffffff' });
const LOOKS: [Look, string][] = [['original', 'Original'], ['stencil', 'Stencil'], ['duotone', 'Duotone'], ['lineart', 'Line art'], ['poster', 'Pop poster'], ['mono', 'Black and white'], ['pixel', 'Pixel']];
export const FABRICS: Fabric[] = ['jersey', 'fleece', 'rib', 'twill', 'mesh', 'nylon', 'leather', 'knit'];
export const WASHES: [Wash, string][] = [['none', 'Clean'], ['heather', 'Heather'], ['pigment', 'Pigment dye'], ['acid', 'Acid wash'], ['dip', 'Dip dye'], ['stripe', 'Stripe']];
const patch = (id: string, p: Partial<Layer>) => edit((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...p } : l)) }));

export function newDesign(b: Brand, family: Family = 'tee'): Design { return { id: uid(), brandId: b.id, name: `New ${FAMILIES[family].label.toLowerCase()}`, family, colors: { body: b.colors[1], sleeve: b.colors[1], trim: b.colors[1] }, fabric: defaultFabric(family), wash: 'none', layers: [], qty: 50, retail: 45, status: 'idea', updated: Date.now() }; }

export function Studio({ s, d, brand, brands }: { s: State; d: Design; brand: Brand; brands: Brand[] }) {
  const [side, setSide] = useState<Side>(d.layers[0]?.side || 'front'), [tab, setTab] = useState<'garment' | 'stitch' | 'art' | 'make'>('art'), [sel, setSel] = useState(d.layers[0]?.id || ''), [msg, setMsg] = useState(''), [over, setOver] = useState(false);
  const ctx = useMemo(() => ctxFor(brand), [brand, s.artTick]), l = d.layers.find((x) => x.id === sel), bg = brand.colors[0];
  // Product thumbnails follow the design once editing pauses.
  useEffect(() => { const t = setTimeout(() => { if (d.layers.some((x) => x.kind === 'image' && !sourceOf(x, ctx))) return; const th = thumb(d, ctx); if (th && (th !== d.thumb || d.tv !== TV)) save('designs', { ...d, thumb: th, tv: TV }); }, 900); return () => clearTimeout(t); }, [d.updated, d.id, s.artTick]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName) && (e.target as HTMLInputElement).type !== 'range') return; e.preventDefault(); e.shiftKey ? redo() : undo(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const looks = d.photoId ? [] : looksFor(d), shot = shotOf(d, side), why = flatReason(d, side), model = d.model === 'flat' ? 'flat' : looks.find((x) => x.set === d.model)?.set || looks[0]?.set;
  const add = (x: Layer) => { edit((q) => ({ ...q, layers: [...q.layers, x] })); setSel(x.id); setSide(x.side); setTab('art'); };
  const spot = () => (side === 'back' ? (shapeOf(d.family, 'back').spots.fullBack ? 'fullBack' : 'center') : 'center');
  const pick = useRef<HTMLInputElement>(null), want = useRef('');
  const upload = async (files: FileList | File[] | null, at?: string) => {
    for (const f of [...(files || [])]) { if (!f.type.startsWith('image/')) { setMsg(`${f.name} is not a picture.`); continue; } try { const id = await addArt(f); add(newLayer(d, at || spot(), { ...(at ? { side, zone: d.photoId ? 'all' as const : shapeOf(d.family, side).spots[at].zone } : {}), artId: id, name: f.name.replace(/\.\w+$/, '').slice(0, 40) || 'Artwork', tech: 'inlay', removeBg: true })); setMsg(''); } catch { setMsg(`${f.name} could not be opened. Save it as PNG or JPG and try again.`); } }
  };
  useEffect(() => { const p = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); void upload(f); } }; addEventListener('paste', p); return () => removeEventListener('paste', p); });
  return (
    <main className="studio">
      <section className={'stage' + (over ? ' over' : '')} style={{ background: bg, color: on(bg) }} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }}>
        <header><input id="design-name" aria-label="Product name" value={d.name} onChange={(e) => edit((q) => ({ ...q, name: e.target.value }))} /><div className="tools"><button onClick={undo} disabled={!canUndo()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10H9" /></svg><span>Undo</span></button><button onClick={redo} disabled={!canRedo()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h5" /></svg><span>Redo</span></button><Bigger /></div></header>
        <Stage key={d.id + side} d={d} side={side} ctx={ctx} sel={sel} onSel={(id) => { setSel(id); if (id) setTab('art'); }} onAdd={(k) => { want.current = k; pick.current?.click(); }} /><input ref={pick} id="spot-file" hidden type="file" accept="image/*" onChange={(e) => { void upload([...(e.target.files || [])], want.current); e.target.value = ''; }} />
        <footer><div className="seg" role="group" aria-label="Side">{(['front', 'back'] as Side[]).map((x) => <button key={x} aria-pressed={side === x} onClick={() => setSide(x)}>{x === 'front' ? 'Front' : 'Back'}</button>)}</div>{looks.length > 0 && <div className="seg" role="group" aria-label="View">{looks.map((x) => <button key={x.set} aria-pressed={model === x.set} onClick={() => edit((q) => ({ ...q, model: x.set }))}>{x.label}</button>)}<button aria-pressed={model === 'flat'} onClick={() => edit((q) => ({ ...q, model: 'flat' }))}>Pattern</button></div>}<p>{shot?.note || why || `${[d, ...(d.pieces || [])].map((x) => FAMILIES[x.family].label).join(' + ')}${blankOf(d) && !d.pieces?.length ? `, ${blankOf(d)!.brand} ${blankOf(d)!.model}` : ''}`}</p></footer>
      </section>
      <aside>
        <div className="tabs" role="tablist">{([['garment', 'Garment'], ['stitch', 'Stitch'], ['art', 'Artwork'], ['make', 'Make it']] as const).map(([k, n]) => <button role="tab" key={k} aria-selected={tab === k} onClick={(e) => { setTab(k); panelTop(e.currentTarget.closest('aside')); }}>{n}</button>)}</div>
        {msg && <p className="note bad" role="status">{msg}</p>}
        {tab === 'garment' && <Garment d={d} brand={brand} ctx={ctx} setMsg={setMsg} />}
        {tab === 'stitch' && <Stitch d={d} brand={brand} brands={brands} ctx={ctx} />}
        {tab === 'art' && <Art d={d} l={l} brand={brand} brands={brands} ctx={ctx} side={side} setSel={setSel} setSide={setSide} add={add} upload={upload} spot={spot} />}
        {tab === 'make' && <Make d={d} brand={brand} ctx={ctx} s={s} />}
      </aside>
    </main>
  );
}

/** Changes the garment and moves every piece of artwork to the matching spot at the same real size. */
export function moveTo(q: Design, family: Family): Design { const a = shapeOf(q.family, 'front').spots, n = shapeOf(family, 'front').spots; return { ...q, family, fabric: defaultFabric(family), blankId: undefined, photoId: undefined, layers: q.layers.map((l) => { const from = { ...shapeOf(q.family, l.side).spots }, key = Object.keys(from).filter((k) => from[k].side === l.side).sort((x, y) => Math.hypot(from[x].x - l.x, from[x].y - l.y) - Math.hypot(from[y].x - l.x, from[y].y - l.y))[0], to = shapeOf(family, l.side).spots[key] || (l.side === 'back' ? shapeOf(family, 'back').spots.fullBack : n.center) || a.center; const inch = Math.min(inches(l, q), shapeOf(family, l.side).spots.full?.w ?? 12); return { ...l, x: to.x, y: to.y, zone: l.zone === 'all' ? 'all' : to.zone, w: inch * shapeOf(family, l.side).perInch }; }) }; }
function Garment({ d, brand, ctx, setMsg }: { d: Design; brand: Brand; ctx: Ctx; setMsg: (s: string) => void }) {
  const f = useRef<HTMLInputElement>(null), blanks = blanksFor(d.family), b = blankOf(d), groups = [...new Set(Object.values(FAMILIES).map((x) => x.group))];
  const kit = brand.colors.map((c, i) => [`${brand.name} ${i + 1}`, c] as [string, string]), set = (p: Partial<Design>) => edit((q) => ({ ...q, ...p }));
  const change = (family: Family) => edit((q) => moveTo(q, family));
  const own = async (file?: File) => { if (!file) return; try { const c = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(c.width, c.height)), v = document.createElement('canvas'); v.width = c.width * k; v.height = c.height * k; const g = v.getContext('2d')!; g.drawImage(c, 0, 0, v.width, v.height); const im = g.getImageData(0, 0, v.width, v.height); g.putImageData(dropBackground(im, 34), 0, 0); const id = await addArt(await blobOf(trim(v))); edit((q) => ({ ...q, photoId: id, blankId: undefined, colors: { ...q.colors, body: '#ffffff' }, layers: q.layers.map((l) => ({ ...l, zone: 'all' as const })) })); setMsg(''); } catch { setMsg('That photo could not be opened. Save it as JPG or PNG and try again.'); } };
  return <div className="pane">
    <Field label="Garment"><select id="family" value={d.family} onChange={(e) => change(e.target.value as Family)}>{groups.map((g) => <optgroup key={g} label={g}>{Object.entries(FAMILIES).filter(([, v]) => v.group === g).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</optgroup>)}</select></Field>
    <div className="row"><button onClick={() => f.current?.click()}>{d.photoId ? 'Change garment photo' : 'Use my own garment photo'}</button>{d.photoId && <button className="quiet" onClick={() => set({ photoId: undefined })}>Back to drawn garment</button>}<input ref={f} hidden type="file" accept="image/*" onChange={(e) => { void own(e.target.files?.[0]); e.target.value = ''; }} /></div>
    <small>Shoot it flat and front-on, on a plain background. Artwork picks up the real folds. The photo covers the front; the back stays drawn.</small>
    {blanks.length > 0 && !d.photoId && <Field label={`Real blank, ${blanks.length} available`} hint={b ? `${b.material || 'Material not listed'}. Sizes ${b.sizes[0]} to ${b.sizes.at(-1)}. From ${money(b.from)} on demand.` : 'Choosing one loads its real colors, sizes and price.'}><select id="blank" value={d.blankId ?? ''} onChange={(e) => { const x = blanks.find((q) => q.id === +e.target.value); set({ blankId: x?.id, blankCost: undefined }); }}><option value="">None, custom made</option>{blanks.map((x) => <option key={x.id} value={x.id}>{x.brand} {x.title.split('|')[0].trim()}, {money(x.from)}</option>)}</select></Field>}
    <h3>{d.photoId ? 'Tint' : d.pieces?.length ? `Main ${FAMILIES[d.family].label.toLowerCase()}` : 'Body'}</h3><Swatches label="Body color" value={d.colors.body} options={kit} onPick={(c) => edit((q) => ({ ...q, colors: { body: c, sleeve: q.colors.sleeve === q.colors.body ? c : q.colors.sleeve, trim: q.colors.trim === q.colors.body ? c : q.colors.trim } }))} />
    {b && b.colors.length > 0 && <><small>{b.brand} {b.model} stock colors</small><Swatches label="Stock colors" value={d.colors.body} options={b.colors} onPick={(c) => set({ colors: { body: c, sleeve: c, trim: c } })} /></>}
    {!d.photoId && <><h3>Sleeves and panels</h3><Swatches label="Sleeve and panel color" value={d.colors.sleeve} options={kit} onPick={(c) => edit((q) => ({ ...q, colors: { ...q.colors, sleeve: c } }))} />
      <h3>Ribs and trim</h3><Swatches label="Trim color" value={d.colors.trim} options={kit} onPick={(c) => edit((q) => ({ ...q, colors: { ...q.colors, trim: c } }))} /></>}
    {b && (d.colors.sleeve !== d.colors.body || d.colors.trim !== d.colors.body) && <p className="note">Stock blanks come in one color. Color blocking like this needs a decorator or cut and sew.</p>}
    <div className="two"><Field label="Fabric"><select id="fabric" value={d.fabric} onChange={(e) => set({ fabric: e.target.value as Fabric })}>{FABRICS.map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}</select></Field>{!d.photoId && <Field label="Finish"><select id="wash" value={d.wash} onChange={(e) => set({ wash: e.target.value as Wash })}>{WASHES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>}</div>
    {!d.photoId && <Colorways d={d} brand={brand} ctx={ctx} />}
  </div>;
}
function Colorways({ d, brand, ctx }: { d: Design; brand: Brand; ctx: Ctx }) {
  const [pics, setPics] = useState<{ c: Design['colors']; u: string }[]>([]), k = brand.colors;
  const make = () => setPics(k.flatMap((a, i) => [{ body: a, sleeve: a, trim: a }, { body: a, sleeve: k[(i + 1) % k.length], trim: k[(i + 2) % k.length] }]).map((c) => ({ c, u: thumb({ ...d, colors: c }, ctx, 'front') })));
  useEffect(() => setPics([]), [d.family, brand.id]);
  return <><button onClick={make}>Show it in every brand color</button>{pics.length > 0 && <div className="ways">{pics.map((p, i) => <button key={i} aria-label={`Colorway ${i + 1}`} onClick={() => edit((q) => ({ ...q, colors: p.c }))}><img src={p.u} alt="" /></button>)}</div>}</>;
}

/** The person's own picture shown in all sixteen techniques, on their garment. */
function TechPicker({ d, l, ctx }: { d: Design; l: Layer; ctx: Ctx }) {
  const [pics, setPics] = useState<Record<string, string>>({}), ready = !!sourceOf(l, ctx), key = [l.artId, l.text, l.font, l.color, l.arch, l.look, l.inks, l.border, l.removeBg, d.colors.body, d.fabric, d.family, l.side, ready].join('|');
  useEffect(() => {
    if (!ready) return; let dead = false; const c = document.createElement('canvas'), o = document.createElement('canvas'); o.width = 168; o.height = 130;
    const run = (i: number) => { if (dead || i >= TECHS.length) return; const t = TECHS[i].id, q = shapeOf(d.family, l.side).spots, sp = q.center?.side === l.side ? q.center : q.fullBack || q.center, x = { ...l, id: 'pv' + t, tech: t, rot: 0, x: sp.x, y: sp.y, w: Math.min(l.w, 230), zone: 'all' as const };
      try { render(c, { ...d, photoId: undefined, pieces: undefined, model: 'flat', layers: [x] }, l.side, ctx, { scale: 1 }); const w = Math.max(x.w, (Math.min(x.w * 1.3, x.w * aspectOf(x, ctx)) * 168) / 130) * 1.1, h = (w * 130) / 168, g = o.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(c, x.x - w / 2, x.y - h / 2, w, h, 0, 0, 168, 130); const u = o.toDataURL('image/webp', 0.9); setPics((p) => ({ ...p, [t]: u })); } catch { /* preview only */ }
      setTimeout(() => run(i + 1), 12); };
    const t = setTimeout(() => run(0), 350); return () => { dead = true; clearTimeout(t); };
  }, [key]);
  return <>{[...new Set(TECHS.map((t) => t.group))].map((g) => <div key={g}><small>{g}</small><div className="techs">{TECHS.filter((t) => t.group === g).map((t) => <button key={t.id} title={t.note} aria-pressed={l.tech === t.id} onClick={() => patch(l.id, { tech: t.id })}>{pics[t.id] ? <img src={pics[t.id]} alt="" /> : <i style={{ background: d.colors.body }} />}<span>{t.label}</span></button>)}</div></div>)}<p className="note">{TECHS.find((t) => t.id === l.tech)!.note}</p></>;
}

function Art({ d, l, brand, brands, ctx, side, setSel, setSide, add, upload, spot }: { d: Design; l?: Layer; brand: Brand; brands: Brand[]; ctx: Ctx; side: Side; setSel: (s: string) => void; setSide: (s: Side) => void; add: (l: Layer) => void; upload: (f: FileList | null) => void; spot: () => string }) {
  const f = useRef<HTMLInputElement>(null), kit = brands.flatMap((b) => b.colors.map((c, i) => [`${b.name} ${i + 1}`, c] as [string, string])).concat([['White', '#ffffff'], ['Black', '#111111']]);
  const move = (id: string, by: number) => edit((q) => { const a = [...q.layers], i = a.findIndex((x) => x.id === id), j = i + by; if (j < 0 || j >= a.length) return q; [a[i], a[j]] = [a[j], a[i]]; return { ...q, layers: a }; });
  const spots = { ...shapeOf(d.family, 'front').spots, ...Object.fromEntries(Object.entries(shapeOf(d.family, 'back').spots).filter(([, v]) => v.side === 'back')) };
  const place = (k: string) => { if (!l) return; const p = spots[k]; patch(l.id, { side: p.side, zone: d.photoId ? 'all' : p.zone, x: p.x, y: p.y, w: p.w * shapeOf(d.family, p.side).perInch, rot: k === 'sleeve' && !['cap'].includes(d.family) ? -12 : 0 }); setSide(p.side); };
  const t = l && TECHS.find((x) => x.id === l.tech)!;
  return <div className="pane">
    <div className="row"><button className="main" onClick={() => f.current?.click()}>Add a picture</button><button onClick={() => add(newLayer(d, spot(), { kind: 'text', name: brand.name, text: brand.name.toUpperCase(), font: brand.font, color: brand.colors.find((c) => c !== d.colors.body) || '#ffffff', tech: 'screen', inks: 1, zone: d.photoId ? 'all' : 'body' }))}>Add text</button>{brands.filter((b) => b.logoId).map((b) => <button key={b.id} onClick={() => add(newLayer(d, spot(), { artId: b.logoId, name: `${b.name} logo`, tech: 'inlay', zone: d.photoId ? 'all' : shapeOf(d.family, side).spots[spot()].zone }))}>{b.name} logo</button>)}</div>
    <input ref={f} hidden type="file" accept="image/*" multiple onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
    <small>Drop or paste pictures anywhere too. Photos, drawings and logos all work.</small>
    {d.layers.length > 0 && <ul className="layers">{[...d.layers].reverse().map((x) => <li key={x.id} aria-current={x.id === l?.id}><button className="pick" onClick={() => { setSel(x.id); setSide(x.side); }}><b>{x.name || 'Text'}</b><span>{TECHS.find((q) => q.id === x.tech)!.label}, {x.side}, {inchFmt(inches(x, d))}</span></button><button className="quiet" aria-label={`${x.hidden ? 'Show' : 'Hide'} ${x.name}`} onClick={() => patch(x.id, { hidden: !x.hidden })}>{x.hidden ? 'Show' : 'Hide'}</button></li>)}</ul>}
    {l && t && <>
      <h3>Technique, on your art</h3><TechPicker d={d} l={l} ctx={ctx} />
      {l.kind === 'text' ? <><Field label="Words"><textarea id="words" rows={2} value={l.text} onChange={(e) => patch(l.id, { text: e.target.value, name: e.target.value.split('\n')[0].slice(0, 30) })} /></Field><Field label="Lettering"><select id="font" value={l.font} onChange={(e) => patch(l.id, { font: e.target.value })}>{FONTS.map((x) => <option key={x}>{x}</option>)}</select></Field><Range label="Arch" min={-100} max={100} value={l.arch || 0} show={l.arch ? String(l.arch) : 'Straight'} onChange={(v) => patch(l.id, { arch: Math.abs(v) < 6 ? 0 : v })} /><h3>Color</h3><Swatches label="Text color" value={l.color!} options={kit} onPick={(c) => patch(l.id, { color: c })} /></>
        : <><h3>Redraw the picture</h3><div className="chips">{LOOKS.map(([k, n]) => <button key={k} aria-pressed={l.look === k} onClick={() => patch(l.id, { look: k })}>{n}</button>)}</div><label className="check"><input id="removebg" type="checkbox" checked={l.removeBg} onChange={(e) => patch(l.id, { removeBg: e.target.checked })} />Remove plain background</label></>}
      {t.flat && !['emboss', 'deboss', 'bleach'].includes(l.tech) && l.kind === 'image' && <Range label="Colors in the art" min={1} max={8} value={l.inks} show={String(l.inks)} onChange={(v) => patch(l.id, { inks: v })} />}
      {['chenille', 'applique', 'patch', 'halftone', 'foil'].includes(l.tech) && <><h3>{l.tech === 'halftone' ? 'Ink color' : l.tech === 'foil' ? 'Metal color' : 'Edge color'}</h3><Swatches label="Edge or ink color" value={l.border} options={l.tech === 'foil' ? [['Silver', '#d5d8dc'], ['Gold', '#e2b13c'], ['Rose gold', '#dd9a86'], ['Red', '#c22a35'], ['Blue', '#3568c9'], ...kit] : kit} onPick={(c) => patch(l.id, { border: c })} /></>}
      <h3>Placement</h3><div className="chips">{Object.keys(spots).map((k) => <button key={k} onClick={() => place(k)}>{SPOT_LABELS[k]}</button>)}<button onClick={() => patch(l.id, { x: 500 })}>Center it</button></div>
      <Range label="Width" min={0.5} max={26} step={0.125} value={Math.min(26, inches(l, d))} show={inchFmt(inches(l, d))} onChange={(v) => patch(l.id, { w: v * shapeOf(d.family, l.side).perInch })} /><Range label="Turn" min={-180} max={180} value={Math.round(l.rot)} show={`${Math.round(l.rot)}°`} onChange={(v) => patch(l.id, { rot: v })} />
      <Field label="Stops at"><select id="zone" value={l.zone} onChange={(e) => patch(l.id, { zone: e.target.value as Layer['zone'] })}><option value="body">Body seams</option><option value="sleeves">Sleeve seams</option><option value="hood">Hood seams</option><option value="all">Garment edge, runs across every panel</option></select></Field>
      <div className="row"><button onClick={() => { const c = { ...l, id: uid(), x: l.x + 24, y: l.y + 24 }; add(c); }}>Duplicate</button><button onClick={() => move(l.id, 1)}>Bring up</button><button onClick={() => move(l.id, -1)}>Send down</button><button className="danger" onClick={() => { edit((q) => ({ ...q, layers: q.layers.filter((x) => x.id !== l.id) })); setSel(''); }}>Remove</button></div>
    </>}
    {!l && d.layers.length > 0 && <p className="note">Tap artwork on the garment, or a line above, to edit it.</p>}
  </div>;
}

function Make({ d, brand, ctx, s }: { d: Design; brand: Brand; ctx: Ctx; s: State }) {
  const best = bestRoute(d), [pick, setPick] = useState<Route | null>(null), r = pick || best, block = routeFit(d, r), cost = costOf(d, r, ctx), checks = review(d, ctx), margin = d.retail ? (d.retail - cost.unit) / d.retail : 0, goal = TIERS[brand.tier].margin, set = (p: Partial<Design>) => edit((q) => ({ ...q, ...p })), [say, setSay] = useState('');
  const out = async (what: string, f: () => Promise<boolean>) => { setSay(`Preparing ${what}...`); await new Promise((q) => setTimeout(q, 30)); try { setSay((await f()) ? `${what[0].toUpperCase() + what.slice(1)} ready.` : 'Cancelled.'); } catch (e) { setSay(`Could not make the ${what}: ${(e as Error).message}`); } };
  const mock = (side: Side) => async () => { await preload(d); const c = document.createElement('canvas'); if (!render(c, d, side, ctx, { scale: 2.2, bg: brand.colors[0] })) throw new Error('the picture could not be drawn'); return saveFile(`${slug(d.name)}-${side}.png`, await blobOf(c)); };
  return <div className="pane">
    <h3>Who makes it</h3><div className="routes">{(Object.keys(ROUTES) as Route[]).map((k) => { const no = routeFit(d, k); return <button key={k} aria-pressed={r === k} onClick={() => setPick(k)}><b>{ROUTES[k].label}{k === best ? <em>Best fit</em> : null}</b><span>{no || ROUTES[k].note}</span></button>; })}</div>
    <button onClick={() => { toPod(d); location.hash = 'print'; }}>{d.pod ? 'Continue in print on demand' : 'Take it to print on demand'}</button>{!d.pod && routeFit(d, 'pod') && lost(d).length > 0 && <small>Makes a copy without {lost(d).join(', ')}. This one stays as it is.</small>}
    {block ? <p className="note bad">{block}</p> : <>
      <div className="two"><Field label="Pieces"><Num id="qty" min={1} value={d.qty} onChange={(v) => set({ qty: Math.round(v) })} /></Field><Field label="Retail price"><Num id="retail" value={d.retail} onChange={(v) => set({ retail: v })} /></Field></div>
      {d.qty < ROUTES[r].min && <p className="note bad">Most {r === 'shop' ? 'decorators start around 24 pieces' : 'factories start at 50 to 500 per style and color'}. {d.qty} will be hard to place.</p>}
      <div className="profit" style={{ background: brand.colors[0], color: on(brand.colors[0]) }}><strong>{money(d.retail - cost.unit)}</strong><span>kept on each sale before shipping, ads and returns. That is a {Math.round(margin * 100)}% margin; a {TIERS[brand.tier].label.toLowerCase()} brand usually aims for {Math.round(goal * 100)}%.</span></div>
      {margin < goal - 0.005 && <button onClick={() => set({ retail: suggestRetail(cost.unit, brand) })}>Price it at {money(suggestRetail(cost.unit, brand))} to hit {Math.round(goal * 100)}%</button>}
      <dl>{cost.lines.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{money(v)}</dd></div>)}<div className="sum"><dt>Cost each</dt><dd>{money(cost.unit)}</dd></div>{cost.cash > 0 && <div><dt>Cash needed for {d.qty}</dt><dd>{money(cost.cash)}</dd></div>}</dl>
      {cost.cash > 0 && d.retail > 0 && <p className="note">{Math.ceil(cost.cash / d.retail) <= d.qty ? `Open pre-orders first: ${Math.ceil(cost.cash / d.retail)} paid orders cover the whole run before you spend anything.` : 'Selling the whole run would not cover its cost at this price.'}{sizeRun(d) && ` Starting size split: ${sizeRun(d)!.map(([n, q]) => `${q} ${n}`).join(', ')}.`}</p>}
      <Field label="Garment cost, if you have a quote"><Num id="blankcost" step={0.5} value={d.blankCost ?? cost.lines[0][1]} onChange={(v) => set({ blankCost: v })} /></Field>{d.blankCost != null && <button className="quiet" onClick={() => set({ blankCost: undefined })}>Use the default cost</button>}
      <small>{r === 'pod' && blankOf(d) ? `Garment price from Printful's public catalog, ${CATALOG.fetched}, lowest size. Shipping is extra.` : 'Planning estimates, not quotes. Replace them with real quotes as you get them.'}</small></>}
    <h3>Branded extras</h3><div className="extras">{EXTRAS.map((x) => <label className="check" key={x.id}><input type="checkbox" id={`x-${x.id}`} checked={!!d.extras?.includes(x.id)} onChange={(e) => set({ extras: e.target.checked ? [...(d.extras || []), x.id] : (d.extras || []).filter((y) => y !== x.id) })} /><span><b>{x.label}</b>, about {money(x.unit)}<small>{x.note}</small></span></label>)}</div>
    <h3>Checks</h3>{checks.length ? <ul className="checks">{checks.map((c, i) => <li key={i} className={c.level}><b>{{ stop: 'Fix', warn: 'Watch', tip: 'Know' }[c.level]}</b>{c.text}</li>)}</ul> : <p className="note">Nothing stands out. Still order a sample before you commit to a run.</p>}
    <h3>Files</h3><div className="row"><button className="main" onClick={() => out('tech pack', async () => (await preload(d), 0) || saveFile(`${slug(d.name)}-tech-pack.html`, new Blob([techPack(d, brand, ctx, r)], { type: 'text/html' })))}>Tech pack</button><button onClick={() => out('front image', mock('front'))}>Front image</button><button onClick={() => out('back image', mock('back'))}>Back image</button>
      {d.layers.filter((l) => !l.hidden).map((l) => <button key={l.id} onClick={() => out(`${l.name} print file`, async () => { const p = printFile(l, d, ctx); if (!p) throw new Error('artwork is still loading'); return saveFile(`${slug(d.name)}-${slug(l.name)}-print.png`, await pngAt300(p.canvas)); })}>{l.name} print file</button>)}</div>{say && <p className="note" role="status">{say}</p>}
    <h3>Post it</h3><div className="row">{SOCIAL.map(([n, w, h]) => <button key={n} onClick={() => out(`${n.toLowerCase()} image`, async () => { await preload(d); return saveFile(`${slug(d.name)}-${slug(n)}.jpg`, await blobOf(shareImage(d, brand, ctx, w, h), 'image/jpeg', 0.92)); })}>{n} <small>{w}×{h}</small></button>)}</div>
    <h3>Partners for this route</h3><ul className="partners">{ROUTES[r].partners.map((p) => <li key={p.name}><a href={p.url} target="_blank" rel="noopener">{p.name}</a> {p.note}</li>)}</ul><small>{ROUTES[r].time}. Starting points from research, not endorsements.</small>
    <div className="two"><Field label="Line sheet badge"><select id="badge" value={d.badge || ''} onChange={(e) => set({ badge: e.target.value || undefined })}>{['', 'New', 'Best seller', 'Limited run', 'Collab', 'Pre-order'].map((x) => <option key={x} value={x}>{x || 'None'}</option>)}</select></Field><Field label="Status"><select id="status" value={d.status} onChange={(e) => set({ status: e.target.value as Status })}>{(['idea', 'sample', 'approved', 'live'] as Status[]).map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}</select></Field><Field label="Collab"><select id="collab" value={d.collabId || ''} onChange={(e) => set({ collabId: e.target.value || undefined })}><option value="">None</option>{s.collabs.filter((c) => c.a === brand.id || c.b === brand.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div>
    <details className="sell"><summary>Make one by hand: tools you need</summary><Kit d={d} /></details>
  </div>;
}
export type { Tech };
