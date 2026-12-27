import test from 'node:test';
import assert from 'node:assert/strict';
import { crc, zip } from '../src/lib/zip.ts';
import { Pdf, wide } from '../src/lib/pdf.ts';
import { apart, pantone } from '../src/lib/pantone.ts';
import { outlines, svgOf } from '../src/lib/trace.ts';
import { wornAt } from '../src/lib/type.ts';
import sizes from '../src/data/sizes.json' with { type: 'json' };
import catalog from '../src/data/catalog.json' with { type: 'json' };

test('zip lists every file, keeps its bytes and renames repeats', async () => {
  const b = new Uint8Array(await zip([{ name: 'a/x.txt', data: new TextEncoder().encode('hello') }, { name: 'a/x.txt', data: new TextEncoder().encode('again') }]).arrayBuffer()), t = new TextDecoder('latin1').decode(b);
  assert.equal(crc(new TextEncoder().encode('123456789')), 0xcbf43926); assert.ok(t.includes('hello') && t.includes('again') && t.includes('a/x-2.txt')); assert.equal(new DataView(b.buffer).getUint16(b.length - 12, true), 2);
});
test('pdf offsets point at the objects they name', () => {
  const p = new Pdf().page(); p.text('Fit (link) \\ builder', 40, 60); p.para('one two three four five six', 40, 90, 50); const s = Buffer.from(p.bytes('T')).toString('latin1'), x = +/startxref\n(\d+)/.exec(s)![1];
  assert.equal(s.slice(x, x + 4), 'xref'); s.slice(x).match(/\d{10} 00000 n/g)!.forEach((l, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, +l.slice(0, 10)))); assert.ok(s.includes('Fit \\(link\\) \\\\ builder'));
  assert.ok(Math.abs(wide('Hello', 10) - 22.78) < 0.01);
});
test('pantone finds an exact chip and calls black and white what they are', () => {
  assert.equal(pantone('#c8102e').code, 'PMS 186 C'); assert.equal(pantone('#ffffff').code, 'White'); assert.ok(pantone('#0c2340').off < 0.01); assert.equal(apart('#123456', '#123456'), 0); assert.ok(apart('#ff0000', '#00ff00') > 40);
});
test('tracing follows a square with a hole', () => {
  const w = 20, a = new Uint8Array(400); for (let y = 3; y < 17; y++) for (let x = 3; x < 17; x++) if (!(x > 7 && x < 12 && y > 7 && y < 12)) a[y * w + x] = 255;
  const o = outlines(a, w, 20); assert.equal(o.length, 2); const xs = o.flat().map((p) => p[0]); assert.ok(Math.min(...xs) > 2 && Math.max(...xs) < 18); assert.match(svgOf(a, w, 20, '#ff0000', 2), /width="2\.000in".*evenodd/);
});
test('worn-in look never removes all the ink', () => { assert.equal(wornAt(0), 0); assert.ok(wornAt(100) < 0.6); });
test('size guides are flat widths for garments that exist', () => {
  const ids = new Map(catalog.products.map((p) => [String(p.id), p])); assert.ok(Object.keys(sizes).length > 200);
  for (const [id, rows] of Object.entries(sizes as unknown as Record<string, [string, number, number, number?][]>)) { const p = ids.get(id); assert.ok(p, id); for (const r of rows) { assert.ok(p!.sizes.includes(r[0])); assert.ok(r[1] > 3 && r[2] > 3 && r[2] <= 42, `${id} ${r}`); } }
});
