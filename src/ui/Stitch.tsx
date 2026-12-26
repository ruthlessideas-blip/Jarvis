import { useEffect, useState } from 'react';
import { FAMILIES, fitOf, shapeOf } from '../lib/garments.ts';
import { defaultFabric, thumb, type Ctx } from '../lib/render.ts';
import { joinBlock, kindOf, KINDS, MAX_PIECES } from '../lib/stitch.ts';
import { looksFor, preload } from '../lib/people.ts';
import { edit, uid } from '../lib/store.ts';
import type { Brand, Design, Fabric, Family, Finish, Piece, PieceKind, Wash } from '../lib/types.ts';
import { Field, Range, Swatches } from './bits.tsx';
import { FABRICS, moveTo, WASHES } from './Studio.tsx';

const FINISHES: [Finish, string, string][] = [['flatlock', 'Flatlock zigzag', 'Lies flat and stretches. The usual choice for knits.'], ['clean', 'Clean seam', 'Hidden inside, only a fold line shows.'], ['overlock', 'Exposed overlock', 'Thread wraps the edge on the outside, on purpose.'], ['raw', 'Raw edge', 'Cut edges left to fray. Add a stay stitch so it stops.'], ['tape', 'Taped seam', 'A strip of twill or nylon covers the join.']];
const upd = (id: string, p: Partial<Piece>) => edit((d) => ({ ...d, pieces: (d.pieces || []).map((x) => (x.id === id ? { ...x, ...p } : x)) }));
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const makePiece = (brand: Brand, family: Family, kind: PieceKind, base: Design['colors']): Piece => { const c = brand.colors.find((x, i) => i !== 1 && x !== base.body) || '#8a8a8a', k = kindOf(kind); return { id: uid(), family, colors: { body: c, sleeve: c, trim: c }, fabric: defaultFabric(family), wash: 'none', kind, pos: k.pos?.[2] ?? 0, angle: k.angle ?? 0 }; };
const Families = () => <>{[...new Set(Object.values(FAMILIES).map((x) => x.group))].map((g) => <optgroup key={g} label={g}>{Object.entries(FAMILIES).filter(([, v]) => v.group === g).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</optgroup>)}</>;

export function Stitch({ d, brand, brands, ctx }: { d: Design; brand: Brand; brands: Brand[]; ctx: Ctx }) {
  const ps = d.pieces || [], [on, setOn] = useState(ps[0]?.id || ''), p = ps.find((x) => x.id === on) || ps[0], base = fitOf(d.family);
  const add = (family: Family, kind: PieceKind = 'right') => { const ok = joinBlock(kind, base, fitOf(family)) ? 'right' : kind, x = makePiece(brand, family, ok, d.colors); edit((q) => ({ ...q, pieces: [...(q.pieces || []), x] })); setOn(x.id); };
  const swap = () => p && edit((q) => { const m = moveTo(q, p.family); return { ...m, colors: p.colors, fabric: p.fabric, wash: p.wash, pieces: q.pieces!.map((x) => (x.id === p.id ? { ...x, family: q.family, colors: q.colors, fabric: q.fabric, wash: q.wash } : x)) }; });
  const shuffle = () => { const fam = pick((d.pieces?.length || 0) >= 0 ? (['hoodie', 'tee', 'crewneck', 'longsleeve', 'jacket', 'ziphoodie', 'jersey', 'varsity'] as Family[]) : []), kinds = KINDS.filter((k) => !joinBlock(k.id, base, fitOf(fam))), k = pick(kinds), x = makePiece(brand, fam, k.id, d.colors), c = brand.colors.filter((v) => v !== d.colors.body); x.colors = { body: pick(c), sleeve: pick(c), trim: pick(c) }; edit((q) => ({ ...q, pieces: [x] })); setOn(x.id); };
  if (d.photoId) return <div className="pane"><p className="note">Stitching works on the built-in garments. Go to Garment and choose Back to drawn garment to use it.</p></div>;
  const kit = brands.flatMap((b) => b.colors.map((c, i) => [`${b.name} ${i + 1}`, c] as [string, string])).concat([['White', '#ffffff'], ['Black', '#111111'], ['Heather gray', '#b9babd']]), K = p && kindOf(p.kind), block = p && joinBlock(p.kind, base, fitOf(p.family));
  const paint = (k: keyof Design['colors']) => (c: string) => p && upd(p.id, { colors: k === 'body' ? { body: c, sleeve: p.colors.sleeve === p.colors.body ? c : p.colors.sleeve, trim: p.colors.trim === p.colors.body ? c : p.colors.trim } : { ...p.colors, [k]: c } });
  return <div className="pane">
    {!ps.length && <p>Sew any garment onto this {FAMILIES[d.family].label.toLowerCase()}: half and half, sleeves only, a new hood, a jumpsuit, whatever you can cut.</p>}
    <div className="row"><select id="addpiece" aria-label="Sew on another garment" value="" disabled={ps.length >= MAX_PIECES} onChange={(e) => e.target.value && add(e.target.value as Family)}><option value="">{ps.length >= MAX_PIECES ? `${MAX_PIECES} pieces is the limit` : 'Sew on another garment...'}</option><Families /></select><button onClick={shuffle}>Shuffle a mix</button></div>
    {ps.length > 0 && <ul className="layers">{ps.map((x) => <li key={x.id} aria-current={x.id === p?.id}><button className="pick" onClick={() => setOn(x.id)}><b>{FAMILIES[x.family].label}</b><span>{kindOf(x.kind).label}</span></button><button className="quiet" aria-label={`Unpick ${FAMILIES[x.family].label}`} onClick={() => edit((q) => { const l = q.pieces!.filter((y) => y.id !== x.id); return { ...q, pieces: l.length ? l : undefined }; })}>Unpick</button></li>)}</ul>}
    {p && K && <>
      <div className="two"><Field label="Garment"><select id="piecefamily" value={p.family} onChange={(e) => { const f = e.target.value as Family; upd(p.id, { family: f, fabric: defaultFabric(f), ...(joinBlock(p.kind, base, fitOf(f)) ? { kind: 'right' as const, pos: 0, angle: 0 } : {}) }); }}><Families /></select></Field><div className="field"><span>Order</span><button onClick={swap}>Swap with main</button></div></div>
      <h3>Where it goes</h3><Where d={d} p={p} ctx={ctx} />
      {block && <p className="note bad">{block}.</p>}
      {K.pos && <Range label={['center', 'panels'].includes(p.kind) ? 'Panel width' : 'Move the seam'} min={K.pos[0]} max={K.pos[1]} step={0.01} value={p.pos} show={['center', 'panels'].includes(p.kind) ? `${((p.pos * 2 * base.bw) / (p.kind === 'panels' ? 2 : 1) / shapeOf(d.family, 'front').perInch).toFixed(1)} in` : p.pos === 0 ? 'Middle' : `${Math.round(p.pos * 100)}`} onChange={(v) => upd(p.id, { pos: Math.abs(v) < 0.025 ? 0 : v })} />}
      {K.angle != null && <Range label="Seam angle" min={0} max={359} value={p.angle} show={`${Math.round(p.angle)}°`} onChange={(v) => upd(p.id, { angle: v })} />}
      <h3>{FAMILIES[p.family].label} color</h3><Swatches label="Piece body color" value={p.colors.body} options={kit} onPick={paint('body')} />
      <h3>Its sleeves and panels</h3><Swatches label="Piece sleeve color" value={p.colors.sleeve} options={kit} onPick={paint('sleeve')} />
      <h3>Its ribs and trim</h3><Swatches label="Piece trim color" value={p.colors.trim} options={kit} onPick={paint('trim')} />
      <div className="two"><Field label="Fabric"><select id="piecefabric" value={p.fabric} onChange={(e) => upd(p.id, { fabric: e.target.value as Fabric })}>{FABRICS.map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}</select></Field><Field label="Finish"><select id="piecewash" value={p.wash} onChange={(e) => upd(p.id, { wash: e.target.value as Wash })}>{WASHES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field></div>
      <h3>The seam</h3><div className="chips">{FINISHES.map(([k, n]) => <button key={k} aria-pressed={(d.seam?.finish || 'flatlock') === k} onClick={() => edit((q) => ({ ...q, seam: { thread: q.seam?.thread || '#f4f1ea', finish: k } }))}>{n}</button>)}</div>
      <small>{FINISHES.find(([k]) => k === (d.seam?.finish || 'flatlock'))![2]}</small>
      {d.seam?.finish !== 'clean' && <Swatches label="Thread or tape color" value={d.seam?.thread || '#f4f1ea'} options={kit} onPick={(c) => edit((q) => ({ ...q, seam: { finish: q.seam?.finish || 'flatlock', thread: c } }))} />}
      <p className="note">Stitched pieces cannot be printed on demand. A rework studio or a factory sews them; see Make it.</p></>}
  </div>;
}

/** Every way to join the pair, drawn with the real design. */
function Where({ d, p, ctx }: { d: Design; p: Piece; ctx: Ctx }) {
  const [pics, setPics] = useState<Record<string, string>>({}), base = fitOf(d.family), add = fitOf(p.family), key = JSON.stringify([d.family, d.colors, d.model === 'flat', p.family, p.colors]);
  useEffect(() => { let dead = false; const list = KINDS.filter((k) => !joinBlock(k.id, base, add)), one = (k: (typeof KINDS)[number]): Design => ({ ...d, layers: [], seam: d.seam, pieces: [{ ...p, kind: k.id, pos: k.pos?.[2] ?? 0, angle: k.angle ?? 0 }] });
    const run = (i: number) => { if (dead || i >= list.length) return; const u = thumb(one(list[i]), ctx, 'front', 0.5); if (u) setPics((q) => ({ ...q, [list[i].id]: u })); setTimeout(() => run(i + 1), 15); };
    const t = setTimeout(() => { if (looksFor(one(KINDS[0])).length) preload(one(KINDS[0])).then(() => run(0), () => {}); else run(0); }, 400); return () => { dead = true; clearTimeout(t); }; }, [key]);
  return <div className="techs where">{KINDS.map((k) => { const no = joinBlock(k.id, base, add); return no ? null : <button key={k.id} aria-pressed={p.kind === k.id} onClick={() => upd(p.id, { kind: k.id, pos: k.pos?.[2] ?? 0, angle: k.angle ?? 0 })}>{pics[k.id] ? <img src={pics[k.id]} alt="" /> : <i style={{ background: p.colors.body }} />}<span>{k.label}</span></button>; })}</div>;
}
