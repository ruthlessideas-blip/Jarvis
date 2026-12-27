import { useEffect, useMemo, useRef, useState } from 'react';
import { TECHS } from '../lib/art.ts';
import { blankOf, CATALOG, costOf, inches, review, routeFit, suggestRetail, TIERS } from '../lib/craft.ts';
import { draw, drawOnServer, getAsk, promptFor, smallCopy, STYLES, whyNot, type Ask } from '../lib/dream.ts';
import { blobOf, inchFmt, pngAt300, saveFile, slug } from '../lib/export.ts';
import { FAMILIES, shapeOf, spotName } from '../lib/garments.ts';
import { preload } from '../lib/people.ts';
import { httpsLink, listing, onBlank, pickBlank, podBlanks, podFiles, PRODUCTS, SITES, siteOf, stepsFor, techsOf } from '../lib/pod.ts';
import { render, sourceOf, thumb, type Ctx } from '../lib/render.ts';
import { newLayer } from '../lib/samples.ts';
import { addArt, artBlob, edit, openDesign, save, uid, type State } from '../lib/store.ts';
import type { Brand, Design, Family, Layer, Side } from '../lib/types.ts';
import { ppi } from '../lib/blanks.ts';
import { artOf } from '../lib/kit.ts';
import { Bigger, panelTop, Field, Modal, money, Num, on, Range, Swatches } from './bits.tsx';
import { Kit } from './Kit.tsx';
import { Direct } from './Direct.tsx';
import { onServer } from '../lib/server.ts';
import { Stage } from './Stage.tsx';
import { ctxFor, moveTo, newDesign } from './Studio.tsx';

let clean = false; // true after "Start another", so the start page shows even though a product is open
/** Opens a product in this mode, copying it first when the print sites could not make it as it is. */
export function toPod(d: Design) { clean = false; if (d.pod) return openDesign(d.id); const ok = !routeFit(d, 'pod'), x: Design = ok ? { ...d, pod: {} } : { ...onBlank(d, pickBlank(d.family)), id: uid(), name: `${d.name}, on demand`, status: 'idea', collabId: d.collabId, thumb: undefined, pod: {}, updated: Date.now() }; save('designs', x); openDesign(x.id); }
const start = (brand: Brand, artId: string, name: string, dream?: string, fam: Family = 'tee') => { clean = false; const d0 = { ...newDesign(brand, fam), name, dream, qty: 1, pod: {} }, d = onBlank({ ...d0, layers: [...d0.layers, newLayer(d0, 'center', { artId, name, tech: 'print', inks: 8, removeBg: !dream || onServer })] }, pickBlank(fam)); save('designs', d); openDesign(d.id); };

export function Pod({ s, brand, d, go }: { s: State; brand: Brand; d?: Design; go: (p: string) => void }) {
  const [, again] = useState(0); return d?.pod && !clean ? <Flow key={d.id} s={s} d={d} brand={brand} go={go} restart={() => { clean = true; again((n) => n + 1); }} /> : <Start s={s} brand={brand} />;
}

interface Wish { idea: string; style: string; colors: string[]; cloth: string; before?: string; picture?: string }
/** Asks for a drawing, from Claude or the private server, and reports how it is going. */
function useDraw(done: (b: Blob) => Promise<void>) {
  const [ask, setAsk] = useState<Ask | null>(), [busy, setBusy] = useState(false), [say, setSay] = useState(''), stop = useRef<AbortController | null>(null);
  useEffect(() => { let on = true; const t = setTimeout(() => on && setAsk((a: Ask | null | undefined) => (a === undefined ? null : a)), 8000); void getAsk().then((a) => on && setAsk(() => a)); return () => { on = false; clearTimeout(t); stop.current?.abort(); }; }, []);
  const can = onServer || ask, run = async (w: Wish) => { if (!can || busy) return; const c = (stop.current = new AbortController()); setBusy(true); setSay('Sketching your idea...'); try { const b = onServer ? await drawOnServer({ idea: w.idea, style: w.style, colors: w.colors, before: w.picture }, c.signal) : await draw(ask!, promptFor(w), c.signal, (n) => n && setSay(`Drawing, ${n} shapes so far...`)); if (c.signal.aborted) return; await done(b); setSay(''); } catch (e) { setSay(whyNot(e)); } finally { setBusy(false); } };
  return { can: onServer ? true : ask && true, busy, say, run, stop: () => stop.current?.abort() };
}

