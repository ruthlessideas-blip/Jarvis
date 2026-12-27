import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cropOf, gap, gapText, ppi, printArea, sideOf, spotsIn, lean } from '../lib/blanks.ts';
import { fitOf, shapeOf, spotName } from '../lib/garments.ts';
import { aspectOf, frameOf, glError, render, viewOf, type Ctx } from '../lib/render.ts';
import { edit, gesture } from '../lib/store.ts';
import { inNear, nearShot } from '../lib/people.ts';
import type { Design, Layer, TagAt, View } from '../lib/types.ts';

const snap = (r: number) => { r = ((((r + 180) % 360) + 360) % 360) - 180; for (const s of [0, 90, -90, 180, -180]) if (Math.abs(r - s) < 4) return s === -180 ? 180 : s; return r; };
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
/** `view` may be a close-up of a sleeve, the neck or the hem: the same garment, moved nearer. */
export function Stage({ d: d0, view, ctx, sel, onSel, onAdd, onTag, area, alert }: { d: Design; view: View; ctx: Ctx; sel: string; onSel: (id: string) => void; onAdd?: (spot: string) => void; onTag?: (at: TagAt) => void; area?: boolean; alert?: string }) {
  const side = sideOf(view), real = !!nearShot(d0, view), crop = real ? null : cropOf(d0, view), d = crop ? { ...d0, model: 'flat' } : d0, [lines, setLines] = useState<{ x?: number; y?: number }>({});
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), drag = useRef(false), [bad, setBad] = useState(''), [wait, setWait] = useState(false), [act, setAct] = useState(false), settle = useRef(0), now = useRef(d), fingers = useRef(new Map<number, number[]>()), pinch = useRef(false); now.current = d;
  const draw = (fast: boolean) => { try { if (!cv.current) return; const ok = render(cv.current, d, side, ctx, { scale: crop ? (touch ? 1.9 : 2.4) : 1.4, fast, view: real ? view : side }); if (!ok && glError) setBad(glError); setWait(!ok); } catch (e) { setBad((e as Error).message); } };
  useLayoutEffect(() => { const f = requestAnimationFrame(() => draw(true)); clearTimeout(settle.current); if (!drag.current) settle.current = window.setTimeout(() => draw(false), 60); return () => cancelAnimationFrame(f); });
  useEffect(() => () => gesture(false), []);
  useEffect(() => { const r = () => draw(false); document.fonts?.addEventListener('loadingdone', r); return () => document.fonts?.removeEventListener('loadingdone', r); });
  const f = frameOf(d, side, real ? view : side), W = f.w, H = f.h, seen = (q: Layer) => q.side === side && !q.hidden && (f.near ? inNear(view, q, d.family) : !(q.zone === 'neck' && (f.person || (d.photoId && side === 'front'))));
  const l = d.layers.find((x) => x.id === sel && seen(x)), pi = ppi(d, side);
  // A close-up is the whole picture made larger and slid so the part in question fills the frame.
  const vw = viewOf(d, side), cr = crop && [crop[0] * vw.k + vw.x, crop[1] * vw.k + vw.y, crop[2] * vw.k, crop[3] * vw.k], zoom = cr ? Math.min(W / cr[2], H / cr[3]) : 1, slide = cr ? { width: `${zoom * 100}%`, height: `${zoom * 100}%`, left: `${50 - ((cr[0] + cr[2] / 2) / W) * zoom * 100}%`, top: `${50 - ((cr[1] + cr[3] / 2) / H) * zoom * 100}%` } : undefined;
  /** Pulls art onto the center line, a named spot, or the middle of other art when it is close. */
  const pull = (t: Layer, x: number, y: number): [number, number] => {
    if (f.person && t.zone === 'sleeves') { setLines({}); return [t.x < 500 ? Math.min(499, x) : Math.max(501, x), y]; } const near = 7 / zoom, mates = d.layers.filter((q) => q.id !== t.id && seen(q)), sp = Object.values(spotsIn(d, view)), best = (v: number, to: number[]) => to.filter((q) => Math.abs(q - v) < near).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0];
    const gx = t.zone === 'sleeves' ? undefined : best(x, [500, ...sp.map((q) => q.x), ...mates.map((q) => q.x)]), gy = best(y, [...sp.map((q) => q.y), ...mates.map((q) => q.y)]); setLines({ x: gx, y: gy }); return [gx ?? x, gy ?? y];
  };
  /** Picture position to garment position, as this layer sees it, and back. */
  const into = (q: Layer, [x, y]: number[]) => { const p = f.place(q), a = (-p.rot * Math.PI) / 180, u = x - p.x, v = y - p.y; return [(u * Math.cos(a) - v * Math.sin(a)) / (p.s * (p.kx ?? 1)) + p.gx, (u * Math.sin(a) + v * Math.cos(a)) / p.s + p.gy]; };
  const onto = (q: Layer) => { const p = f.place(q), a = (p.rot * Math.PI) / 180, u = (q.x - p.gx) * p.s * (p.kx ?? 1), v = (q.y - p.gy) * p.s; return { x: p.x + u * Math.cos(a) - v * Math.sin(a), y: p.y + u * Math.sin(a) + v * Math.cos(a), w: q.w * p.s, rot: q.rot + p.rot }; };
  const pt = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const hit = (px: number, py: number) => [...d.layers].reverse().find((q) => { if (!seen(q)) return false; const [x, y] = into(q, [px, py]), a = (-q.rot * Math.PI) / 180, dx = x - q.x, dy = y - q.y, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a), h = q.w * aspectOf(q, ctx); return Math.abs(u) < q.w / 2 + 8 && Math.abs(v) < h / 2 + 8; });
  const start = (e: React.PointerEvent, mode: 'move' | 'size' | 'turn') => {
    fingers.current.set(e.pointerId, pt(e)); if (fingers.current.size > 1) { e.preventDefault(); e.stopPropagation(); if (fingers.current.size === 2) two(); return; } pinch.current = false;
    const at = pt(e), t = mode === 'move' ? (l && hitIs(l.id, at[0], at[1]) ? l : hit(at[0], at[1])) : l; if (!t) { if (e.pointerType !== 'touch') onSel(''); return; } const [x, y] = into(t, at);
    e.preventDefault(); e.stopPropagation(); onSel(t.id); drag.current = true; gesture(true); setAct(true); const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    const d0 = Math.hypot(x - t.x, y - t.y) || 1, a0 = Math.atan2(y - t.y, x - t.x);
    const mv = (ev: PointerEvent) => { if (pinch.current || ev.pointerId !== e.pointerId) return; const [a, b] = into(t, pt(ev)), to = mode === 'move' ? pull(t, t.x + a - x, t.y + b - y) : [0, 0]; edit((q) => ({ ...q, layers: q.layers.map((k) => { if (k.id !== t.id) return k; if (mode === 'size') return { ...k, w: Math.max(14, Math.min(1100, (t.w * Math.hypot(a - t.x, b - t.y)) / d0)) }; if (mode === 'turn') { return { ...k, rot: snap(t.rot + ((Math.atan2(b - t.y, a - t.x) - a0) * 180) / Math.PI) }; } return { ...k, x: to[0], y: to[1] }; }) })); };
    const end = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; if (!pinch.current) { drag.current = false; gesture(false); setAct(false); setLines({}); } el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); draw(false); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };
  /** Two fingers move, size and turn the art together, wherever they land on the picture. */
  const base = useRef<{ t: Layer; at: number[]; len: number; ang: number }>(undefined);
  const span = () => { const [a, b] = [...fingers.current.values()]; return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], len: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  const two = () => { const on = now.current.layers.filter(seen), t = on.find((q) => q.id === sel) || on.at(-1); if (!t) return; onSel(t.id); if (!drag.current) gesture(true); setAct(true); pinch.current = drag.current = true; const s = span(); base.current = { t, at: into(t, s.mid), len: s.len, ang: s.ang }; };
  const finger = (e: React.PointerEvent) => { if (!fingers.current.has(e.pointerId)) return; fingers.current.set(e.pointerId, pt(e)); const b = base.current; if (!pinch.current || !b || fingers.current.size !== 2) return; const s = span(), { t } = b, [x, y] = into(t, s.mid);
    const [nx, ny] = pull(t, t.x + x - b.at[0], t.y + y - b.at[1]);
    edit((q) => ({ ...q, layers: q.layers.map((k) => (k.id === t.id ? { ...k, x: nx, y: ny, w: Math.max(14, Math.min(1100, (t.w * s.len) / b.len)), rot: snap(t.rot + ((s.ang - b.ang) * 180) / Math.PI) } : k)) })); };
  const lift = (e: React.PointerEvent) => { const was = pinch.current, had = fingers.current.delete(e.pointerId); if (had && was && fingers.current.size < 2) { base.current = undefined; drag.current = false; gesture(false); setAct(false); setLines({}); draw(false); } else if (had && !was && e.type === 'pointerup' && e.pointerType === 'touch' && !drag.current && !fingers.current.size && !hit(...(pt(e) as [number, number]))) onSel(''); };
  const hitIs = (id: string, x: number, y: number) => { const q = hit(x, y); if (q?.id === id) return true; if (!l) return false; const [a, b] = into(l, [x, y]); return Math.hypot(a - l.x, b - l.y) < l.w * 0.3; };
  const key = (e: React.KeyboardEvent) => { if (!l) return; const s = (e.shiftKey ? 1 : 0.125) * pi, m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }; if (m[e.key]) { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.map((k) => (k.id === l.id ? { ...k, x: k.x + m[e.key][0], y: k.y + m[e.key][1] } : k)) })); } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.filter((k) => k.id !== l.id) })); } if (e.key === 'Escape') onSel(''); };
  if (bad) return <div className="stagebox bad"><p>{bad}</p></div>;
  const o = l && onto(l), px = (cv.current?.clientWidth || W * zoom) / W, others = act ? [] : d.layers.filter((q) => seen(q) && q.id !== l?.id), spots = spotsIn(d, view),
    // Places to tap: each puts the chosen art there, or asks for a picture when none is chosen. Ones already under art are left out.
    mover = l?.tag ? undefined : l || (onAdd ? undefined : d.layers.find((q) => !q.hidden && !q.tag)), free = act || l?.tag || (!mover && !onAdd) ? [] : Object.entries(spots).filter(([, p]) => !d.layers.some((q) => seen(q) && Math.abs(p.x - q.x) < q.w / 2 + 34 && Math.abs(p.y - q.y) < (q.w * aspectOf(q, ctx)) / 2 + 34)).filter(([, p]) => !(f.noArms && p.zone === 'sleeves')).map(([k, p]) => ({ k, p, at: onto({ x: p.x, y: p.y, w: 0, rot: 0, zone: p.zone, side } as Layer) })).filter((s, i, a) => s.at.x > 0 && s.at.x < W && s.at.y > (f.top || 0) && s.at.y < H && !a.slice(0, i).some((b) => Math.hypot(b.at.x - s.at.x, b.at.y - s.at.y) * px < 46)),
    tap = (k: string) => { const p = spots[k]; if (!mover) return onAdd!(k); edit((q) => ({ ...q, layers: q.layers.map((x) => (x.id === mover.id ? { ...x, side, zone: d.photoId ? 'all' : p.zone, x: p.x, y: p.y, w: p.w * pi, rot: lean(d, p.zone, p.x) } : x)) })); onSel(mover.id); },
    low = !!o && (o.y - (o.w * aspectOf(l, ctx)) / 2) * px < 44, g = l && gap(l, d, aspectOf(l, ctx)), half = l ? (Math.abs(l.w * Math.sin((l.rot * Math.PI) / 180)) + Math.abs(l.w * aspectOf(l, ctx) * Math.cos((l.rot * Math.PI) / 180))) / 2 : 0,
    // The line from the seam to the art that the measurement describes.
    rule = l && g && !Number.isNaN(g.y) && Math.abs(g.inches) > 0.15 ? [g.y, g.y < l.y ? l.y - half : l.y + half].sort((a, b) => a - b) : null, bar = rule && l && { at: onto({ ...l, y: (rule[0] + rule[1]) / 2, w: 0, rot: 0 }), h: (rule[1] - rule[0]) * f.place(l).s },
    zn = !f.near && (area || (act && l?.zone === 'body' && !l.tag)) && !(d.photoId && side === 'front') ? printArea(d, side) : null, zb = zn && { at: onto({ x: zn.x + zn.w / 2, y: zn.y + zn.h / 2, w: zn.w, rot: 0, zone: 'body', side } as Layer), h: zn.h * f.place({ zone: 'body', x: 500 }).s },
    line = (x?: number, y?: number) => { const q = onto({ ...(l as Layer), x: x ?? 500, y: y ?? 500, w: 0, rot: 0 }); return x != null ? { left: `${(q.x / W) * 100}%` } : { top: `${(q.y / H) * 100}%` }; },
    at = view === 'neck' || view === 'hem' ? view : null, tp = at && onTag && !d.layers.some((q) => q.tag?.at === at) && shapeOf(d.family, side).tags[at], tq = tp && onto({ x: tp.x, y: tp.y, w: 0, rot: 0, zone: tp.zone, side } as Layer);
  return (
    <div className={'stagebox' + (f.person ? ' person' : '') + (cr ? ' near' : '')} tabIndex={0} role="application" aria-label={`${d.name}, ${view === side ? side : 'close-up'}. Drag artwork to move it. Arrow keys nudge the selected artwork.`} onKeyDown={key} onPointerDown={(e) => start(e, 'move')} onPointerMove={finger} onPointerUp={lift} onPointerCancel={lift} style={{ aspectRatio: `${W}/${H}`, ...(l || d.layers.some((q) => q.side === side) ? {} : { touchAction: 'auto' }) }}>
      <div className="world" ref={box} style={slide}><canvas ref={cv} />
      {zb && zn && <div className="zone" style={{ left: `${(zb.at.x / W) * 100}%`, top: `${(zb.at.y / H) * 100}%`, width: `${(zb.at.w / W) * 100}%`, height: `${(zb.h / H) * 100}%`, transform: `translate(-50%,-50%) rotate(${zb.at.rot}deg)` }}><span>{zn.note}, {zn.wIn.toFixed(0)} × {zn.hIn.toFixed(0)} in</span></div>}
      {lines.x != null && l && <div className="guide up" style={line(lines.x)} />}{lines.y != null && l && <div className="guide" style={line(undefined, lines.y)} />}
      {wait && <p className="wait" role="status">Opening the photo...</p>}
      {others.map((q) => { const b = onto(q); return <div key={q.id} className="other" style={{ left: `${(b.x / W) * 100}%`, top: `${(b.y / H) * 100}%`, width: `${(b.w / W) * 100}%`, aspectRatio: String(1 / aspectOf(q, ctx)), transform: `translate(-50%,-50%) rotate(${b.rot}deg)` }} />; })}
      {free.map(({ k, at }) => <button key={k} className={'spot' + (mover ? '' : ' plus')} style={{ left: `${(at.x / W) * 100}%`, top: `${(at.y / H) * 100}%` }} aria-label={mover ? `Move the art to ${spotName(d.family, k)}` : `Add a picture at ${spotName(d.family, k)}`} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onClick={() => tap(k)}><i /><b>{spotName(d.family, k)}</b></button>)}
      {tp && tq && <button className="spot plus" style={{ left: `${(tq.x / W) * 100}%`, top: `${(tq.y / H) * 100}%` }} onPointerDown={(e) => e.stopPropagation()} onClick={() => onTag!(at!)}><i /><b>{at === 'neck' ? 'Add neck label' : fitOf(d.family).kind === 'item' ? 'Add tag' : 'Add hem tag'}</b></button>}
      {bar && <div className="rule" style={{ left: `${(bar.at.x / W) * 100}%`, top: `${(bar.at.y / H) * 100}%`, height: `${(bar.h / H) * 100}%`, transform: `translate(-50%,-50%) rotate(${bar.at.rot}deg)` }} />}
      {l && o && <div className={'sel' + (o.w * px < 96 ? ' tiny' : '')} style={{ left: `${(o.x / W) * 100}%`, top: `${(o.y / H) * 100}%`, width: `${(o.w / W) * 100}%`, aspectRatio: String(1 / aspectOf(l, ctx)), transform: `translate(-50%,-50%) rotate(${o.rot}deg)` }}>
        <i className={low ? 'turn low' : 'turn'} onPointerDown={(e) => start(e, 'turn')} />{['nw', 'ne', 'se', 'sw'].map((c) => <i key={c} className={c} onPointerDown={(e) => start(e, 'size')} />)}
        <b>{(l.w / pi).toFixed(1)} × {((l.w * aspectOf(l, ctx)) / pi).toFixed(1)} in{g && <span>{gapText(g)}</span>}</b></div>}</div>
      {alert && !act && <p className="alarm" role="status">{alert}</p>}
    </div>
  );
}
