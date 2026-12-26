import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { H, shapeOf, W } from '../lib/garments.ts';
import { aspectOf, glError, render, type Ctx } from '../lib/render.ts';
import { edit } from '../lib/store.ts';
import type { Design, Side } from '../lib/types.ts';

export function Stage({ d, side, ctx, sel, onSel }: { d: Design; side: Side; ctx: Ctx; sel: string; onSel: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), drag = useRef(false), [bad, setBad] = useState(''), settle = useRef(0);
  const draw = (fast: boolean) => { try { if (cv.current && !render(cv.current, d, side, ctx, { scale: 1.4, fast })) setBad(glError || 'Drawing stopped. Reload the page.'); } catch (e) { setBad((e as Error).message); } };
  useLayoutEffect(() => { const f = requestAnimationFrame(() => draw(true)); clearTimeout(settle.current); if (!drag.current) settle.current = window.setTimeout(() => draw(false), 60); return () => cancelAnimationFrame(f); });
  useEffect(() => { const r = () => draw(false); document.fonts?.addEventListener('loadingdone', r); return () => document.fonts?.removeEventListener('loadingdone', r); });
  const l = d.layers.find((x) => x.id === sel && x.side === side && !x.hidden), pi = shapeOf(d.family, side).perInch;
  const pt = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const hit = (x: number, y: number) => [...d.layers].reverse().find((q) => { if (q.side !== side || q.hidden) return false; const a = (-q.rot * Math.PI) / 180, dx = x - q.x, dy = y - q.y, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a), h = q.w * aspectOf(q, ctx); return Math.abs(u) < q.w / 2 + 8 && Math.abs(v) < h / 2 + 8; });
  const start = (e: React.PointerEvent, mode: 'move' | 'size' | 'turn') => {
    const [x, y] = pt(e), t = mode === 'move' ? (l && hitIs(l.id, x, y) ? l : hit(x, y)) : l; if (!t) { onSel(''); return; }
    e.preventDefault(); e.stopPropagation(); onSel(t.id); drag.current = true; const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    const d0 = Math.hypot(x - t.x, y - t.y) || 1;
    const mv = (ev: PointerEvent) => { const [a, b] = pt(ev); edit((q) => ({ ...q, layers: q.layers.map((k) => { if (k.id !== t.id) return k; if (mode === 'size') return { ...k, w: Math.max(14, Math.min(1100, (t.w * Math.hypot(a - t.x, b - t.y)) / d0)) }; if (mode === 'turn') { let r = (Math.atan2(b - t.y, a - t.x) * 180) / Math.PI + 90; if (r > 180) r -= 360; for (const s of [0, 90, -90, 180]) if (Math.abs(r - s) < 4) r = s; return { ...k, rot: r }; } let nx = t.x + a - x; if (Math.abs(nx - 500) < 7) nx = 500; return { ...k, x: nx, y: t.y + b - y }; }) })); };
    const end = () => { drag.current = false; el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); draw(false); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  };
  const hitIs = (id: string, x: number, y: number) => { const q = hit(x, y); return q?.id === id || (!!l && Math.hypot(x - l.x, y - l.y) < l.w * 0.3); };
  const key = (e: React.KeyboardEvent) => { if (!l) return; const s = (e.shiftKey ? 1 : 0.125) * pi, m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }; if (m[e.key]) { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.map((k) => (k.id === l.id ? { ...k, x: k.x + m[e.key][0], y: k.y + m[e.key][1] } : k)) })); } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); edit((q) => ({ ...q, layers: q.layers.filter((k) => k.id !== l.id) })); } if (e.key === 'Escape') onSel(''); };
  if (bad) return <div className="stagebox bad"><p>{bad}</p></div>;
  return (
    <div className="stagebox" ref={box} tabIndex={0} role="application" aria-label={`${d.name}, ${side}. Drag artwork to move it. Arrow keys nudge the selected artwork.`} onKeyDown={key} onPointerDown={(e) => start(e, 'move')} style={l || d.layers.some((q) => q.side === side) ? undefined : { touchAction: 'auto' }}>
      <canvas ref={cv} />
      {l && <div className="sel" style={{ left: `${(l.x / W) * 100}%`, top: `${(l.y / H) * 100}%`, width: `${(l.w / W) * 100}%`, aspectRatio: String(1 / aspectOf(l, ctx)), transform: `translate(-50%,-50%) rotate(${l.rot}deg)` }}>
        <i className="turn" onPointerDown={(e) => start(e, 'turn')} />{['nw', 'ne', 'se', 'sw'].map((c) => <i key={c} className={c} onPointerDown={(e) => start(e, 'size')} />)}
        <b>{(l.w / pi).toFixed(1)} × {((l.w * aspectOf(l, ctx)) / pi).toFixed(1)} in</b></div>}
    </div>
  );
}
