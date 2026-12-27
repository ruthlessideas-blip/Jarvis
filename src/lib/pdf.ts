// A small PDF writer for letter pages: text, lines, boxes and JPEG pictures. Units are points from the top left.
const enc = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
const WIN: Record<string, string> = { '\u2019': "'", '\u2018': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u2033': '"', '\u2032': "'", '\u2022': '\u00b7' };
const plain = (s: string) => s.replace(/[\u2010-\u2033]/g, (c) => WIN[c] ?? c), esc = (s: string) => s.replace(/[\\()]/g, '\\$&'), n2 = (n: number) => String(Math.round(n * 100) / 100);
const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => n2(v / 255)).join(' '); };
// Helvetica widths for space to tilde, in thousandths of the type size. Bold runs about 6% wider.
const W1: number[] = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
export const wide = (s: string, size: number, bold = false) => ([...plain(s)].reduce((t, c) => t + (W1[c.charCodeAt(0) - 32] ?? (c.charCodeAt(0) > 255 ? 1000 : 560)), 0) / 1000) * size * (bold ? 1.06 : 1);
export class Pdf {
  readonly w = 612; readonly h = 792; private pages: { ops: string[]; pics: Set<number> }[] = []; private pics: { w: number; h: number; data: Uint8Array }[] = [];
  page() { this.pages.push({ ops: [], pics: new Set() }); return this; }
  get count() { return this.pages.length; }
  private put(s: string, page = this.pages.length - 1) { this.pages[page].ops.push(s); }
  text(s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: string; page?: number } = {}) {
    const size = o.size ?? 10, t = plain(s); if (/[^\x20-\xff]/.test(t) && typeof document !== 'undefined') { this.drawn(t, x, y, size, !!o.bold, o.color); return; }
    this.put(`BT /${o.bold ? 'B' : 'F'} ${size} Tf ${rgb(o.color || '#111111')} rg ${n2(x)} ${n2(this.h - y)} Td (${esc(t.replace(/[^\x20-\xff]/g, '?'))}) Tj ET`, o.page);
  }
  /** Letters outside the built-in font, such as Japanese or Greek, go in as a picture. */
  private drawn(s: string, x: number, y: number, size: number, bold: boolean, color = '#111111') { const c = document.createElement('canvas'), k = 4, g = c.getContext('2d')!, f = `${bold ? '700 ' : ''}${size * k}px Arial, sans-serif`; g.font = f; const w = Math.ceil(g.measureText(s).width) + 4; c.width = w; c.height = Math.ceil(size * k * 1.5); g.fillStyle = '#fff'; g.fillRect(0, 0, w, c.height); g.font = f; g.fillStyle = color; g.fillText(s, 0, size * k * 1.1); this.image(c, x, y - size * 1.1, w / k, c.height / k); }
  /** Wraps to a width and returns the y after the last line. */
  para(s: string, x: number, y: number, width: number, o: { size?: number; bold?: boolean; color?: string; lead?: number } = {}): number {
    const size = o.size ?? 10, lead = o.lead ?? size * 1.35; for (const p of s.split('\n')) { let line = ''; for (let word of p.split(/\s+/)) { while (wide(word, size, o.bold) > width && word.length > 4) { let n = word.length - 1; while (n > 1 && wide(word.slice(0, n), size, o.bold) > width) n--; if (line) { this.text(line, x, y, o); y += lead; line = ''; } this.text(word.slice(0, n), x, y, o); y += lead; word = word.slice(n); } const t = line ? `${line} ${word}` : word; if (line && wide(t, size, o.bold) > width) { this.text(line, x, y, o); y += lead; line = word; } else line = t; } this.text(line, x, y, o); y += lead; } return y;
  }
  rect(x: number, y: number, w: number, h: number, fill?: string, stroke?: string) { this.put(`${fill ? rgb(fill) + ' rg ' : ''}${stroke ? rgb(stroke) + ' RG .7 w ' : ''}${n2(x)} ${n2(this.h - y - h)} ${n2(w)} ${n2(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`); }
  line(x1: number, y1: number, x2: number, y2: number, color = '#999999', w = 0.7) { this.put(`${rgb(color)} RG ${w} w ${n2(x1)} ${n2(this.h - y1)} m ${n2(x2)} ${n2(this.h - y2)} l S`); }
  /** Places a canvas inside a box, keeping its shape. Give `bg` for pictures with see-through parts. */
  fit(c: HTMLCanvasElement, x: number, y: number, w: number, h: number, bg = '#ffffff', q = 0.86) { const k = Math.min(w / c.width, h / c.height), W = c.width * k, H = c.height * k; this.image(c, x + (w - W) / 2, y + (h - H) / 2, W, H, bg, q); }
  image(c: HTMLCanvasElement, x: number, y: number, w: number, h: number, bg = '#ffffff', q = 0.86) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d')!; g.fillStyle = bg; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, 0, 0); this.jpeg(Uint8Array.from(atob(o.toDataURL('image/jpeg', q).split(',')[1]), (v) => v.charCodeAt(0)), o.width, o.height, x, y, w, h); }
  jpeg(data: Uint8Array, pw: number, ph: number, x: number, y: number, w: number, h: number) { const i = this.pics.push({ w: pw, h: ph, data }) - 1; this.pages.at(-1)!.pics.add(i); this.put(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(this.h - y - h)} cm /I${i} Do Q`); }
  bytes(title: string): Uint8Array {
    const parts: Uint8Array[] = [], at: number[] = []; let pos = 0; const add = (b: Uint8Array) => { parts.push(b); pos += b.length; }, obj = (n: number, head: string, data?: Uint8Array) => { at[n] = pos; add(enc(`${n} 0 obj\n${head}\n`)); if (data) { add(enc('stream\n')); add(data); add(enc('\nendstream\n')); } add(enc('endobj\n')); };
    const P = this.pages.length, pic = (i: number) => 6 + P * 2 + i; add(enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${P}/Kids[${this.pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}]>>`); obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'); obj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'); obj(5, `<</Title(${esc(plain(title).replace(/[^\x20-\xff]/g, '?'))})/Producer(Fit Link Builder)>>`);
    this.pages.forEach((p, i) => { const s = enc(p.ops.join('\n')); obj(6 + i * 2, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${this.w} ${this.h}]/Contents ${7 + i * 2} 0 R/Resources<</Font<</F 3 0 R/B 4 0 R>>/XObject<<${[...p.pics].map((k) => `/I${k} ${pic(k)} 0 R`).join('')}>>>>>>`); obj(7 + i * 2, `<</Length ${s.length}>>`, s); });
    this.pics.forEach((p, i) => obj(pic(i), `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.data.length}>>`, p.data));
    const x = pos, n = at.length; add(enc(`xref\n0 ${n}\n0000000000 65535 f \n${at.slice(1).map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x}\n%%EOF`)); const out = new Uint8Array(pos); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
}
