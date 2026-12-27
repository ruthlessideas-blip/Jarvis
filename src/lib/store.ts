// App state. Data lives in the browser (IndexedDB) or, when the page is hosted as a Claude artifact, in that page's own cloud storage.
import { useSyncExternalStore } from 'react';
import type { Brand, Collab, Design } from './types.ts';
import { sampleData } from './samples.ts';
import { api, onServer } from './server.ts';
import { merge, same } from './merge.ts';

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);
type Kind = 'brands' | 'designs' | 'collabs';
export interface State { ready: boolean; brands: Brand[]; designs: Design[]; collabs: Collab[]; brandId: string; designId: string; where: 'cloud' | 'server' | 'device' | 'memory'; error: string; artTick: number; me?: { owner: boolean; name: string } }
let state: State = { ready: false, brands: [], designs: [], collabs: [], brandId: '', designId: '', where: 'device', error: '', artTick: 0 };
const subs = new Set<() => void>();
export const get = () => state;
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, get);

interface Backend { where: State['where']; load(): Promise<Record<Kind, any[]> & { seeded: boolean }>; put(k: Kind, v: any): Promise<void>; del(k: Kind, id: string): Promise<void>; putArt(id: string, b: Blob): Promise<void>; getArt(id: string): Promise<Blob | undefined>; seeded(): Promise<void> }

