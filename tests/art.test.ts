import test from 'node:test';
import assert from 'node:assert/strict';
class ID { data: Uint8ClampedArray; width: number; height: number; constructor(w: number, h: number) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } }
(globalThis as any).ImageData = ID;
const { applyLook, dropBackground, palette, stylize, TECHS } = await import('../src/lib/art.ts');

/** Red disc with a blue core on a white background. */
const disc = (bg: number) => { const m = new ID(200, 200) as unknown as ImageData; for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) { const r = Math.hypot(x - 100, y - 100), o = (y * 200 + x) * 4; m.data.set(r < 25 ? [20, 40, 200, 255] : r < 60 ? [220, 30, 30, 255] : [255, 255, 255, bg], o); } return m; };
const px = (m: ImageData, x: number, y: number) => [...m.data.slice((y * m.width + x) * 4, (y * m.width + x) * 4 + 4)];

test('background removal clears the outside and keeps the art', () => { const m = dropBackground(disc(255)); assert.equal(px(m, 5, 5)[3], 0); assert.equal(px(m, 100, 60)[3], 255); });
test('palette finds the real ink colors', () => { const p = palette(disc(0).data, 2).sort((a, b) => a[0] - b[0]); assert.ok(p[0][2] > 180 && p[1][0] > 200); });
for (const t of TECHS) test(`${t.id} covers the art and stays off the rest`, () => {
  const { color, surface } = stylize(disc(0), { tech: t.id, inks: 2, border: '#ffffff', cloth: '#202020' }); let inside = 0, outside = 0;
  for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) { const a = color.data[(y * 200 + x) * 4 + 3], r = Math.hypot(x - 100, y - 100); if (r < 50) inside += a; if (r > 88) outside += a; }
  assert.ok(inside > 0, 'art drawn'); assert.equal(outside, 0);
  let hi = 0, lo = 255; for (let i = 0; i < surface.data.length; i += 4) if (color.data[i + 3] > 200) { hi = Math.max(hi, surface.data[i]); lo = Math.min(lo, surface.data[i]); }
  if (t.raised) assert.ok(hi > 150, 'raised off the cloth'); if (t.id === 'inlay' || t.id === 'deboss') assert.ok(lo < 110 && hi < 160, 'sits in the cloth, not on it');
});
for (const l of ['stencil', 'duotone', 'lineart', 'poster', 'mono', 'pixel'] as const) test(`${l} look leaves something to print`, () => { const m = disc(0); applyLook(m, l, '#ff0000', '#00ff00'); let n = 0; for (let i = 3; i < m.data.length; i += 4) n += m.data[i] > 100 ? 1 : 0; assert.ok(n > 200); });
