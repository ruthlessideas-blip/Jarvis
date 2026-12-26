import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shapeOf, SPOT_LABELS } from '../lib/garments.ts';
import { aspectOf, frameOf, glError, render, type Ctx } from '../lib/render.ts';
import { edit, gesture } from '../lib/store.ts';
import type { Design, Layer, Side } from '../lib/types.ts';

const snap = (r: number) => { r = ((((r + 180) % 360) + 360) % 360) - 180; for (const s of [0, 90, -90, 180, -180]) if (Math.abs(r - s) < 4) return s === -180 ? 180 : s; return r; };
export function Stage({ d, side, ctx, sel, onSel, onAdd }: { d: Design; side: Side; ctx: Ctx; sel: string; onSel: (id: string) => void; onAdd?: (spot: string) => void }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), drag = useRef(false), [bad, setBad] = useState(''), [wait, setWait] = useState(false), [act, setAct] = useState(false), settle = useRef(0), now = useRef(d), fingers = useRef(new Map<number, number[]>()), pinch = useRef(false); now.current = d;
  const draw = (fast: boolean) => { try { if (!cv.current) return; const ok = render(cv.current, d, side, ctx, { scale: 1.4, fast }); if (!ok && glError) setBad(glError); setWait(!ok); } catch (e) { setBad((e as Error).message); } };
  useLayoutEffect(() => { const f = requestAnimationFrame(() => draw(true)); clearTimeout(settle.current); if (!drag.current) settle.current = window.setTimeout(() => draw(false), 60); return () => cancelAnimationFrame(f); });
  useEffect(() => () => gesture(false), []);
  useEffect(() => { const r = () => draw(false); document.fonts?.addEventListener('loadingdone', r); return () => document.fonts?.removeEventListener('loadingdone', r); });
  const l = d.layers.find((x) => x.id === sel && x.side === side && !x.hidden), pi = shapeOf(d.family, side).perInch;
  const f = frameOf(d, side), W = f.w, H = f.h;
  /** Picture position to garment position, as this layer sees it, and back. */
  const into = (q: Layer, [x, y]: number[]) => { const p = f.place(q), a = (-p.rot * Math.PI) / 180, u = x - p.x, v = y - p.y; return [(u * Math.cos(a) - v * Math.sin(a)) / (p.s * (p.kx ?? 1)) + p.gx, (u * Math.sin(a) + v * Math.cos(a)) / p.s + p.gy]; };
  const onto = (q: Layer) => { const p = f.place(q), a = (p.rot * Math.PI) / 180, u = (q.x - p.gx) * p.s * (p.kx ?? 1), v = (q.y - p.gy) * p.s; return { x: p.x + u * Math.cos(a) - v * Math.sin(a), y: p.y + u * Math.sin(a) + v * Math.cos(a), w: q.w * p.s, rot: q.rot + p.rot }; };
  const pt = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const hit = (px: number, py: number) => [...d.layers].reverse().find((q) => { if (q.side !== side || q.hidden) return false; const [x, y] = into(q, [px, py]), a = (-q.rot * Math.PI) / 180, dx = x - q.x, dy = y - q.y, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a), h = q.w * aspectOf(q, ctx); return Math.abs(u) < q.w / 2 + 8 && Math.abs(v) < h / 2 + 8; });
  const start = (e: React.PointerEvent, mode: 'move' | 'size' | 'turn') => {
    fingers.current.set(e.pointerId, pt(e)); if (fingers.current.size > 1) { e.preventDefault(); e.stopPropagation(); if (fingers.current.size === 2) two(); return; } pinch.current = false;
    const at = pt(e), t = mode === 'move' ? (l && hitIs(l.id, at[0], at[1]) ? l : hit(at[0], at[1])) : l; if (!t) { if (e.pointerType !== 'touch') onSel(''); return; } const [x, y] = into(t, at), arm = f.person && t.zone === 'sleeves';
    e.preventDefault(); e.stopPropagation(); onSel(t.id); drag.current = true; gesture(true); setAct(true); const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    const d0 = Math.hypot(x - t.x, y - t.y) || 1, a0 = Math.atan2(y - t.y, x - t.x);
    const mv = (ev: PointerEvent) => { if (pinch.current || ev.pointerId !== e.pointerId) return; const [a, b] = into(t, pt(ev)); edit((q) => ({ ...q, layers: q.layers.map((k) => { if (k.id !== t.id) return k; if (mode === 'size') return { ...k, w: Math.max(14, Math.min(1100, (t.w * Math.hypot(a - t.x, b - t.y)) / d0)) }; if (mode === 'turn') { return { ...k, rot: snap(t.rot + ((Math.atan2(b - t.y, a - t.x) - a0) * 180) / Math.PI) }; } let nx = t.x + a - x; if (arm) nx = t.x < 500 ? Math.min(499, nx) : Math.max(501, nx); else if (Math.abs(nx - 500) < 7) nx = 500; return { ...k, x: nx, y: t.y + b - y }; }) })); };
    const end = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; if (!pinch.current) { drag.current = false; gesture(false); setAct(false); } el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); draw(false); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };
  /** Two fingers move, size and turn the art together, wherever they land on the picture. */
  const base = useRef<{ t: Layer; at: number[]; len: number; ang: number }>(undefined);
  const span = () => { const [a, b] = [...fingers.current.values()]; return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], len: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  const two = () => { const on = now.current.layers.filter((q) => q.side === side && !q.hidden), t = on.find((q) => q.id === sel) || on.at(-1); if (!t) return; onSel(t.id); if (!drag.current) gesture(true); setAct(true); pinch.current = drag.current = true; const s = span(); base.current = { t, at: into(t, s.mid), len: s.len, ang: s.ang }; };
  const finger = (e: React.PointerEvent) => { if (!fingers.current.has(e.pointerId)) return; fingers.current.set(e.pointerId, pt(e)); const b = base.current; if (!pinch.current || !b || fingers.current.size !== 2) return; const s = span(), { t } = b, [x, y] = into(t, s.mid);
    let nx = t.x + x - b.at[0]; if (f.person && t.zone === 'sleeves') nx = t.x < 500 ? Math.min(499, nx) : Math.max(501, nx); else if (Math.abs(nx - 500) < 7) nx = 500;
    edit((q) => ({ ...q, layers: q.layers.map((k) => (k.id === t.id ? { ...k, x: nx, y: t.y + y - b.at[1], w: Math.max(14, Math.min(1100, (t.w * s.len) / b.len)), rot: snap(t.rot + ((s.ang - b.ang) * 180) / Math.PI) } : k)) })); };
  const lift = (e: React.PointerEvent) => { const was = pinch.current, had = fingers.current.delete(e.pointerId); if (had && was && fingers.current.size < 2) { base.current = undefined; drag.current = false; gesture(false); setAct(false); draw(false); } else if (had && !was && e.type === 'pointerup' && e.pointerType === 'touch' && !drag.current && !fingers.current.size && !hit(...(pt(e) as [number, number]))) onSel(''); };
  const hitIs = (id: string, x: number, y: number) => { const q = hit(x, y); if (q?.id === id) return true; if (!l) return false; const [a, b] = into(l, [x, y]); return Math.hypot(a - l.x, b - l.y) < l.w * 0.3; };
  const key = (e: React.KeyboardEvent) => { if (!l) return; const s = (e.shiftKey ? 1 : 0.125) * pi, m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }; if (m[e.key]) { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.map((k) => (k.id === l.id ? { ...k, x: k.x + m[e.key][0], y: k.y + m[e.key][1] } : k)) })); } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.filter((k) => k.id !== l.id) })); } if (e.key === 'Escape') onSel(''); };
  if (bad) return <div className="stagebox bad"><p>{bad}</p></div>;
  const o = l && onto(l), px = (cv.current?.clientWidth || W) / W, others = act ? [] : d.layers.filter((q) => q.side === side && !q.hidden && q.id !== l?.id),
    // Places to tap: each puts the chosen art there, or asks for a picture when none is chosen. Ones already under art are left out.
    mover = l || (onAdd ? undefined : d.layers.find((q) => !q.hidden)), free = act || (!mover && !onAdd) ? [] : Object.entries(shapeOf(d.family, side).spots).filter(([, p]) => p.side === side && !d.layers.some((q) => q.side === side && !q.hidden && Math.abs(p.x - q.x) < q.w / 2 + 34 && Math.abs(p.y - q.y) < (q.w * aspectOf(q, ctx)) / 2 + 34)).map(([k, p]) => ({ k, p, at: onto({ x: p.x, y: p.y, w: 0, rot: 0, zone: p.zone, side } as Layer) })).filter((s, i, a) => s.at.x > 0 && s.at.x < W && s.at.y > 0 && s.at.y < H && !a.slice(0, i).some((b) => Math.hypot(b.at.x - s.at.x, b.at.y - s.at.y) * ((cv.current?.clientWidth || W) / W) < 46)),
    tap = (k: string) => { const p = shapeOf(d.family, side).spots[k]; if (!mover) return onAdd!(k); edit((q) => ({ ...q, layers: q.layers.map((x) => (x.id === mover.id ? { ...x, side, zone: d.photoId ? 'all' : p.zone, x: p.x, y: p.y, w: p.w * pi, rot: k === 'sleeve' && d.family !== 'cap' ? -12 : 0 } : x)) })); onSel(mover.id); },
    low = !!o && (o.y - (o.w * aspectOf(l, ctx)) / 2) * px < 44;
  return (
    <div className={'stagebox' + (f.person ? ' person' : '')} ref={box} tabIndex={0} role="application" aria-label={`${d.name}, ${side}. Drag artwork to move it. Arrow keys nudge the selected artwork.`} onKeyDown={key} onPointerDown={(e) => start(e, 'move')} onPointerMove={finger} onPointerUp={lift} onPointerCancel={lift} style={{ aspectRatio: `${W}/${H}`, ...(l || d.layers.some((q) => q.side === side) ? {} : { touchAction: 'auto' }) }}>
      <canvas ref={cv} />
      {wait && <p className="wait" role="status">Opening the photo...</p>}
      {others.map((q) => { const b = onto(q); return <div key={q.id} className="other" style={{ left: `${(b.x / W) * 100}%`, top: `${(b.y / H) * 100}%`, width: `${(b.w / W) * 100}%`, aspectRatio: String(1 / aspectOf(q, ctx)), transform: `translate(-50%,-50%) rotate(${b.rot}deg)` }} />; })}
      {free.map(({ k, at }) => <button key={k} className={'spot' + (mover ? '' : ' plus')} style={{ left: `${(at.x / W) * 100}%`, top: `${(at.y / H) * 100}%` }} aria-label={mover ? `Move the art to ${SPOT_LABELS[k] || k}` : `Add a picture at ${SPOT_LABELS[k] || k}`} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onClick={() => tap(k)}><i /><b>{SPOT_LABELS[k] || k}</b></button>)}
      {l && o && <div className={'sel' + (o.w * px < 96 ? ' tiny' : '')} style={{ left: `${(o.x / W) * 100}%`, top: `${(o.y / H) * 100}%`, width: `${(o.w / W) * 100}%`, aspectRatio: String(1 / aspectOf(l, ctx)), transform: `translate(-50%,-50%) rotate(${o.rot}deg)` }}>
        <i className={low ? 'turn low' : 'turn'} onPointerDown={(e) => start(e, 'turn')} />{['nw', 'ne', 'se', 'sw'].map((c) => <i key={c} className={c} onPointerDown={(e) => start(e, 'size')} />)}
        <b>{(l.w / pi).toFixed(1)} × {((l.w * aspectOf(l, ctx)) / pi).toFixed(1)} in</b></div>}
    </div>
  );
}