function Start({ s, brand }: { s: State; brand: Brand }) {
  const [idea, setIdea] = useState(''), [style, setStyle] = useState(0), [msg, setMsg] = useState(''), f = useRef<HTMLInputElement>(null), mine = s.designs.filter((x) => x.brandId === brand.id).sort((a, b) => b.updated - a.updated);
  const short = (t: string) => { const w = t.trim().split(/\s+/).slice(0, 5).join(' ').replace(/(\s+(a|an|the|of|on|in|with|and|at|to|for|by))+$/i, '').replace(/[,.;:]+$/, ''); return (w[0]?.toUpperCase() || '') + w.slice(1) || 'New idea'; };
  const dr = useDraw(async (b) => start(brand, await addArt(b), short(idea), idea.trim()));
  const pic = async (file?: File) => { if (!file) return; if (!file.type.startsWith('image/')) return setMsg(`${file.name} is not a picture.`); try { start(brand, await addArt(file), short(file.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '))); } catch { setMsg(`${file.name} could not be opened. Save it as PNG or JPG and try again.`); } };
  return <main className="page pod" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pic(e.dataTransfer.files[0]); }}>
    <header className="head"><h1>Dream it, print it</h1></header><p>Start with a picture or just words. It goes on a real garment, then to a print site that makes and ships each order for you.</p>
    <div className="begin" style={{ background: brand.colors[0], color: on(brand.colors[0]) }}>
      <section><h2>Describe the dream</h2><label htmlFor="idea">What do you see?</label><textarea id="idea" rows={4} maxLength={900} value={idea} placeholder="A sleepy tiger surfing a crescent moon" onChange={(e) => setIdea(e.target.value)} />
        <div className="chips" role="group" aria-label="Style">{STYLES.map(([n], i) => <button key={n} aria-pressed={style === i} onClick={() => setStyle(i)}>{n}</button>)}</div>
        <div className="row"><button className="main" disabled={!dr.can || dr.busy || idea.trim().length < 3} onClick={() => dr.run({ idea: idea.trim(), style: STYLES[style].join(': '), colors: brand.colors, cloth: brand.colors[1] })}>{dr.busy ? 'Drawing...' : 'Draw it'}</button>{dr.busy && <button onClick={dr.stop}>Stop</button>}</div>
        <p role="status">{dr.say || (onServer ? 'Takes a few seconds. You get 25 drawings a day.' : dr.can === null ? 'Drawing from words works when this app is open in Claude. Add a picture here instead.' : 'Claude draws clean graphic art. For a photo or painted look, add your own picture.')}</p></section>
      <section><h2>Use a picture</h2><button className="drop" onClick={() => f.current?.click()}><b>Add a picture</b><span>or drop one here</span></button><input ref={f} hidden type="file" accept="image/*" onChange={(e) => { void pic(e.target.files?.[0]); e.target.value = ''; }} />{msg && <p role="status">{msg}</p>}<p>Use art you made or have the rights to. Print sites reject copied logos and characters.</p></section></div>
    {mine.length > 0 && <><h2>Or start from a product you have</h2><div className="from">{mine.map((x) => <button key={x.id} onClick={() => toPod(x)}>{x.thumb ? <img src={x.thumb} alt="" style={{ background: brand.colors[0] }} /> : <i style={{ background: brand.colors[0] }} />}<b>{x.name}</b><span>{x.pod?.link ? `Live on ${siteOf(x.pod.site).name}` : x.pod ? 'Continue' : FAMILIES[x.family].label}</span></button>)}</div></>}
  </main>;
}

const STEPS = [['art', 'Art'], ['product', 'Product'], ['site', 'Print site'], ['send', 'Send']] as const;
type Step = (typeof STEPS)[number][0];
function Flow({ s, d, brand, go, restart }: { s: State; d: Design; brand: Brand; go: (p: string) => void; restart: () => void }) {
  const [step, setStep] = useState<Step>(d.pod?.site ? 'send' : 'product'), [side, setSide] = useState<Side>(artOf(d)[0]?.side || 'front'), [sel, setSel] = useState(artOf(d)[0]?.id || ''), [tools, setTools] = useState(false), pane = useRef<HTMLElement>(null);
  const ctx = useMemo(() => ctxFor(brand), [brand, s.artTick]), l = artOf(d).find((x) => x.id === sel) || artOf(d)[0], bg = brand.colors[0], i = STEPS.findIndex(([k]) => k === step), block = routeFit(d, 'pod');
  const to = (k: Step) => { setStep(k); panelTop(pane.current); };
  return <main className="studio">
    <section className="stage" style={{ background: bg, color: on(bg) }}><header><input id="design-name" aria-label="Product name" value={d.name} onChange={(e) => edit((q) => ({ ...q, name: e.target.value }))} /><div className="tools"><button onClick={restart}>Start another</button><Bigger /></div></header>
      <Stage key={d.id + side} d={d} view={side} ctx={ctx} sel={sel} onSel={setSel} />
      <footer><div className="seg" role="group" aria-label="Side">{(['front', 'back'] as Side[]).map((x) => <button key={x} aria-pressed={side === x} onClick={() => setSide(x)}>{x === 'front' ? 'Front' : 'Back'}</button>)}</div><p>{blankOf(d) ? `${blankOf(d)!.brand} ${blankOf(d)!.model}` : FAMILIES[d.family].label}</p></footer></section>
    <aside ref={pane}><div className="tabs" role="tablist">{STEPS.map(([k, n], j) => <button role="tab" key={k} aria-selected={k === step} onClick={() => to(k)}>{j + 1}. {n}</button>)}</div>
      <div className="pane">{step === 'art' ? <ArtStep d={d} l={l} brand={brand} ctx={ctx} side={side} setSel={setSel} setSide={setSide} go={go} /> : step === 'product' ? <ProductStep d={d} l={l} brand={brand} ctx={ctx} setSide={setSide} /> : step === 'site' ? <SiteStep d={d} /> : <SendStep d={d} brand={brand} ctx={ctx} block={block} />}
        {step !== 'send' && <button className="main next" onClick={() => { if (step === 'site' && !d.pod?.site) edit((q) => ({ ...q, pod: { ...q.pod, site: 'printful' } })); to(STEPS[i + 1][0]); }}>Next: {STEPS[i + 1][1].toLowerCase()}</button>}
        {step === 'send' ? <details className="sell"><summary>What tools do I need?</summary><Kit d={d} printed /></details> : <button className="quiet ask" onClick={() => setTools(true)}>What tools will I need?</button>}</div></aside>
    {tools && <Modal title="What you need" onClose={() => setTools(false)}><Kit d={d} printed /></Modal>}
  </main>;
}
const patch = (id: string, p: Partial<Layer>) => edit((q) => ({ ...q, layers: q.layers.map((x) => (x.id === id ? { ...x, ...p } : x)) }));

function ArtStep({ d, l, brand, ctx, side, setSel, setSide, go }: { d: Design; l?: Layer; brand: Brand; ctx: Ctx; side: Side; setSel: (s: string) => void; setSide: (s: Side) => void; go: (p: string) => void }) {
  const [ask, setAsk] = useState(''), [svg, setSvg] = useState(''), f = useRef<HTMLInputElement>(null), [msg, setMsg] = useState('');
  useEffect(() => { let on = true; setSvg(''); if (l?.artId) void artBlob(l.artId).then(async (b) => { if (on && b?.type.includes('svg') && b.size < 60000) { const t = await b.text(); if (on) setSvg(t); } }); return () => { on = false; }; }, [l?.artId]);
  const dr = useDraw(async (b) => { if (!l) return; const id = await addArt(b); patch(l.id, { artId: id }); setAsk(''); });
  const add = async (file?: File) => { if (!file) return; try { const id = await addArt(file), x = newLayer(d, side === 'back' && shapeOf(d.family, 'back').spots.fullBack ? 'fullBack' : 'center', { artId: id, name: file.name.replace(/\.\w+$/, '').slice(0, 40), tech: techsOf(blankOf(d))[0], inks: 8, removeBg: true }); edit((q) => ({ ...q, layers: [...q.layers, x] })); setSel(x.id); setSide(x.side); setMsg(''); } catch { setMsg('That picture could not be opened. Save it as PNG or JPG and try again.'); } };
  const src = l && sourceOf(l, ctx), pic = useMemo(() => { if (!src) return ''; const c = document.createElement('canvas'), k = 420 / Math.max(src.width, src.height); c.width = src.width * k; c.height = src.height * k; c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL(); }, [src]);
  return <>{pic && <div className="proof" style={{ background: d.colors.body }}><img src={pic} alt={l!.name} /></div>}
    {d.dream && <p>“{d.dream}”</p>}
    {(onServer ? l?.artId && d.dream && src : svg && dr.can) && <><Field label="Change the drawing"><textarea id="change" rows={2} maxLength={600} value={ask} placeholder="Make the moon gold and add three stars" onChange={(e) => setAsk(e.target.value)} /></Field><div className="row"><button disabled={dr.busy || ask.trim().length < 3} onClick={() => dr.run({ idea: ask.trim(), style: '', colors: brand.colors, cloth: d.colors.body, before: svg, picture: onServer ? smallCopy(src!) : undefined })}>{dr.busy ? 'Drawing...' : 'Redraw it'}</button>{dr.busy && <button onClick={dr.stop}>Stop</button>}</div></>}
    {dr.say && <p className="note" role="status">{dr.say}</p>}{msg && <p className="note bad" role="status">{msg}</p>}
    {l?.kind === 'image' && <label className="check"><input id="removebg" type="checkbox" checked={l.removeBg} onChange={(e) => patch(l.id, { removeBg: e.target.checked })} />Remove plain background</label>}
    <div className="row"><button onClick={() => f.current?.click()}>Add another picture</button><button className="quiet" onClick={() => go('studio')}>Add words or effects in the Studio</button></div><input ref={f} hidden type="file" accept="image/*" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ''; }} /></>;
}

