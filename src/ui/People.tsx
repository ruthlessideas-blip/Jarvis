import { useEffect, useState } from 'react';
import { copy } from './Pod.tsx';
import { api } from '../lib/server.ts';
import type { State } from '../lib/store.ts';
import { Confirm, Field } from './bits.tsx';

interface Made { url: string; hours: number; who: string }
interface Person { id: string; name: string; waiting: number; devices: { kind: string; seen: number }[] }
const ago = (t: number) => { const m = Math.round((Date.now() / 1000 - t) / 60); return m < 10 ? 'now' : m < 90 ? `${m} minutes ago` : m < 2160 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
const phone = matchMedia('(pointer:coarse) and (max-width:900px)').matches;
export const OTHER = phone ? 'PC' : 'phone';

/** A fresh link, ready to send. It is shown once and cannot be looked up later. */
function Ready({ m, say }: { m: Made; say: (t: string) => void }) {
  const mine = !m.who, text = mine ? 'My Fit Link Builder workspace' : `${m.who}, here is your link to our Fit Link Builder workspace. Open it on your phone.`;
  return <div className="ready"><b>{mine ? `Open this on your ${OTHER}` : `Send this to ${m.who}`}</b><input aria-label="Link" readOnly value={m.url} onFocus={(e) => e.target.select()} />
    <div className="row">{'share' in navigator && <button className="main" onClick={() => void navigator.share({ text, url: m.url }).catch(() => {})}>Send link</button>}<button onClick={async () => say((await copy(m.url)) ? 'Link copied.' : 'Copying is blocked here. Select the link and copy it.')}>Copy link</button><a className="btn" href={`mailto:?subject=${encodeURIComponent('Fit Link Builder')}&body=${encodeURIComponent(`${text}\n\n${m.url}`)}`}>Email it</a></div>
    <p className="note">Works once, on one device, for {m.hours > 48 ? `${m.hours / 24} days` : `${m.hours} hours`}. Whoever opens it first gets in{mine ? ' as you' : ''}, so send it straight to {mine ? 'yourself' : 'them'}.</p></div>;
}
export function People({ s }: { s: State }) {
  const [list, setList] = useState<Person[]>(), [name, setName] = useState(''), [made, setMade] = useState<Made>(), [note, setNote] = useState(''), [busy, setBusy] = useState(false), owner = !!s.me?.owner;
  const load = async () => { if (owner) setList((await api<{ people: Person[] }>('GET', 'people')).people); };
  const act = async (f: () => Promise<void>) => { setBusy(true); setNote(''); try { await f(); } catch (e) { setNote((e as Error).message); } finally { setBusy(false); } };
  useEffect(() => { void act(load); const t = setInterval(() => void load().catch(() => {}), 15000); return () => clearInterval(t); }, []);
  const link = (path: string, who: string, body?: unknown) => act(async () => { setMade(undefined); const r = await api<{ url: string; hours: number }>('POST', path, body); setMade({ ...r, who }); await load(); });
  return <main className="page people"><header className="head"><h1>{owner ? 'People' : `Hi ${s.me?.name}`}</h1></header>
    <section><h2>Use it on your {OTHER}</h2><p>Makes a new link just for your {OTHER}. Same work, both places.</p><button className="main" disabled={busy} onClick={() => void link('link', '')}>Send to my {OTHER}</button>{made && !made.who && <Ready m={made} say={setNote} />}<Confirm label="Sign out my other devices" ask="Yes, sign them out" onYes={() => void act(async () => { await api('POST', 'logout-others'); setMade(undefined); setNote('Only this device is signed in now.'); })} /></section>
    {owner && <section><h2>Add someone</h2><p>They open the link on their phone and start. No password. They can design and edit everything here. They cannot add people or send to Printful.</p><form className="row add" onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) void link('people', n, { name: n }).then(() => setName('')); }}><Field label="Their name"><input id="pname" value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} /></Field><button className="main" disabled={busy || !name.trim()}>Make their link</button></form>{made?.who && <Ready m={made} say={setNote} />}</section>}
    {note && <p className="note" role="status">{note}</p>}
    {owner && !!list?.length && <section><h2>Who has access</h2><ul className="folk">{list.map((p) => <li key={p.id}><div><b>{p.name}</b><span>{p.devices.length ? `${p.devices.map((d) => d.kind).join(' and ')}, active ${ago(p.devices[0].seen)}` : p.waiting ? 'Has not opened the link yet' : 'No working link'}</span></div><button disabled={busy} onClick={() => void link(`people/${p.id}/link`, p.name)}>New link</button><Confirm label="Remove" ask="Remove now?" onYes={() => void act(async () => { await api('DELETE', `people/${p.id}`); setMade(undefined); await load(); setNote(`${p.name} is signed out everywhere.`); })} /></li>)}</ul></section>}</main>;
}