function idb(): Promise<Backend> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('fit-link-builder', 1);
    r.onupgradeneeded = () => { for (const s of ['brands', 'designs', 'collabs']) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('art'); r.result.createObjectStore('meta'); };
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const db = r.result, run = <T>(s: string, m: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest) => new Promise<T>((y, n) => { const t = db.transaction(s, m), q = f(t.objectStore(s)); t.oncomplete = () => y(q.result as T); t.onerror = t.onabort = () => n(t.error); });
      ok({
        where: 'device',
        load: async () => ({ brands: await run<any[]>('brands', 'readonly', (o) => o.getAll()), designs: await run<any[]>('designs', 'readonly', (o) => o.getAll()), collabs: await run<any[]>('collabs', 'readonly', (o) => o.getAll()), seeded: !!(await run('meta', 'readonly', (o) => o.get('seeded'))) }),
        put: (k, v) => run(k, 'readwrite', (o) => o.put(v)), del: (k, id) => run(k, 'readwrite', (o) => o.delete(id)),
        putArt: (id, b) => run('art', 'readwrite', (o) => o.put(b, id)), getArt: (id) => run('art', 'readonly', (o) => o.get(id)), seeded: () => run('meta', 'readwrite', (o) => o.put(true, 'seeded')),
      });
    };
  });
}
async function cloud(): Promise<Backend | null> {
  const use = (window as any).claude?.use; if (!use) return null;
  const limit = <T>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('cloud storage did not answer')), 45000))]);
  const [db, assets] = await Promise.all([limit(use('db')), limit(use('assets'))]) as any[]; if (!db || !assets) return null;
  return {
    where: 'cloud',
    load: async () => {
      const all = async (k: string) => { const s = await db.collection(k).get(); if (s.metadata?.fromCache && !s.docs.length) throw new Error('Could not reach saved work'); return s.docs.map((x: any) => structuredClone(x.data())); };
      const [brands, designs, collabs, m] = await Promise.all([all('brands'), all('designs'), all('collabs'), db.doc('meta/app').get()]); return { brands, designs, collabs, seeded: m.exists };
    },
    put: (k, v) => db.doc(`${k}/${v.id}`).set(JSON.parse(JSON.stringify(v))), del: (k, id) => db.doc(`${k}/${id}`).delete(),
    putArt: async (id, b) => { const a = await assets.upload(b); await db.doc(`art/${id}`).set({ asset: a.id }); },
    getArt: async (id) => { const s = await db.doc(`art/${id}`).get(); if (!s.exists) return; const r = await fetch('/_blob/' + s.data().asset); return r.ok ? r.blob() : undefined; },
    seeded: () => db.doc('meta/app').set({ seeded: true }),
  };
}
// ---------- shared workspace ----------
// The version of each record the server last gave us. Edits are joined against it, so two people can work at once.
const known = new Map<string, { rev: number; v: any }>(); let upTo = 0;
const server = (): Backend => ({
  where: 'server',
  load: async () => { const l = await api('GET', 'data'); for (const k of ['brands', 'designs', 'collabs']) for (const v of l[k]) known.set(`${k}/${v.id}`, { rev: l.revs[`${k}/${v.id}`], v }); upTo = l.rev; set({ me: l.me }); setInterval(() => void pull(), 6000); document.addEventListener('visibilitychange', () => void pull()); addEventListener('signedout', () => set({ error: 'This device was signed out. Reload to sign in, or ask for a new link.' })); return l; },
  put: async (k, v) => {
    const key = `${k}/${v.id}`; let send = v;
    for (let i = 0; i < 6; i++) {
      const was = known.get(key), r = await api('PUT', `data/${key}`, { v: send, base: was?.rev ?? 0 }); if (!r.theirs) { known.set(key, { rev: r.rev, v: send }); return; }
      send = merge(was?.v, send, r.theirs); known.set(key, { rev: r.rev, v: r.theirs }); arrive(k, was?.v, r.theirs, send);
    }
    throw new Error('someone else is changing this too fast. Try again');
  },
  del: async (k, id) => { await api('DELETE', `data/${k}/${id}`); known.delete(`${k}/${id}`); },
  putArt: (id, b) => api('PUT', `art/${id}`, b), getArt: async (id) => { const r = await fetch(`/api/art/${id}`); if (r.status === 404) return; if (!r.ok) throw new Error('The server did not answer.'); return r.blob(); }, seeded: () => api('POST', 'seeded'),
});
/** Shows someone else's version, keeping anything typed here since, and keeps undo from taking their work back. */
function arrive(k: Kind, was: any, theirs: any, joined?: any) {
  const now = (state[k] as any[]).find((x) => x.id === theirs.id), v = now ? merge(was, now, theirs) : theirs; if (k === 'designs') for (const h of [past, future]) h.forEach((p, i) => { if (p.id === theirs.id) h[i] = merge(was, p, theirs); });
  set({ [k]: upsert(state[k] as any[], v) } as any); const wait = pending.get(k + v.id); if (wait) wait.v = v; if (joined && !same(v, joined) && !pending.has(k + v.id)) queue(k, v);
}
let pulling = false;
async function pull() {
  if (pulling || document.hidden || !state.ready) return; pulling = true;
  try {
    const { rows } = await api<{ rows: { kind: Kind; id: string; rev: number; v: any }[] }>('GET', `changes?since=${upTo}`);
    for (const { kind, id, rev, v } of rows) {
      const key = `${kind}/${id}`, was = known.get(key); if (busy.has(kind + id)) return; // our own save is on its way; ask again next time
      upTo = rev; if (was && was.rev >= rev) continue;
      if (!v) { known.delete(key); if (pending.has(kind + id)) continue; const left = (state[kind] as any[]).filter((x) => x.id !== id); if (left.length !== state[kind].length) set({ [kind]: left, ...(id === state.designId ? { designId: state.designs.find((d) => d.brandId === state.brandId && d.id !== id)?.id || '' } : {}) } as any); continue; }
      known.set(key, { rev, v }); arrive(kind, was?.v, v); for (const a of artIds(v)) if (a && !arts.has(a)) asked.delete(a);
    }
  } catch { /* offline: the next round catches up */ } finally { pulling = false; }
}
const mem = (): Backend => ({ where: 'memory', load: async () => ({ brands: [], designs: [], collabs: [], seeded: false }), put: async () => {}, del: async () => {}, putArt: async () => {}, getArt: async () => undefined, seeded: async () => {} });

