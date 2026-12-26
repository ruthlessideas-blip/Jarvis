// Private server for Fit Link Builder: one owner, one password. Saves work and sends products to Printful.
// It never places orders. Bindings: DB (D1), KV, MASTER (secret), SETUP_HASH and UPLOAD_HASH (sha-256 hex of one-time codes).
const enc = new TextEncoder(), DAY = 86400, KINDS = ['brands', 'designs', 'collabs'];
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const same = (a, b) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const stretch = async (pw, salt) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: 100000 }, await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']), 256));
const SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cache-control': 'no-store' };
const json = (v, status = 200, h = {}) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', ...SAFE, ...h } });
class Stop extends Error { constructor(status, m) { super(m); this.status = status; } }
const CSP = "default-src 'self' 'unsafe-inline' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

const meta = async (env, k) => (await env.DB.prepare('SELECT v FROM meta WHERE k=?').bind(k).first())?.v;
const setMeta = (env, k, v) => env.DB.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v).run();
const box = (env, use) => crypto.subtle.importKey('raw', unhex(env.MASTER), 'AES-GCM', false, [use]);
const seal = async (env, s) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return hex(iv) + '.' + hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await box(env, 'encrypt'), enc.encode(s))); };
const open = async (env, s) => { const [iv, c] = s.split('.'); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(iv) }, await box(env, 'decrypt'), unhex(c))); };

