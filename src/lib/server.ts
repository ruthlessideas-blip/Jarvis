// Talks to the private server in server/worker.js. Only active when that server delivered this page.
export const onServer = document.documentElement.dataset.server === '1';
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Blob, r = await fetch('/api/' + path, { method, keepalive: document.hidden && typeof body === 'object' && !raw && JSON.stringify(body).length < 60000, headers: { 'x-flb': '1', ...(raw && (body as Blob).type ? { 'content-type': (body as Blob).type } : {}) }, body: body === undefined ? undefined : raw ? (body as Blob) : JSON.stringify(body) }).catch(() => { throw new Error('The server did not answer. Check your connection.'); });
  const j = await r.json().catch(() => ({})); if (r.status === 401) dispatchEvent(new Event('signedout')); if (!r.ok) throw new Error(j.error || `The server answered ${r.status}.`); return j;
}
export interface Link { member?: boolean; connected: boolean; stores: { id: string; name: string; type: string }[]; store?: string }