let be: Backend;
const fail = (e: unknown) => set({ error: `Not saved: ${(e as Error)?.message || 'storage refused the change'}. Download a backup from Brands to be safe.` });

// Writes are queued per record, latest value wins, one at a time.
const pending = new Map<string, { k: Kind; v: any }>(), busy = new Set<string>(); let timer = 0;
function queue(k: Kind, v: any) { pending.set(k + v.id, { k, v }); clearTimeout(timer); timer = window.setTimeout(flush, 500); }
export async function flush() { await Promise.all([...pending].map(async ([key, { k, v }]) => { if (busy.has(key)) return; pending.delete(key); busy.add(key); try { await be.put(k, v); if (state.error) set({ error: '' }); } catch (e) { fail(e); } finally { busy.delete(key); if (pending.has(key)) void flush(); } })); }
addEventListener('pagehide', () => void flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });

// ---------- artwork ----------
const arts = new Map<string, HTMLCanvasElement>(), blobs = new Map<string, Blob>(), asked = new Set<string>();
export async function toCanvas(b: Blob, max = 2600): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(b);
  try { const im = new Image(); im.src = url; await im.decode(); const iw = im.naturalWidth || 1000, ih = im.naturalHeight || 1000, k = Math.min(1, max / Math.max(iw, ih)) * (b.type.includes('svg') ? Math.max(1, 1600 / Math.max(iw, ih)) : 1), c = document.createElement('canvas'); c.width = Math.round(iw * k); c.height = Math.round(ih * k); c.getContext('2d', { willReadFrequently: true })!.drawImage(im, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(url); }
}
export function art(id: string): HTMLCanvasElement | undefined {
  const c = arts.get(id); if (c || asked.has(id) || !be) return c; asked.add(id);
  be.getArt(id).then(async (b) => { if (!b) { setTimeout(() => asked.delete(id), 4000); return; } { blobs.set(id, b); arts.set(id, await toCanvas(b)); set({ artTick: state.artTick + 1 }); } }).catch(() => { asked.delete(id); set({ error: 'Some artwork could not be loaded. Check your connection and reload.' }); });
}
export async function addArt(b: Blob, id = uid()): Promise<string> { arts.set(id, await toCanvas(b)); blobs.set(id, b); try { await be.putArt(id, b); } catch (e) { fail(e); } return id; }

export const artBlob = async (id: string): Promise<Blob | undefined> => blobs.get(id) || be.getArt(id).catch(() => undefined);

// ---------- actions ----------
const upsert = <T extends { id: string }>(l: T[], v: T) => (l.some((x) => x.id === v.id) ? l.map((x) => (x.id === v.id ? v : x)) : [...l, v]);
export function save(k: Kind, v: any) { set({ [k]: upsert(state[k] as any[], v) } as any); queue(k, v); }
export function remove(k: Kind, id: string) { pending.delete(k + id); set({ [k]: (state[k] as any[]).filter((x) => x.id !== id) } as any); be.del(k, id).catch(fail); }
const remember = () => { try { localStorage.setItem('flb-last', JSON.stringify([state.brandId, state.designId])); } catch { /* private mode */ } };
export function openDesign(id: string) { const d = state.designs.find((x) => x.id === id); if (d) { set({ designId: id, brandId: d.brandId }); past.length = future.length = 0; remember(); } }
export function switchBrand(id: string) { const d = state.designs.filter((x) => x.brandId === id).sort((a, b) => b.updated - a.updated)[0]; past.length = future.length = 0; set({ brandId: id, designId: d?.id || '' }); remember(); }
const past: Design[] = [], future: Design[] = []; let stamp = 0;
/** Edits within half a second join into one undo step. */
let held = false;
/** Everything between gesture(true) and gesture(false) is one undo, however slowly it is done. */
export function gesture(on: boolean) { held = on; stamp = 0; }
export function edit(fn: (d: Design) => Design) { const d = state.designs.find((x) => x.id === state.designId); if (!d) return; if (held ? !stamp : Date.now() - stamp > 500) { past.push(d); if (past.length > 80) past.shift(); } stamp = Date.now(); future.length = 0; save('designs', { ...fn(d), updated: Date.now() }); }
export const canUndo = () => past.length > 0, canRedo = () => future.length > 0;
export function undo() { const p = past.pop(), d = state.designs.find((x) => x.id === state.designId); if (p && d) { future.push(d); stamp = 0; save('designs', p); } }
export function redo() { const f = future.pop(), d = state.designs.find((x) => x.id === state.designId); if (f && d) { past.push(d); stamp = 0; save('designs', f); } }
export const bump = () => set({ artTick: state.artTick + 1 });
export const clearError = () => set({ error: '' });

