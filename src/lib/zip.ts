// A small ZIP writer. Pictures and PDFs are already compressed, so files are stored as they are.
const T = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
export const crc = (b: Uint8Array) => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export interface Entry { name: string; data: Uint8Array }
export function zip(files: Entry[], when = new Date()): Blob {
  const enc = new TextEncoder(), out: Uint8Array[] = [], dir: Uint8Array[] = [], used = new Set<string>(); let at = 0; const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  for (const f of files) {
    let nm = f.name; for (let i = 2; used.has(nm); i++) nm = f.name.replace(/(\.\w+)?$/, `-${i}$1`); used.add(nm); const n = enc.encode(nm), sum = crc(f.data), h = new Uint8Array(30 + n.length), v = new DataView(h.buffer), e = new Uint8Array(46 + n.length), w = new DataView(e.buffer);
    v.setUint32(0, 0x04034b50, true); w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); for (const [q, o] of [[v, 4], [w, 6]] as const) { q.setUint16(o, 20, true); q.setUint16(o + 2, 0x800, true); q.setUint16(o + 6, time, true); q.setUint16(o + 8, day, true); q.setUint32(o + 10, sum, true); q.setUint32(o + 14, f.data.length, true); q.setUint32(o + 18, f.data.length, true); q.setUint16(o + 22, n.length, true); }
    w.setUint32(42, at, true); h.set(n, 30); e.set(n, 46); out.push(h, f.data); dir.push(e); at += h.length + f.data.length;
  }
  const size = dir.reduce((t, d) => t + d.length, 0), end = new Uint8Array(22), v = new DataView(end.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); return new Blob([...out, ...dir, end] as BlobPart[], { type: 'application/zip' });
}
