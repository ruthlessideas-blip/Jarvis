import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { onPhoto } from './lib/people.ts';
import { boot, bump, clearError, save, switchBrand, useStore } from './lib/store.ts';
import { on } from './ui/bits.tsx';
import { sourceOf, thumb } from './lib/render.ts';
import { ctxFor, Studio, TV } from './ui/Studio.tsx';
import { Blanks, Brands, Collabs, Logo, newBrand, Products } from './ui/Pages.tsx';
import { Makers } from './ui/Makers.tsx';
import { Pod } from './ui/Pod.tsx';
import { OTHER, People } from './ui/People.tsx';
import { onServer } from './lib/server.ts';

const NAV = [['studio', 'Studio'], ['print', 'Print on demand'], ['products', 'Products'], ['collabs', 'Collabs'], ['blanks', 'Blanks'], ['makers', 'Makers'], ['brands', 'Brands'], ...(onServer ? [['people', 'People and devices']] : [])];
const REST = NAV.filter(([k]) => !['studio', 'print', 'products', 'brands'].includes(k));
// On phones the first four sit at the bottom of the screen and the others open from More.
const ICON: Record<string, string> = { studio: 'M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3a4 4 0 0 1-8 0Z', print: 'M7 9V3h10v6M7 17H3V9h18v8h-4M7 14h10v7H7Z', products: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z', brands: 'M3 3h9l9 9-9 9-9-9ZM7.5 7.5h.01', more: 'M4 6h16M4 12h16M4 18h16' };
const Icon = ({ k }: { k: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[k]} /></svg>;
const here = () => (NAV.some(([k]) => k === location.hash.slice(1)) ? location.hash.slice(1) : 'studio');
function App() {
  const s = useStore(), [page, setPage] = useState(here), [menu, setMenu] = useState(false), [more, setMore] = useState(false), box = useRef<HTMLDivElement>(null), go = (p: string) => { location.hash = p; setPage(p); scrollTo(0, 0); };
  useEffect(() => { const h = () => setPage(here()); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  // Draw any product picture that has never been made, one at a time.
  useEffect(() => {
    if (!s.ready) return;
    const x = s.designs.find((q) => (!q.thumb || (q.tv || 0) < TV) && q.id !== s.designId), b = x && s.brands.find((q) => q.id === x.brandId); if (!x || !b) return;
    const ctx = ctxFor(b), wait = x.layers.some((l) => (l.artId || l.tag) && !sourceOf(l, ctx)); if (wait) return;
    const t = setTimeout(() => { const u = thumb(x, ctx); if (u) save('designs', { ...x, thumb: u, tv: TV }); }, 60); return () => clearTimeout(t);
  }, [s]);
  useEffect(() => { if (!menu) return; const c = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setMenu(false); }; addEventListener('pointerdown', c); addEventListener('keydown', c); return () => { removeEventListener('pointerdown', c); removeEventListener('keydown', c); }; }, [menu]);
  if (!s.ready) return <div className="boot"><h1>Fit Link Builder</h1><p>{s.error || 'Setting up the cutting table...'}</p></div>;
  const brand = s.brands.find((b) => b.id === s.brandId) || s.brands[0], d = s.designs.find((x) => x.id === s.designId), co = d && s.collabs.find((c) => c.id === d.collabId);
  const kits = brand ? [brand, ...s.brands.filter((b) => b.id !== brand.id && co && (co.a === b.id || co.b === b.id))] : [];
  return <><div className="top">
    {brand && <div className="switch" ref={box}><button aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu(!menu)} style={{ background: brand.colors[0], color: on(brand.colors[0]) }}><Logo b={brand} size={34} /><strong style={{ fontFamily: `"${brand.font}", Archivo, sans-serif` }}>{brand.name}</strong><span>Switch</span></button>
      {menu && <div className="menu">{s.brands.map((b) => <button key={b.id} aria-current={b.id === brand.id} onClick={() => { switchBrand(b.id); setMenu(false); }}><Logo b={b} size={34} /><strong style={{ fontFamily: `"${b.font}", Archivo, sans-serif` }}>{b.name}</strong></button>)}<button onClick={() => { const b = newBrand(); save('brands', b); switchBrand(b.id); setMenu(false); go('brands'); }}><span className="logo plus">+</span><strong>New brand</strong></button></div>}</div>}
    <nav className={more ? 'open' : ''}>{NAV.map(([k, n]) => <a key={k} href={'#' + k} className={ICON[k] ? 't-' + k : 'rest'} style={ICON[k] ? undefined : ({ '--n': REST.length - 1 - REST.findIndex(([r]) => r === k) } as React.CSSProperties)} aria-current={page === k ? 'page' : undefined} onClick={() => { setMore(false); go(k); }}>{ICON[k] && <Icon k={k} />}<span>{k === 'print' ? <>Print<i> on demand</i></> : k === 'people' && !s.me?.owner ? `Send to my ${OTHER}` : n}</span></a>)}
      <button className="more" aria-expanded={more} data-here={!ICON[page]} onClick={() => setMore(!more)}><Icon k="more" /><span>More</span></button></nav>{more && <div className="veil" onClick={() => setMore(false)} />}</div>
    {s.error && <p className="alert" role="alert">{s.error}<button className="quiet" onClick={clearError}>Dismiss</button></p>}
    {page === 'people' ? <People s={s} /> : !brand || page === 'brands' ? <Brands s={s} brand={brand} /> : page === 'print' ? <Pod key={brand.id} s={s} brand={brand} d={d} go={go} /> : page === 'products' || (page === 'studio' && !d) ? <Products key={brand.id} s={s} brand={brand} go={go} /> : page === 'collabs' ? <Collabs s={s} brand={brand} go={go} /> : page === 'blanks' ? <Blanks brand={brand} go={go} /> : page === 'makers' ? <Makers /> : <Studio key={d!.id} s={s} d={d!} brand={brand} brands={kits} />}
  </>;
}
// On phones the page rearranges while you type. Holding focus until a tap has landed keeps the button from moving out from under the finger.
addEventListener('mousedown', (e) => {
  const a = document.activeElement as HTMLElement | null, b = (e.target as Element).closest?.('button,summary'); if (!b || b.contains(a) || !a?.matches('textarea,input:not([type=range],[type=checkbox],[type=color],[type=file])') || !matchMedia('(max-width:820px)').matches) return;
  e.preventDefault(); addEventListener('click', () => setTimeout(() => { if (document.activeElement === a) a.blur(); }), { once: true });
});
createRoot(document.getElementById('root')!).render(<App />);
onPhoto(bump);
void boot();