export async function boot() {
  // Never fall back to an empty device store when saved cloud work simply failed to answer.
  let c: Backend | null; try { c = onServer ? server() : await cloud(); } catch (e) { set({ error: `Could not open your saved work: ${(e as Error).message}. Reload to try again.` }); return; }
  try { be = c || (await idb()); } catch { be = mem(); }
  let l; try { l = await be.load(); } catch (e) { set({ error: `Could not open your saved work: ${(e as Error).message}. Reload to try again.` }); return; }
  if (!l.seeded && !l.brands.length) {
    const s = await sampleData(); l = { ...l, ...s };
    await Promise.all(s.art.map((a) => addArt(a.blob, a.id)));
    try { for (const k of ['brands', 'designs', 'collabs'] as Kind[]) for (const v of s[k]) await be.put(k, v); await be.seeded(); } catch (e) { fail(e); }
  }
  let last: string[] = []; try { last = JSON.parse(localStorage.getItem('flb-last') || '[]'); } catch { /* none */ }
  const b = l.brands.find((x: Brand) => x.id === last[0]) || l.brands[0], d = l.designs.find((x: Design) => x.id === last[1] && x.brandId === b?.id) || l.designs.find((x: Design) => x.brandId === b?.id);
  set({ ready: true, brands: l.brands, designs: l.designs, collabs: l.collabs, brandId: b?.id || '', designId: d?.id || '', where: be.where });
}
const b64 = (b: Blob) => new Promise<string>((y, n) => { const r = new FileReader(); r.onload = () => y(r.result as string); r.onerror = () => n(r.error); r.readAsDataURL(b); });
/** Every picture a saved record points to. */
function artIds(v: any): string[] { return [v.logoId, v.photoId, v.sample?.photoId, ...(v.marks || []).map((m: any) => m.artId), ...Object.values(v.tags || {}).map((t: any) => t.artId), ...(v.layers || []).flatMap((l: any) => [l.artId, l.tag?.artId])].filter(Boolean); }
const usedArt = () => new Set([...state.brands, ...state.designs].flatMap(artIds));
export async function backup(): Promise<string> {
  const a: Record<string, string> = {}; for (const id of usedArt()) { const b = blobs.get(id) || (await be.getArt(id)); if (b) a[id] = await b64(b); }
  return JSON.stringify({ app: 'fit-link-builder', version: 1, brands: state.brands, designs: state.designs, collabs: state.collabs, art: a });
}
export async function restore(text: string): Promise<number> {
  const j = JSON.parse(text); if (j.app !== 'fit-link-builder' || !Array.isArray(j.brands) || !Array.isArray(j.designs)) throw new Error('That is not a Fit Link Builder backup.');
  for (const [id, u] of Object.entries(j.art || {}) as [string, string][]) { const m = /^data:(image\/[\w+.-]+);base64,(.*)$/.exec(u); if (m) await addArt(new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] }), id); }
  for (const b of j.brands) save('brands', b); for (const d of j.designs) save('designs', d); for (const c of j.collabs || []) save('collabs', c); if (!state.brandId && j.brands[0]) switchBrand(j.brands[0].id); return j.brands.length;
}