function ProductStep({ d, l, brand, ctx, setSide }: { d: Design; l?: Layer; brand: Brand; ctx: Ctx; setSide: (s: Side) => void }) {
  const [pics, setPics] = useState<Partial<Record<Family, string>>>({}), b = blankOf(d), ready = d.layers.every((x) => sourceOf(x, ctx)), key = [ready, d.colors.body, ...d.layers.map((x) => [x.artId, x.text, x.removeBg, x.hidden].join())].join('|'), list = podBlanks(d.family), techs = techsOf(b);
  const on_ = (q: Design, f: Family) => { const k = pickBlank(f), n = onBlank(f === q.family ? q : moveTo(q, f), k); return n.family === 'cap' && techsOf(k).includes('embroidery') ? { ...n, layers: n.layers.map((x) => (x.tag ? x : { ...x, tech: 'embroidery' as const, inks: Math.min(x.inks, 6) })) } : n; };
  useEffect(() => { if (!ready) return; let dead = false; const run = async (i: number) => { if (dead || i >= PRODUCTS.length) return; const f = PRODUCTS[i], x = on_(d, f); try { await preload(x); const u = thumb(x, ctx, undefined, 0.35); if (u && !dead) setPics((p) => ({ ...p, [f]: u })); } catch { /* preview only */ } setTimeout(() => void run(i + 1), 12); }; const t = setTimeout(() => void run(0), 300); return () => { dead = true; clearTimeout(t); }; }, [key]);
  const spots = { ...shapeOf(d.family, 'front').spots, ...Object.fromEntries(Object.entries(shapeOf(d.family, 'back').spots).filter(([, v]) => v.side === 'back')) };
  const place = (k: string) => { if (!l) return; const p = spots[k]; patch(l.id, { side: p.side, zone: p.zone, x: p.x, y: p.y, w: p.w * ppi(d, p.side), rot: 0 }); setSide(p.side); };
  return <><h3>Put it on</h3><div className="techs where">{PRODUCTS.map((f) => <button key={f} aria-pressed={d.family === f} onClick={() => f !== d.family && edit((q) => on_(q, f))}>{pics[f] ? <img src={pics[f]} alt="" /> : <i style={{ background: 'var(--soft)' }} />}<span>{FAMILIES[f].label}</span></button>)}</div>
    {list.length > 0 && <Field label="Exact garment" hint={b ? `${b.material || 'Material not listed'}. Sizes ${b.sizes[0]} to ${b.sizes.at(-1)}.` : undefined}><select id="blank" value={d.blankId ?? ''} onChange={(e) => edit((q) => onBlank(q, list.find((x) => x.id === +e.target.value)))}>{!b && <option value="">Pick one</option>}{list.map((x) => <option key={x.id} value={x.id}>{x.brand} {x.title.split('|')[0].trim()}, {money(x.from)}</option>)}</select></Field>}
    {b && b.colors.length > 0 && <><h3>Color</h3><Swatches label="Stock colors" value={d.colors.body} options={b.colors} onPick={(c) => { const x = b.colors.some(([, h]) => h === c) ? c : onBlank({ ...d, colors: { ...d.colors, body: c } }, b).colors.body; edit((q) => ({ ...q, colors: { body: x, sleeve: x, trim: x } })); }} /></>}
    {l && <><h3>{d.layers.length > 1 ? `Where ${l.name || 'the art'} goes` : 'Where it goes'}</h3><div className="chips">{Object.keys(spots).map((k) => <button key={k} onClick={() => place(k)}>{spotName(d.family, k)}</button>)}</div>
      <Range label="Width" min={1} max={14} step={0.125} value={Math.min(14, inches(l, d))} show={inchFmt(inches(l, d))} onChange={(v) => patch(l.id, { w: v * ppi(d, l.side) })} />
      {techs.length > 1 && <div className="chips" role="group" aria-label="How">{techs.map((t) => <button key={t} aria-pressed={l.tech === t} onClick={() => patch(l.id, { tech: t })}>{TECHS.find((x) => x.id === t)!.label}</button>)}</div>}</>}</>;
}

