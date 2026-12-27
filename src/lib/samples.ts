// Three made-up brands so the studio opens mid-use. Delete them from the Brands page.
import { shapeOf } from './garments.ts';
import { ppi } from './blanks.ts';
import type { Brand, Collab, Design, Family, Layer, Tech } from './types.ts';

const draw = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void) => new Promise<Blob>((ok) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); c.toBlob((b) => ok(b!), 'image/png'); });
const path = (g: CanvasRenderingContext2D, d: string, fill: string) => { g.fillStyle = fill; g.fill(new Path2D(d)); };

const cherries = () => draw(1600, 1600, (g) => {
  g.scale(1.6, 1.6); g.lineWidth = 34; g.lineCap = 'round'; g.strokeStyle = '#7fae5a'; g.stroke(new Path2D('M300 660C330 430 440 260 640 150C640 330 690 470 720 610'));
  path(g, 'M640 150C520 60 340 70 230 190C360 270 540 260 640 150Z', '#7fae5a');
  for (const [x, y, r] of [[290, 760, 180], [730, 720, 180]]) { g.fillStyle = '#d42a3c'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#fff4e6'; g.beginPath(); g.ellipse(x - 72, y - 66, 26, 52, 0.7, 0, 7); g.fill(); }
});
const wave = () => draw(1800, 1100, (g) => {
  g.scale(1.8, 1.8); g.beginPath(); g.roundRect(10, 10, 980, 590, 90); g.clip(); g.fillStyle = '#f0b440'; g.fillRect(0, 0, 1000, 620); g.fillStyle = '#e4572e'; g.beginPath(); g.arc(690, 300, 160, 0, 7); g.fill();
  path(g, 'M0 380C120 150 330 90 470 210C540 270 520 370 430 370C380 370 360 320 395 290C320 270 260 350 330 440C460 580 760 480 1000 400V620H0Z', '#1d5c7a'); path(g, 'M0 520C240 440 420 620 640 560C780 520 900 500 1000 520V620H0Z', '#f7efdd');
});
const field = () => draw(1700, 2000, (g) => {
  const s = g.createLinearGradient(0, 0, 0, 1400); s.addColorStop(0, '#26262a'); s.addColorStop(0.55, '#8d8d90'); s.addColorStop(1, '#f6f6f6'); g.fillStyle = s; g.fillRect(0, 0, 1700, 2000);
  const r = g.createRadialGradient(850, 760, 20, 850, 760, 470); r.addColorStop(0, '#fff'); r.addColorStop(0.72, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 1700, 2000);
  path(g, 'M0 1180L260 900L420 1040L700 720L960 1010L1180 860L1700 1240V2000H0Z', '#6b6b6e'); path(g, 'M0 1420L300 1200L620 1380L1000 1160L1360 1390L1700 1260V2000H0Z', '#3a3a3d');
  for (let i = -14; i < 15; i++) { g.strokeStyle = i % 2 ? '#e8e8e8' : '#1c1c1e'; g.lineWidth = 34; g.beginPath(); g.moveTo(850 + i * 34, 1440); g.lineTo(850 + i * 190, 2020); g.stroke(); }
});
const arrow = () => draw(1200, 1200, (g) => { path(g, 'M600 60L1090 560H810V1140H390V560H110Z', '#111'); path(g, 'M600 250L820 480H690V1010H510V480H380Z', '#ffd23f'); });

export const newLayer = (d: Pick<Design, 'family' | 'blankId' | 'size' | 'photoId'>, spot: string, p: Partial<Layer>): Layer => {
  const back = spot === 'fullBack' || spot === 'upperBack' || spot === 'hood', s = shapeOf(d.family, back ? 'back' : 'front'), q = s.spots[spot] || s.spots.center;
  return { id: Math.random().toString(36).slice(2, 9), kind: 'image', name: 'Artwork', side: q.side, zone: q.zone, look: 'original', tech: 'print', inks: 4, border: '#f4efe2', removeBg: false, x: q.x, y: q.y, w: q.w * ppi(d, q.side), rot: 0, ...p };
};
export async function sampleData() {
  const art = [{ id: 's-cherry', blob: await cherries() }, { id: 's-wave', blob: await wave() }, { id: 's-field', blob: await field() }, { id: 's-arrow', blob: await arrow() }];
  const t = Date.now(), brands: Brand[] = [
    { id: 's-b1', name: 'Cherry Street', tagline: 'Athletic dept. of nowhere', story: 'A made-up school with a very real sports department. Varsity shapes, soft colors, heavy trim.', colors: ['#f3b6c1', '#1f4a38', '#f4ead7', '#d42a3c', '#7fae5a'], font: 'Graduate', logoId: 's-cherry', tier: 'premium', created: t },
    { id: 's-b2', name: 'Saltline', tagline: 'Made for the drive home', story: 'Coastal workwear in sun-faded colors. Panels and seams do the talking, not logos.', colors: ['#5fa8bf', '#f4ead2', '#1d5c7a', '#e4572e', '#f0b440'], font: 'Alfa Slab One', logoId: 's-wave', tier: 'premium', created: t + 1 },
    { id: 's-b3', name: 'Field Dept', tagline: 'Go outside anyway', story: 'One-ink graphics on heavyweight blanks. Fast to make, easy to restock.', colors: ['#ffd23f', '#17171a', '#e9e6dd', '#3f5e3a', '#c2552d'], font: 'Archivo', logoId: 's-arrow', tier: 'core', created: t + 2 }];
  const mk = (id: string, brandId: string, name: string, family: Family, c: string[], fabric: Design['fabric'], layers: Layer[], qty: number, retail: number, x: Partial<Design> = {}): Design => ({ id, brandId, name, family, colors: { body: c[0], sleeve: c[1], trim: c[2] }, fabric, wash: 'none', layers, qty, retail, status: 'idea', updated: t, ...x });
  const img = (f: Family, spot: string, artId: string, name: string, tech: Tech, p: Partial<Layer> = {}) => newLayer({ family: f }, spot, { artId, name, tech, ...p });
  const txt = (f: Family, spot: string, text: string, font: string, color: string, tech: Tech, p: Partial<Layer> = {}) => newLayer({ family: f }, spot, { kind: 'text', text, font, color, tech, name: text.split('\n')[0], ...p });
  const hy = shapeOf('hoodie', 'front').spots.center.y;
  const designs = [
    mk('s-d1', 's-b1', 'Inlaid cherry hoodie', 'hoodie', ['#1f4a38', '#1f4a38', '#f4ead7'], 'fleece', [img('hoodie', 'center', 's-cherry', 'Cherries', 'inlay', { w: 262, y: hy + 40, inks: 3 }), txt('hoodie', 'fullBack', 'CHERRY STREET', 'Graduate', '#f4ead7', 'chenille', { arch: 45, border: '#d42a3c', w: 330, inks: 2 })], 150, 198, { status: 'sample', updated: t + 9 }),
    mk('s-d2', 's-b1', 'Letterman', 'varsity', ['#d42a3c', '#f4ead7', '#1f4a38'], 'fleece', [img('varsity', 'leftChest', 's-cherry', 'Cherry letter', 'chenille', { w: 118, inks: 3 }), txt('varsity', 'fullBack', 'CHERRY\nSTREET', 'Graduate', '#f4ead7', 'applique', { border: '#1f4a38', w: 330, inks: 2 })], 60, 240),
    mk('s-d3', 's-b1', 'Practice cap', 'cap', ['#f4ead7', '#1f4a38', '#1f4a38'], 'twill', [img('cap', 'center', 's-cherry', 'Cherries', 'embroidery', { w: 170, inks: 3 })], 48, 38),
    mk('s-d4', 's-b2', 'Break panel crew', 'crewneck', ['#f4ead2', '#5fa8bf', '#1d5c7a'], 'fleece', [img('crewneck', 'center', 's-wave', 'Break panel', 'inlay', { zone: 'body', w: 350, y: 520, inks: 5 })], 200, 118, { updated: t + 9 }),
    mk('s-d5', 's-b2', 'Fisherman beanie', 'beanie', ['#1d5c7a', '#1d5c7a', '#1d5c7a'], 'knit', [img('beanie', 'center', 's-wave', 'Wave badge', 'patch', { inks: 5, border: '#e4572e' })], 72, 34),
    mk('s-d6', 's-b3', 'Long road tee', 'tee', ['#17171a', '#17171a', '#17171a'], 'jersey', [img('tee', 'full', 's-field', 'Long road', 'halftone', { border: '#ffd23f', w: 285, y: 470 }), txt('tee', 'center', 'FIELD DEPT', 'Archivo', '#ffd23f', 'screen', { w: 285, y: 676, inks: 1 })], 100, 42, { wash: 'pigment', updated: t + 9 }),
    mk('s-d7', 's-b3', 'Dept tote', 'tote', ['#e9e6dd', '#e9e6dd', '#17171a'], 'twill', [img('tote', 'center', 's-arrow', 'Arrow', 'screen', { inks: 2, w: 330 })], 100, 24)];
  designs.push(mk('s-d8', 's-b1', 'Two-hour delay', 'hoodie', ['#1f4a38', '#1f4a38', '#f4ead7'], 'fleece', [img('hoodie', 'leftChest', 's-cherry', 'Cherries', 'chenille', { w: 96, inks: 3 })], 24, 185, { updated: t + 8, badge: 'Limited run', seam: { finish: 'flatlock', thread: '#d42a3c' }, pieces: [{ id: 's-p1', family: 'tee', colors: { body: '#f3b6c1', sleeve: '#f3b6c1', trim: '#d42a3c' }, fabric: 'jersey', wash: 'none', kind: 'left', pos: 0, angle: 180 }] }));
  const collabs: Collab[] = [{ id: 's-c1', name: 'Homecoming at the beach', a: 's-b1', b: 's-b2', splitA: 50, units: 300, okA: true, okB: false, notes: 'Two pieces, one release. Both marks on every hang tag.', created: t }];
  designs[1].collabId = 's-c1';
  return { brands, designs, collabs, art };
}