const now = () => Math.floor(Date.now() / 1000);
async function session(req, env) { const t = /(?:^|; )s=([0-9a-f]{64})/.exec(req.headers.get('cookie') || '')?.[1]; return t && (await env.DB.prepare('SELECT 1 a FROM sessions WHERE id=? AND until>?').bind(await sha(t), now()).first()) ? t : null; }
async function signIn(env) { const t = rand(32); await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE until<?').bind(now()), env.DB.prepare('INSERT INTO sessions(id,until) VALUES(?,?)').bind(await sha(t), now() + 30 * DAY)]); return json({ ok: true }, 200, { 'set-cookie': `s=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${30 * DAY}` }); }
async function tries(req, env) { const ip = await sha(req.headers.get('cf-connecting-ip') || 'x'), since = now() - 900; const n = (await env.DB.prepare('SELECT COUNT(*) n FROM tries WHERE ip=? AND at>?').bind(ip, since).first()).n; if (n >= 8) throw new Stop(429, 'Too many tries. Wait 15 minutes.'); await env.DB.batch([env.DB.prepare('DELETE FROM tries WHERE at<?').bind(since), env.DB.prepare('INSERT INTO tries(ip,at) VALUES(?,?)').bind(ip, now())]); return ip; }

// ---------- Printful ----------
async function pf(env, path, o = {}, key) {
  const k = key || (await meta(env, 'pf').then((s) => s && open(env, s))), store = key ? null : await meta(env, 'store'); if (!k && !o.open) throw new Stop(409, 'Connect Printful first.');
  const r = await fetch((env.PRINTFUL || 'https://api.printful.com') + path, { method: o.body ? 'POST' : 'GET', headers: { ...(o.open ? {} : { authorization: `Bearer ${k}` }), ...(store && !o.open ? { 'x-pf-store-id': store } : {}), ...(o.body ? { 'content-type': 'application/json' } : {}) }, body: o.body && JSON.stringify(o.body), signal: AbortSignal.timeout(45000) });
  const j = await r.json().catch(() => ({})); if (r.ok) return j.result;
  if (r.status === 401) throw new Stop(502, 'Printful did not accept the key. Make a new one and connect again.'); if (r.status === 429) throw new Stop(502, 'Printful is busy. Wait a minute and try again.');
  throw new Stop(502, `Printful said: ${String(j.error?.message || j.result || r.status).slice(0, 240)}`);
}
const SPOTS = { front: ['front', 'front_dtf', 'front_dtfabric'], back: ['back', 'back_dtf', 'back_dtfabric'] };
const catalog = (env, id) => { if (!Number.isInteger(id) || id < 1) throw new Stop(400, 'Pick a stock garment first.'); return pf(env, `/products/${id}`, { open: true }); };
const techOf = (p) => ['DTG', 'DTFILM'].find((t) => p.techniques.some((x) => x.key === t));
/** The placement a side uses, matched to one technique so prints are never mixed. */
const spot = (p, side, tech) => { const want = SPOTS[side]?.[tech === 'DTG' ? 0 : 1]; return p.files.find((f) => f.type === want); };
async function area(env, id) {
  const { product: p } = await catalog(env, id), tech = techOf(p); if (!tech) throw new Stop(422, 'This garment cannot be printed from here. Use the steps below.');
  const i = await pf(env, `/mockup-generator/printfiles/${id}?technique=${tech}`), out = {};
  for (const side of ['front', 'back']) { const f = spot(p, side, tech), n = f && i.variant_printfiles?.[0]?.placements?.[f.type], a = i.printfiles?.find((x) => x.printfile_id === n); if (a?.width > 0 && a.height > 0 && a.dpi > 0) out[side] = { w: a.width / a.dpi, h: a.height / a.dpi }; } return out;
}
async function send(env, b, origin) {
  const name = String(b.name || '').trim().slice(0, 120), price = Number(b.retail), files = Array.isArray(b.files) ? b.files : []; if (!name) throw new Stop(400, 'Give the product a name.'); if (!(price > 0 && price < 10000)) throw new Stop(400, 'Set a price first.'); if (!files.length || files.length > 2) throw new Stop(400, 'Add art to the front or back.');
  const { product: p, variants } = await catalog(env, b.catalogId), tech = techOf(p), vs = variants.filter((v) => (v.color_code || '').toLowerCase() === String(b.color).toLowerCase()).slice(0, 100); if (!tech || !vs.length) throw new Stop(422, 'Printful does not have that garment in this color right now. Pick another color.');
  const link = (id, ext) => { if (!/^[0-9a-f]{48}$/.test(id || '')) throw new Stop(400, 'The art did not upload. Try again.'); return `${origin}/f/${id}.${ext}`; };
  const art = files.map((f) => { const s = spot(p, f.side, tech); if (!s) throw new Stop(422, `This garment cannot be printed on the ${f.side === 'back' ? 'back' : 'front'}.`); return { type: s.id, url: link(f.id, 'png') }; });
  const r = await pf(env, '/store/products', { body: { sync_product: { name, ...(b.photo ? { thumbnail: link(b.photo, 'jpg') } : {}) }, sync_variants: vs.map((v) => ({ variant_id: v.id, retail_price: price.toFixed(2), files: art })) } });
  return { id: r?.id ?? r?.sync_product?.id, sizes: vs.map((v) => v.size) };
}
const status = async (env) => { const stores = JSON.parse((await meta(env, 'stores')) || '[]'); return { connected: !!(await meta(env, 'pf')), stores, store: await meta(env, 'store') }; };

// ---------- routes ----------
const body = async (req, max = 1.9e6) => { const t = await req.text(); if (t.length > max) throw new Stop(413, 'Too large to save.'); try { return JSON.parse(t); } catch { throw new Stop(400, 'Bad request'); } };
const OKID = /^[\w-]{1,64}$/;
async function api(req, env, url) {
  const path = url.pathname.slice(5), m = req.method, at = `${m} ${path}`;
  if (at === 'PUT app') { if (!env.UPLOAD_HASH || !same(await sha(req.headers.get('x-upload') || ''), env.UPLOAD_HASH)) throw new Stop(403, 'No'); await env.KV.put('app', await req.arrayBuffer()); return json({ ok: true }); }
  // A custom header cannot be sent across sites without permission, which this server never gives.
  if (m !== 'GET' && req.headers.get('x-flb') !== '1') throw new Stop(403, 'No');
  if (at === 'POST setup') { await tries(req, env); const b = await body(req, 2000); if (!env.SETUP_HASH || !same(await sha(String(b.code || '')), env.SETUP_HASH)) throw new Stop(403, 'That setup link is not right.'); const pw = String(b.password || ''); if (pw.length < 10) throw new Stop(400, 'Use at least 10 characters.'); const salt = rand(16), r = await env.DB.prepare('INSERT OR IGNORE INTO meta(k,v) VALUES(?,?)').bind('pw', `${salt}.${await stretch(pw, salt)}`).run(); if (!r.meta.changes) throw new Stop(409, 'A password is already set. Sign in instead.'); return signIn(env); }
  if (at === 'POST login') { const ip = await tries(req, env), b = await body(req, 2000), p = await meta(env, 'pw'); if (!p) throw new Stop(409, 'Open your setup link first.'); const [salt, h] = p.split('.'); if (!same(await stretch(String(b.password || '').slice(0, 200), salt), h)) throw new Stop(403, 'Wrong password.'); await env.DB.prepare('DELETE FROM tries WHERE ip=?').bind(ip).run(); return signIn(env); }
  const who = await session(req, env); if (!who) throw new Stop(401, 'Signed out. Reload the page and sign in.');
  if (at === 'POST logout') { await env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(await sha(who)).run(); return json({ ok: true }, 200, { 'set-cookie': 's=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' }); }
  if (at === 'GET data') { const { results } = await env.DB.prepare('SELECT kind,v FROM rows').all(), o = { seeded: !!(await meta(env, 'seeded')) }; for (const k of KINDS) o[k] = results.filter((r) => r.kind === k).map((r) => JSON.parse(r.v)); return json(o); }
  if (at === 'POST seeded') { await setMeta(env, 'seeded', '1'); return json({ ok: true }); }
  const [root, a, b] = path.split('/');
  if (root === 'data' && KINDS.includes(a) && OKID.test(b || '')) { if (m === 'PUT') { const v = await body(req); await env.DB.prepare('INSERT INTO rows(kind,id,v) VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET v=excluded.v').bind(a, b, JSON.stringify(v)).run(); return json({ ok: true }); } if (m === 'DELETE') { await env.DB.prepare('DELETE FROM rows WHERE kind=? AND id=?').bind(a, b).run(); return json({ ok: true }); } }
  if (root === 'art' && OKID.test(a || '') && !b) {
    if (m === 'PUT') { const type = req.headers.get('content-type') || ''; if (!/^image\/[\w.+-]+$/.test(type)) throw new Stop(415, 'Pictures only.'); const x = await req.arrayBuffer(); if (x.byteLength > 24e6) throw new Stop(413, 'That picture is over 24 MB.'); await env.KV.put(`art/${a}`, x, { metadata: { type } }); return json({ ok: true }); }
    if (m === 'GET') { const r = await env.KV.getWithMetadata(`art/${a}`, 'arrayBuffer'); return r.value ? new Response(r.value, { headers: { ...SAFE, 'content-type': r.metadata?.type || 'application/octet-stream', 'content-security-policy': "sandbox; default-src 'none'", 'content-disposition': 'attachment' } }) : json({ error: 'Not found' }, 404); } }
  if (at === 'POST file') { const x = await req.arrayBuffer(), h = new Uint8Array(x.slice(0, 4)), ext = h[0] === 137 && h[1] === 80 && h[2] === 78 ? 'png' : h[0] === 255 && h[1] === 216 ? 'jpg' : ''; if (!ext) throw new Stop(415, 'Pictures only.'); if (x.byteLength > 24e6) throw new Stop(413, 'The print file is over 24 MB. Make the art smaller or simpler.'); const id = rand(24); await env.KV.put(`f/${id}.${ext}`, x, { expirationTtl: 30 * DAY }); return json({ id }); }
  if (at === 'GET printful') return json(await status(env));
  if (at === 'POST printful/key') { const k = String((await body(req, 4000)).key || '').trim(); if (k.length < 20 || /\s/.test(k)) throw new Stop(400, 'That does not look like a Printful key.'); const s = (await pf(env, '/stores', {}, k)).map((x) => ({ id: String(x.id), name: x.name, type: x.type })); await env.DB.prepare("DELETE FROM meta WHERE k='store'").run(); await setMeta(env, 'pf', await seal(env, k)); await setMeta(env, 'stores', JSON.stringify(s)); const own = s.filter((x) => x.type === 'native'); if (own.length === 1) await setMeta(env, 'store', own[0].id); return json(await status(env)); }
  if (at === 'POST printful/store') { const id = String((await body(req, 200)).id), s = (await status(env)).stores.find((x) => x.id === id); if (!s) throw new Stop(400, 'Pick a store from the list.'); if (s.type !== 'native') throw new Stop(422, 'Printful only takes products this way in a store of the type "Manual order / API".'); await setMeta(env, 'store', id); return json(await status(env)); }
  if (at === 'DELETE printful') { await env.DB.prepare("DELETE FROM meta WHERE k IN ('pf','store','stores')").run(); return json(await status(env)); }
  if (m === 'GET' && root === 'printful' && a === 'area') return json(await area(env, Number(b)));
  if (at === 'POST printful/product') return json(await send(env, await body(req, 20000), url.origin));
  throw new Stop(404, 'Not found');
}
const GATE = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><link rel="manifest" href="/app.webmanifest"><link rel="apple-touch-icon" href="/icon.png"><meta name="apple-mobile-web-app-title" content="Fit Link"><title>Fit Link Builder</title><style>body{margin:0;min-height:100vh;min-height:100dvh;box-sizing:border-box;display:grid;place-content:center;background:#f3b3bf;color:#111;font:17px/1.45 Arial,sans-serif;padding:20px}form{display:grid;gap:12px;width:min(360px,88vw)}h1{font-size:38px;line-height:1.05;margin:0}p{margin:0}input,button{font:inherit;padding:12px;border:1px solid #111;border-radius:4px;min-height:48px}button{background:#111;color:#fff;font-weight:700;cursor:pointer}</style><form><h1>Fit Link Builder</h1><p id="t"></p><label for="p">Password</label><input id="p" type="password" required maxlength="200"><button>Open</button><p id="m" role="alert"></p></form><script>const c=location.hash.startsWith('#setup=')?location.hash.slice(7):'',$=(i)=>document.getElementById(i);$('t').textContent=c?'Choose a password, 10 characters or more. Only you will have it.':'';$('p').autocomplete=c?'new-password':'current-password';document.querySelector('form').onsubmit=async(e)=>{e.preventDefault();$('m').textContent='Opening...';const r=await fetch('/api/'+(c?'setup':'login'),{method:'POST',headers:{'x-flb':'1'},body:JSON.stringify({code:c,password:$('p').value})}).catch(()=>null),j=await r?.json().catch(()=>null);if(r?.ok){history.replaceState(null,'','/');location.reload()}else $('m').textContent=j?.error||'Could not reach the server.'}</script></html>`;
// Lets a phone keep the app on its home screen. Both files are public and hold nothing private.
const ICON = 'iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAMAAABlApw1AAAAYFBMVEX/wM3/v8z/v8v/vsr9u8f3tsL0s7/zs7/ys7/ysr7xsb3wsb3wsLzvsLzfpbCmfISEY2mCYmhYREgqIyQVFBQUFBQUExMSEhISERERERENDg4ICwoFCAgBBgUABQQAAgJjEP5VAAAEcElEQVR42u3c23bbKhAGYBxANqKgAwqqTvb7v2VHcrzrJI6N0WF7r/1zk4uadD6YQWLaZbb/jw8GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMD/EaB0+Ge1ej2ATkT4h0WiXwyQam6yJPTTSWa4Tl8JYCTPnOOBMaXcuYxL8zIAvWe27I6lDMxsJctjV1q21y8BUIYneTVUrbNhAiWta2lCnnCj/n3AlD3Hpmoab0UYQFjf0ITjInnE5mbPG2VPV9UU0ZDxoHAMzwby1lVHefQ2N4/YzOyRlD01LegIKPmvkFm/eDkCaMtqyiM5M4/Y7Oxpp2BoRVtnQopASePa+jynamfnEVsie87jPSyHxgx6v8yZn0dsiew5D9+XIuBJkIqyv541M4/YEtlziaUL2ALagM5/mjYvj6IAOt19zp4LwMn9g5VUe+m+AD7yaJfqjQDKCEHL77+EMa7lsdg9WEizK47Vt4ne0yYIEZNHLCJ7aPmH9nsU41p2GbsrMCzr6lszq3agTYjIo+cB3BZtX92Mgo7Syt4rA8Nt1f4wterbwvL1AYfMDY1vfhi+uycY4+9+ntsMLjusDNCiON3OnsvDgATsdi4rwyj+9zuTq/ZUCL0ugGf9vfhpHVs/nonqe/h08tIf3p1c9RlfF3BIDu52FV4J+rEc9fW9V2k9ln7/IP66c/QXrFsDhuXH+1vQ1J6erZZzqYzRNIxRknNLz21/n07HcM7MykVMt5GfzpFPZ2JVZlbsuKDBd8JmZTW0D+DTGSbV2qfQPy/Dd0MhQu/KIs9o5EXpegr/ETv8hXwWQIus883DUXuqhePQ0RiOlPu+fjyH3qWEXv9Btk9ciGA0VJ4c04+Qz9OrVLLf4En8cSNcfgTfSWcCpqZCvXz8dXBbY24KmZAyjtmAMmIDYgBa2HV2wAq9CYCSyPV+6fh972TMtTIGQGW8BiCmhGN3wCxexqFNmWXuxIYXx4XLmG6jURsQB0ipjJdOISrhdDPA197OEhVQxsUfCfjUXVtivA9xJRzd2ErS63tNHVXRV7PoJpMm+y0B5u1vGdO7cxchqLu/b9hUwm9mUwC9EPnm90f4JxdxqtK56U4fhN+Nt1JtCqD3iamM67GxWRzy509Vuj4eirG9Wp9LOLY/HQ2gMvbn8C1nRQygYNyeCX54uhkxG3BItGubMfydjHquTU8uuRsJTet0ctgYMLYnTufw1e2G7WPAjqZOhNPzzYj5ACrj3LKpgxUPmPpdjH6RVJsDKIkuDbg5gHPLLjqBZv0j3+HSe5sHGPt28fEv8l8N5gJmDQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgY0A+VP7JUQ356wBYcer6J0d3KtirALTIXPn0cJnQLwLYKykihlzka56W+X4hlUaMZb6mCl8SBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAduMPP8hqyKpLNfwAAAAASUVORK5CYII=';
const MANIFEST = JSON.stringify({ name: 'Fit Link Builder', short_name: 'Fit Link', start_url: '/', display: 'standalone', background_color: '#f3b3bf', theme_color: '#f3b3bf', icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png' }] });
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, env, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('No', { status: 405 });
      const f = /^\/f\/([0-9a-f]{48}\.(png|jpg))$/.exec(url.pathname); // Printful fetches art here. The names cannot be guessed and expire.
      if (f) { const v = await env.KV.get('f/' + f[1], 'stream'); return v ? new Response(v, { headers: { 'content-type': f[2] === 'png' ? 'image/png' : 'image/jpeg', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } }) : new Response('Not found', { status: 404 }); }
      if (url.pathname === '/icon.png') return new Response(Uint8Array.from(atob(ICON), (c) => c.charCodeAt(0)), { headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' } });
      if (url.pathname === '/app.webmanifest') return new Response(MANIFEST, { headers: { 'content-type': 'application/manifest+json' } });
      if (url.pathname !== '/') return new Response('Not found', { status: 404 });
      const page = (await session(req, env)) ? await env.KV.get('app', 'stream') : GATE; return new Response(page || 'The app has not been uploaded yet.', { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, ...SAFE } });
    } catch (e) { if (e instanceof Stop) return json({ error: e.message }, e.status); console.error(e?.name, e?.message); return json({ error: e?.name === 'TimeoutError' ? 'Printful took too long. Check your Printful products before you try again.' : 'Something went wrong on the server.' }, 500); }
  },
};