function SiteStep({ d }: { d: Design }) {
  const pick = d.pod?.site || 'printful'; return <><h3>Who prints and ships it</h3><div className="routes">{SITES.map((x) => <button key={x.id} aria-pressed={pick === x.id} onClick={() => edit((q) => ({ ...q, pod: { ...q.pod, site: x.id } }))}><b>{x.name}</b><span>{x.best}</span><span>{x.watch}</span></button>)}</div>
    <p className="note">Each one can connect to a Shopify store. You need your own account there, and terms change, so check their site.</p></>;
}

export async function copy(t: string) { try { await navigator.clipboard.writeText(t); return true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } }
function SendStep({ d, brand, ctx, block }: { d: Design; brand: Brand; ctx: Ctx; block: string | null }) {
  const site = siteOf(d.pod?.site), words = listing(d, brand), files = podFiles(d, site, ctx), cost = costOf(d, 'pod', ctx), checks = review(d, ctx).filter((c) => c.level !== 'tip'), goal = TIERS[brand.tier].margin, [say, setSay] = useState(''), [link, setLink] = useState(d.pod?.link || ''), keep = d.retail - cost.unit, good = httpsLink(link);
  const out = async (what: string, f: () => Promise<boolean>) => { setSay(`Preparing ${what}...`); await new Promise((q) => setTimeout(q, 30)); try { setSay((await f()) ? `${what} saved.` : 'Cancelled.'); } catch (e) { setSay(`Could not make ${what}: ${(e as Error).message}`); } };
  const photo = (sd: Side) => out(`${sd} photo`, async () => { await preload(d); const c = document.createElement('canvas'); if (!render(c, d, sd, ctx, { scale: 2.2, bg: brand.colors[0] })) throw new Error('the picture could not be drawn'); return saveFile(`${slug(d.name)}-${sd}.jpg`, await blobOf(c, 'image/jpeg', 0.92)); });
  const put = (what: string, t: string) => async () => setSay((await copy(t)) ? `${what} copied.` : 'Copying is blocked here. Select the words and copy them by hand.');
  if (block) return <><h3>Not ready to send</h3><p className="note bad">{block} Go back to Product to fix it.</p></>;
  return <><div className="profit" style={{ background: brand.colors[0], color: on(brand.colors[0]) }}><strong>{money(keep)}</strong><span>kept on each sale before shipping, fees and ads. It costs about {money(cost.unit)} to make{site.id === 'printful' ? `, from Printful's catalog on ${CATALOG.fetched}` : `. That is Printful's price, so check ${site.name}'s own`}.</span></div>
    <Field label="Your price"><Num id="retail" value={d.retail} onChange={(v) => edit((q) => ({ ...q, retail: v }))} /></Field>{keep < d.retail * goal - 0.01 && <button onClick={() => edit((q) => ({ ...q, retail: suggestRetail(cost.unit, brand) }))}>Price it at {money(suggestRetail(cost.unit, brand))} to keep {Math.round(goal * 100)}%</button>}
    {checks.length > 0 && <ul className="checks">{checks.map((c, i) => <li key={i} className={c.level}><b>{c.level === 'stop' ? 'Fix' : 'Watch'}</b>{c.text}</li>)}</ul>}
    {site.id === 'printful' && (onServer ? <Direct d={d} brand={brand} ctx={ctx} stop={checks.some((c) => c.level === 'stop')} /> : <p className="note">On your own server version, this step sends the product for you.</p>)}
    <ol className="send"><li><h3>Save the art</h3><small>{files.some((f) => f.id === 'front' || f.id === 'back') ? `${site.file}. ` : 'Art only, real size at 300 DPI. '}See-through background, sized for {site.name}.</small><div className="row">{files.map((f) => <button key={f.id} className="main" onClick={() => out(f.label, async () => saveFile(`${slug(d.name)}-${slug(site.name)}-${slug(f.label)}.png`, await pngAt300(f.make())))}>{f.label}</button>)}</div></li>
      <li><h3>Save the photos</h3><div className="row"><button onClick={() => photo('front')}>Front photo</button><button onClick={() => photo('back')}>Back photo</button></div></li>
      <li><h3>Copy the listing</h3><p className="words"><b>{words.title}</b>{'\n'}{words.text}</p><div className="row"><button onClick={put('Title', words.title)}>Title</button><button onClick={put('Description', words.text)}>Description</button><button onClick={put('Tags', words.tags)}>Tags</button></div></li>
      <li><h3>Finish it on {site.name}</h3><ul className="how">{stepsFor(site, d).map((t) => <li key={t}>{t}</li>)}</ul><a className="go" href={site.open} target="_blank" rel="noopener">Open {site.name}</a></li>
      <li><h3>Bring the link back</h3><Field label="Product link" hint={link && !good ? 'Paste the full link, starting with https://' : 'Marks it live here and links it from Products.'}><input id="podlink" type="url" value={link} placeholder="https://" onChange={(e) => setLink(e.target.value)} /></Field><div className="row"><button disabled={!good || good === d.pod?.link} onClick={() => { edit((q) => ({ ...q, status: 'live', pod: { ...q.pod, site: site.id, link: good } })); setSay('Marked live.'); }}>Mark it live</button></div></li></ol>
    {say && <p className="note stick" role="status">{say}</p>}</>;
}
