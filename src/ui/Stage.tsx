import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shapeOf } from '../lib/garments.ts';
import { aspectOf, frameOf, glError, render, type Ctx } from '../lib/render.ts';
import { edit } from '../lib/store.ts';
import type { Design, Layer, Side } from '../lib/types.ts';

export function Stage({ d, side, ctx, sel, onSel }: { d: Design; side: Side; ctx: Ctx; sel: string; onSel: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), drag = useRef(false), [bad, setBad] = useState(''), [wait, setWait] = useState(false), settle = useRef(0);
  const draw = (fast: boolean) => { try { if (!cv.current) return; const ok = render(cv.current, d, side, ctx, { scale: 1.4, fast }); if (!ok && glError) setBad(glError); setWait(!ok); } catch (e) { setBad((e as Error).message); } };
  useLayoutEffect(() => { const f = requestAnimationFrame(() => draw(true)); clearTimeout(settle.current); if (!drag.current) settle.current = window.setTimeout(() => draw(false), 60); return () => cancelAnimationFrame(f); });
  useEffect(() => { const r = () => draw(false); document.fonts?.addEventListener('loadingdone', r); return () => document.fonts?.removeEventListener('loadingdone', r); });
  const l = d.layers.find((x) => x.id === sel && x.side === side && !x.hidden), pi = shapeOf(d.family, side).perInch;
  const f = frameOf(d, side), W = f.w, H = f.h;
  /** Picture position to garment position, as this layer sees it, and back. */
  const into = (q: Layer, [x, y]: number[]) => { const p = f.place(q), a = (-p.rot * Math.PI) / 180, u = x - p.x, v = y - p.y; return [(u * Math.cos(a) - v * Math.sin(a)) / (p.s * (p.kx ?? 1)) + p.gx, (u * Math.sin(a) + v * Math.cos(a)) / p.s + p.gy]; };
  const onto = (q: Layer) => { const p = f.place(q), a = (p.rot * Math.PI) / 180, u = (q.x - p.gx) * p.s * (p.kx ?? 1), v = (q.y - p.gy) * p.s; return { x: p.x + u * Math.cos(a) - v * Math.sin(a), y: p.y + u * Math.sin(a) + v * Math.cos(a), w: q.w * p.s, rot: q.rot + p.rot }; };
  const pt = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const hit = (px: number, py: number) => [...d.layers].reverse().find((q) => { if (q.side !== side || q.hidden) return false; const [x, y] = into(q, [px, py]), a = (-q.rot * Math.PI) / 180, dx = x - q.x, dy = y - q.y, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a), h = q.w * aspectOf(q, ctx); return Math.abs(u) < q.w / 2 + 8 && Math.abs(v) < h / 2 + 8; });
  const start = (e: React.PointerEvent, mode: 'move' | 'size' | 'turn') => {
    const at = pt(e), t = mode === 'move' ? (l && hitIs(l.id, at[0], at[1]) ? l : hit(at[0], at[1])) : l; if (!t) { onSel(''); return; } const [x, y] = into(t, at), arm = f.person && t.zone === 'sleeves';
    e.preventDefault(); e.stopPropagation(); onSel(t.id); drag.current = true; const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    const d0 = Math.hypot(x - t.x, y - t.y) || 1;
    const mv = (ev: PointerEvent) => { const [a, b] = into(t, pt(ev)); edit((q) => ({ ...q, layers: q.layers.map((k) => { if (k.id !== t.id) return k; if (mode === 'size') return { ...k, w: Math.max(14, Math.min(1100, (t.w * Math.hypot(a - t.x, b - t.y)) / d0)) }; if (mode === 'turn') { let r = (Math.atan2(b - t.y, a - t.x) * 180) / Math.PI + 90; if (r > 180) r -= 360; for (const s of [0, 90, -90, 180]) if (Math.abs(r - s) < 4) r = s; return { ...k, rot: r }; } let nx = t.x + a - x; if (arm) nx = t.x < 500 ? Math.min(499, nx) : Math.max(501, nx); else if (Math.abs(nx - 500) < 7) nx = 500; return { ...k, x: nx, y: t.y + b - y }; }) })); };
    const end = () => { drag.current = false; el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); draw(false); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };
  const hitIs = (id: string, x: number, y: number) => { const q = hit(x, y); if (q?.id === id) return true; if (!l) return false; const [a, b] = into(l, [x, y]); return Math.hypot(a - l.x, b - l.y) < l.w * 0.3; };
  const key = (e: React.KeyboardEvent) => { if (!l) return; const s = (e.shiftKey ? 1 : 0.125) * pi, m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }; if (m[e.key]) { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.map((k) => (k.id === l.id ? { ...k, x: k.x + m[e.key][0], y: k.y + m[e.key][1] } : k)) })); } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.filter((k) => k.id !== l.id) })); } if (e.key === 'Escape') onSel(''); };
  if (bad) return <div className="stagebox bad"><p>{bad}</p></div>;
  const o = l && onto(l);
  return (
    <div className={'stagebox' + (f.person ? ' person' : '')} ref={box} tabIndex={0} role="application" aria-label={`${d.name}, ${side}. Drag artwork to move it. Arrow keys nudge the selected artwork.`} onKeyDown={key} onPointerDown={(e) => start(e, 'move')} style={{ aspectRatio: `${W}/${H}`, ...(l || d.layers.some((q) => q.side === side) ? {} : { touchAction: 'auto' }) }}>
      <canvas ref={cv} />
      {wait && <p className="wait" role="status">Opening the photo...</p>}
      {l && o && <div className="sel" style={{ left: `${(o.x / W) * 100}%`, top: `${(o.y / H) * 100}%`, width: `${(o.w / W) * 100}%`, aspectRatio: String(1 / aspectOf(l, ctx)), transform: `translate(-50%,-50%) rotate(${o.rot}deg)` }}>
        <i className="turn" onPointerDown={(e) => start(e, 'turn')} />{['nw', 'ne', 'se', 'sw'].map((c) => <i key={c} className={c} onPointerDown={(e) => start(e, 'size')} />)}
        <b>{(l.w / pi).toFixed(1)} × {((l.w * aspectOf(l, ctx)) / pi).toFixed(1)} in</b></div>}
    </div>
  );
}
