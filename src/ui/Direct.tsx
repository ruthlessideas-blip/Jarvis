import { useEffect, useState } from 'react';
import { blankOf } from '../lib/craft.ts';
import { blobOf } from '../lib/export.ts';
import { artOf } from '../lib/kit.ts';
import { preload } from '../lib/people.ts';
import { noDirect, sheetOf } from '../lib/pod.ts';
import { render, type Ctx } from '../lib/render.ts';
import { api, type Link } from '../lib/server.ts';
import { edit } from '../lib/store.ts';
import type { Brand, Design, Side } from '../lib/types.ts';
import { Confirm, Field } from './bits.tsx';

/** Sends the finished product to Printful through the private server. */
export function Direct({ d, brand, ctx, stop }: { d: Design; brand: Brand; ctx: Ctx; stop: boolean }) {
  const [link, setLink] = useState<Link>(), [key, setKey] = useState(''), [say, setSay] = useState(''), [busy, setBusy] = useState(false), no = noDirect(d);
  const act = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { setSay((e as Error).message); } finally { setBusy(false); } };
  useEffect(() => { void act(async () => setLink(await api('GET', 'printful'))); }, []);
  const send = () => act(async () => {
    setSay('Checking the print area...'); const area = await api<Partial<Record<Side, { w: number; h: number }>>>('GET', `printful/area/${d.blankId}`), files: { side: Side; id: string }[] = [];
    for (const side of ['front', 'back'] as Side[]) { const ls = artOf(d).filter((l) => l.side === side), a = area[side]; if (!ls.length) continue; if (!a) throw new Error(`Printful cannot print the ${side} of this garment.`); setSay(`Uploading the ${side} art...`); files.push({ side, id: (await api('POST', 'file', await blobOf(sheetOf(d, ls, [a.w, a.h], ctx)))).id }); }
    setSay('Uploading the photo...'); await preload(d); const c = document.createElement('canvas'); let photo: string | undefined; if (render(c, d, files[0].side, ctx, { scale: 1.2, bg: brand.colors[0] })) photo = (await api('POST', 'file', await blobOf(c, 'image/jpeg', 0.9))).id;
    setSay('Creating the product...'); const r = await api<{ id: number; sizes: string[] }>('POST', 'printful/product', { name: d.name, catalogId: d.blankId, color: d.colors.body, retail: d.retail, files, photo });
    edit((q) => ({ ...q, pod: { ...q.pod, site: 'printful', sent: String(r.id) } })); setSay(`It is in your Printful store in ${r.sizes.length} size${r.sizes.length === 1 ? '' : 's'}. Check the art there, then order a sample.`);
  });
  const store = link?.stores.find((x) => x.id === link.store);
  return <section className="direct"><h3>Send it to Printful for me</h3>
    {!link ? null : link.member ? <p className="note">Only the owner can send to Printful. Your design is already in the shared workspace, so tell them it is ready.</p> : !link.connected ? <><p>Do this once. In Printful, make a store of the type “Manual order / API”, then create a private token for it in the <a href="https://developers.printful.com/" target="_blank" rel="noopener">developer portal</a>. Allow it to view and manage products, and orders if you want sample prices here.</p><form className="pane-form" onSubmit={(e) => { e.preventDefault(); void act(async () => { setLink(await api('POST', 'printful/key', { key })); setKey(''); setSay('Connected.'); }); }}><Field label="Printful private token" hint="Stored encrypted on your server. It is never shown again."><input id="pfkey" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></Field><button className="main" disabled={busy || key.length < 20}>Connect Printful</button></form></>
      : !store ? <Field label="Which store" hint="Only a “Manual order / API” store can take products this way."><select id="pfstore" value="" onChange={(e) => { const id = e.target.value; void act(async () => { setLink(await api('POST', 'printful/store', { id })); setSay(''); }); }}><option value="">Pick one</option>{link.stores.map((x) => <option key={x.id} value={x.id} disabled={x.type !== 'native'}>{x.name}{x.type !== 'native' ? ` (${x.type}, not supported)` : ''}</option>)}</select></Field>
        : no ? <p className="note">{no} Use the steps below.</p> : <><p>Sends the art, photo, price and every size of {blankOf(d)?.brand} {blankOf(d)?.model} to {store.name}. Nothing is ordered or charged.</p>{stop && <p className="note bad">Fix the art problem above first.</p>}{d.pod?.sent ? <><p><b>Already sent.</b> Sending again makes a second product.</p><Confirm label="Send again" ask="Yes, make another" onYes={() => void (!busy && !stop && send())} /></> : <button className="main" disabled={busy || stop} onClick={() => void send()}>{busy ? 'Sending...' : 'Send to Printful'}</button>}</>}
    {say && <p className="note" role="status">{say}</p>}
    {link?.connected && <Confirm label="Disconnect Printful" ask="Remove the saved key?" onYes={() => void act(async () => { setLink(await api('DELETE', 'printful')); setSay('Disconnected.'); })} />}</section>;
}
