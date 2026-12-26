import { useEffect, useRef, useState, type ReactNode } from 'react';
import { hex, lum } from '../lib/art.ts';
export const on = (c: string) => (lum(...hex(c)) > 140 ? '#111' : '#fff');
export { money } from '../lib/units.ts';
export function Swatches({ value, options, onPick, label }: { value: string; options: [string, string][]; onPick: (c: string) => void; label: string }) {
  return <div className="sw" role="group" aria-label={label}>{options.map(([n, c], i) => <button key={n + i} title={n} aria-label={n} aria-pressed={c.toLowerCase() === value.toLowerCase()} style={{ background: c }} onClick={() => onPick(c)} />)}<label className="any" title="Any color" style={{ background: value }}><input type="color" aria-label={`${label}, any color`} value={value} onChange={(e) => onPick(e.target.value)} /><span style={{ color: on(value) }}>+</span></label></div>;
}
export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export function Range({ label, value, min, max, step = 1, show, onChange }: { label: string; value: number; min: number; max: number; step?: number; show: string; onChange: (n: number) => void }) { return <label className="range"><span>{label}<b>{show}</b></span><input type="range" {...{ min, max, step, value }} onChange={(e) => onChange(+e.target.value)} /></label>; }
/** Two-step delete, because browser confirm boxes are blocked in some hosts. */
export function Confirm({ label, ask, onYes }: { label: string; ask: string; onYes: () => void }) { const [a, setA] = useState(false); useEffect(() => { if (a) { const t = setTimeout(() => setA(false), 4000); return () => clearTimeout(t); } }, [a]); return <button className={a ? 'danger' : 'quiet'} onClick={() => (a ? onYes() : setA(true))}>{a ? ask : label}</button>; }
export function Num({ value, onChange, min = 0, step = 1, id }: { value: number; onChange: (n: number) => void; min?: number; step?: number; id?: string }) {
  const [t, setT] = useState(String(value)); const f = useRef(false); useEffect(() => { if (!f.current) setT(String(Math.round(value * 100) / 100)); }, [value]);
  return <input id={id} type="number" inputMode="decimal" min={min} step={step} value={t} onFocus={() => (f.current = true)} onBlur={() => { f.current = false; setT(String(Math.round(value * 100) / 100)); }} onChange={(e) => { setT(e.target.value); const n = parseFloat(e.target.value); if (Number.isFinite(n) && n >= min) onChange(n); }} />;
}
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const r = useRef<HTMLDialogElement>(null); useEffect(() => { r.current?.showModal(); }, []);
  return <dialog ref={r} onClose={onClose} onClick={(e) => e.target === r.current && r.current.close()}><div className="dlg"><header><h2>{title}</h2><button className="quiet" onClick={() => r.current?.close()}>Close</button></header>{children}</div></dialog>;
}
export const FONTS = ['Archivo', 'Anton', 'Bebas Neue', 'Graduate', 'Alfa Slab One', 'Rubik Mono One', 'Syne', 'Playfair Display', 'UnifrakturCook', 'Pacifico', 'Permanent Marker', 'Space Mono'];

/** Fills a phone screen with the garment, or gives the tools back. */
export function Bigger() { const [big, setBig] = useState(false); return <button className="bigger" aria-label={big ? 'Show the tools' : 'Fill the screen'} aria-pressed={big} onClick={(e) => { e.currentTarget.closest('.studio')!.classList.toggle('big', !big); setBig(!big); scrollTo(0, 0); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={big ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} /></svg></button>; }
/** Starts a newly opened panel at its top. On phones the page scrolls, not the panel. */
export function panelTop(el: HTMLElement | null) { if (!el) return; el.scrollTo(0, 0); const st = el.parentElement!.querySelector('.stage')!.getBoundingClientRect(), y = el.getBoundingClientRect().top; if (y < st.bottom - 1 && getComputedStyle(el.parentElement!).display === 'block') scrollTo(0, scrollY + y - st.height); }
