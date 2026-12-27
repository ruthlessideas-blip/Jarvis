// Garment construction. Every shape is drawn as real pattern panels in a 1000 x 1100 space,
// so artwork can be cut to a panel, bend over its folds and stop at its seams.
import type { Fit } from './stitch.ts';
import type { Fabric, Family, Side, TagAt, Zone } from './types.ts';

export const W = 1000, H = 1100;
export type Role = 'body' | 'sleeve' | 'trim' | 'inside';
export interface Panel { path: Path2D; role: Role; zone: Zone | 'none'; arm?: 'L' | 'R' }
export interface Stroke { path: Path2D; w: number; v: number }
export interface Shape {
  fit: Fit;
  panels: Panel[]; seams: Path2D[]; stitches: Path2D[]; folds: Stroke[]; hardware: { path: Path2D; fill: string }[];
  perInch: number; top?: { y: number; name: string }; label?: { x: number; y: number };
  spots: Record<string, { side: Side; zone: Zone; x: number; y: number; w: number }>;
  /** Seams a print shop measures from. */
  collar: { y: number; name: string }; hem: { y: number; name: string };
  /** Middle of the right-hand cuff, and the direction the sleeve runs. */
  cuff?: { x: number; y: number; dx: number; dy: number; name: string };
  pocket?: Path2D; pocketTop?: number; opens?: 'zip' | 'snap';
  /** Close-ups, and where branded trims go. The sleeve one is the right-hand sleeve; the other side mirrors it. */
  crops: Partial<Record<'sleeve' | 'neck' | 'hem', [number, number, number, number]>>;
  tags: Partial<Record<TagAt, { x: number; y: number; zone: Zone }>>;
}
interface Upper {
  y0: number; nw: number; nd: number; sw: number; bw: number; ay: number; hw: number; hy: number;
  sl?: number; sa?: number; cw?: number; neck: 'crew' | 'v' | 'polo' | 'hood' | 'stand' | 'scoop';
  hem?: number; cuff?: number; pocket?: 'kangaroo' | 'welt' | 'chest'; open?: 'zip' | 'snap'; wIn: number; flare?: boolean;
}

export const FAMILIES: Record<Family, { label: string; group: string; fabric: Fabric; oz: string }> = {
  tee: { label: 'T-shirt', group: 'Tops', fabric: 'jersey', oz: '4.2 to 6.5 oz' },
  croptee: { label: 'Crop tee', group: 'Tops', fabric: 'jersey', oz: '4 to 6 oz' },
  longsleeve: { label: 'Long sleeve', group: 'Tops', fabric: 'jersey', oz: '4.5 to 6.5 oz' },
  tank: { label: 'Tank', group: 'Tops', fabric: 'jersey', oz: '4 to 6 oz' },
  polo: { label: 'Polo', group: 'Tops', fabric: 'rib', oz: '5 to 7 oz' },
  jersey: { label: 'Sports jersey', group: 'Tops', fabric: 'mesh', oz: '4 to 6 oz' },
  bra: { label: 'Sports bra', group: 'Tops', fabric: 'nylon', oz: '6 to 9 oz' },
  hoodie: { label: 'Hoodie', group: 'Layers', fabric: 'fleece', oz: '8 to 14 oz' },
  ziphoodie: { label: 'Zip hoodie', group: 'Layers', fabric: 'fleece', oz: '8 to 14 oz' },
  crewneck: { label: 'Crewneck', group: 'Layers', fabric: 'fleece', oz: '8 to 14 oz' },
  jacket: { label: 'Jacket', group: 'Layers', fabric: 'nylon', oz: 'shell weight' },
  varsity: { label: 'Varsity jacket', group: 'Layers', fabric: 'fleece', oz: '20 to 24 oz wool' },
  dress: { label: 'Dress', group: 'Bottoms and dresses', fabric: 'jersey', oz: '5 to 8 oz' },
  skirt: { label: 'Skirt', group: 'Bottoms and dresses', fabric: 'twill', oz: '6 to 10 oz' },
  pants: { label: 'Sweatpants', group: 'Bottoms and dresses', fabric: 'fleece', oz: '8 to 14 oz' },
  leggings: { label: 'Leggings', group: 'Bottoms and dresses', fabric: 'nylon', oz: '6 to 9 oz' },
  shorts: { label: 'Shorts', group: 'Bottoms and dresses', fabric: 'fleece', oz: '7 to 12 oz' },
  cap: { label: 'Cap', group: 'Accessories', fabric: 'twill', oz: 'cotton twill' },
  bucket: { label: 'Bucket hat', group: 'Accessories', fabric: 'twill', oz: 'cotton twill' },
  beanie: { label: 'Beanie', group: 'Accessories', fabric: 'knit', oz: 'acrylic or wool knit' },
  tote: { label: 'Tote', group: 'Accessories', fabric: 'twill', oz: '10 to 16 oz canvas' },
  bag: { label: 'Backpack and bags', group: 'Accessories', fabric: 'nylon', oz: '600D' },
  socks: { label: 'Socks', group: 'Accessories', fabric: 'knit', oz: 'cotton blend knit' },
};

const P = (d: string) => new Path2D(d);
const C = 500;
/** Mirrors a right-hand path around the center line. */
const mirror = (p: Path2D) => { const m = new Path2D(); m.addPath(p, new DOMMatrix([-1, 0, 0, 1, W, 0])); return m; };
const R = (n: number) => Math.round(n * 10) / 10;

function upper(o: Upper, side: Side): Shape {
  const { y0, nw, nd, sw, bw, ay, hw, hy } = o;
  const back = side === 'back';
  const sy = y0 + 42;
  const s: Shape = { panels: [], seams: [], stitches: [], folds: [], hardware: [], fit: { kind: 'upper', y0, ay, hy, bw, hw, sw: o.sl ? sw : sw - 10, neck: 0, arms: !!(o.sl && o.cw), hood: o.neck === 'hood', box: [C - bw, y0, C + bw, hy] }, perInch: (2 * bw) / o.wIn, top: { y: y0, name: 'high shoulder point' }, spots: {}, collar: { y: y0, name: 'collar seam' }, hem: { y: hy, name: 'hem' }, crops: {}, tags: {} };
  const depth = back ? Math.min(26, nd) : nd;
  s.fit.neck = o.neck === 'hood' ? y0 + (back ? 92 : 112) : y0 + depth;
  const hemY = o.hem ? hy - o.hem : hy;
  const vee = o.neck === 'v' && !back;

  const neckL = vee ? `L${C} ${y0 + depth}L${C + nw} ${y0}` : `C${C - nw * 0.85} ${y0 + depth * 0.95} ${C - nw * 0.4} ${y0 + depth} ${C} ${y0 + depth}C${C + nw * 0.4} ${y0 + depth} ${C + nw * 0.85} ${y0 + depth * 0.95} ${C + nw} ${y0}`;
  const drop = o.flare ? 34 : 9;

  // Sleeves sit behind the body so the armhole seam reads correctly.
  if (o.sl && o.cw) {
    const a = ((o.sa ?? 38) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    const c1 = [C + sw + cos * o.sl, sy + sin * o.sl], c2 = [c1[0] - sin * o.cw, c1[1] + cos * o.cw];
    const long = o.sl > 350;
    const mx = C + sw + cos * o.sl * 0.45 + (long ? 26 : 9), my = sy + sin * o.sl * 0.45 - (long ? 14 : 6);
    const nx = (C + bw + c2[0]) / 2 + (long ? 12 : 0), ny = (ay + c2[1]) / 2;
    const k0 = o.cuff ? o.cuff - 6 : 0, e1 = [c1[0] - cos * k0, c1[1] - sin * k0], e2 = [c2[0] - cos * k0, c2[1] - sin * k0];
    const sleeve = P(`M${C + sw - 26} ${sy - 8}Q${R(mx)} ${R(my)} ${R(e1[0])} ${R(e1[1])}L${R(e2[0])} ${R(e2[1])}Q${R(nx)} ${R(ny)} ${C + bw - 4} ${ay}Q${C + sw - 46} ${(sy + ay) / 2} ${C + sw - 26} ${sy - 8}Z`);
    const both: [Path2D, Role, Zone | 'none'][] = [[sleeve, 'sleeve', 'sleeves']];
    if (o.cuff) {
      const k = o.cuff, q = (p: number[], d: number) => `${R(p[0] - cos * d)} ${R(p[1] - sin * d)}`;
      both.push([P(`M${q([c1[0] + 4, c1[1]], k)}L${q([c1[0] - sin * 7, c1[1] + cos * 7], 0)}L${q([c2[0] + sin * 7, c2[1] - cos * 7], 0)}L${q([c2[0] - 4, c2[1]], k)}Z`), 'trim', 'none']);
      const line = P(`M${q(c1, k)}L${q(c2, k)}`); s.seams.push(line, mirror(line));
    } else {
      const k = 17, line = P(`M${R(c1[0] - cos * k)} ${R(c1[1] - sin * k)}L${R(c2[0] - cos * k)} ${R(c2[1] - sin * k)}`);
      s.stitches.push(line, mirror(line));
    }
    for (const [p, role, zone] of both) s.panels.push({ path: p, role, zone, arm: 'R' }, { path: mirror(p), role, zone, arm: 'L' });
    // Elbow and underarm folds.
    const n = long ? 7 : 3;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.7) / (n + 0.4), wob = Math.sin(i * 2.4 + 1) * 16;
      const px = C + sw + cos * o.sl * t, py = sy + sin * o.sl * t;
      const f = P(`M${R(px + 2)} ${R(py + 8 + wob)}q${R(-sin * o.cw * 0.45)} ${R(cos * o.cw * 0.5 + 20)} ${R(-sin * o.cw * (0.75 + 0.2 * Math.sin(i)))} ${R(cos * o.cw * 0.7 + (long ? 34 : 12))}`);
      s.folds.push({ path: f, w: long ? 19 : 14, v: i % 2 ? 0.55 : -0.6 }, { path: mirror(f), w: long ? 21 : 15, v: i % 2 ? -0.5 : 0.55 });
    }
    const arm = P(`M${C + sw - 26} ${sy - 8}Q${C + sw - 46} ${(sy + ay) / 2} ${C + bw - 4} ${ay}`);
    s.seams.push(arm, mirror(arm));
    s.cuff = { x: (c1[0] + c2[0]) / 2, y: (c1[1] + c2[1]) / 2, dx: cos, dy: sin, name: o.cuff ? 'from the cuff edge' : 'from the sleeve hem' };
    const xs = [C + sw - 40, c1[0], c2[0], C + bw - 4], ys = [sy - 20, c1[1], c2[1], ay]; s.crops.sleeve = [Math.min(...xs) - 20, Math.min(...ys) - 20, Math.max(...xs) - Math.min(...xs) + 40, Math.max(...ys) - Math.min(...ys) + 40];
    s.spots.sleeve = { side: 'front', zone: 'sleeves', x: C + sw + cos * o.sl * (long ? 0.42 : 0.5) - sin * o.cw * 0.42, y: sy + sin * o.sl * (long ? 0.42 : 0.5) + cos * o.cw * 0.42, w: 3 };
  }
  const shoulderX = o.sl ? sw - 26 : sw, shoulderY = o.sl ? sy - 8 : sy;
  const pull = o.sl ? 46 : 20;
  // Inside back of the neck, visible from the front.
  if (!back && o.neck !== 'hood') {
    s.panels.unshift({ path: P(`M${C - nw} ${y0}Q${C} ${y0 - 8} ${C + nw} ${y0}L${C + nw * 0.8} ${y0 + depth}Q${C} ${y0 + depth * 1.4} ${C - nw * 0.8} ${y0 + depth}Z`), role: 'inside', zone: 'neck' });
    s.label = { x: C, y: y0 + 16 };
  }
  const body = P(`M${C - nw} ${y0}${neckL}L${C + shoulderX} ${shoulderY}Q${C + sw - pull} ${(sy + ay) / 2} ${C + bw} ${ay}Q${C + (bw + hw) / 2 - (o.flare ? 40 : 7)} ${(ay + hemY) / 2} ${C + hw} ${hemY}Q${C} ${hemY + (o.hem ? 4 : drop)} ${C - hw} ${hemY}Q${C - (bw + hw) / 2 + (o.flare ? 40 : 7)} ${(ay + hemY) / 2} ${C - bw} ${ay}Q${C - sw + pull} ${(sy + ay) / 2} ${C - shoulderX} ${shoulderY}Z`);
  s.panels.push({ path: body, role: 'body', zone: 'body' });

  if (o.hem) {
    s.panels.push({ path: P(`M${C - hw} ${hemY}Q${C} ${hemY + 4} ${C + hw} ${hemY}L${C + hw - 9} ${hy}Q${C} ${hy + 8} ${C - hw + 9} ${hy}Z`), role: 'trim', zone: 'none' });
    s.seams.push(P(`M${C - hw} ${hemY}Q${C} ${hemY + 4} ${C + hw} ${hemY}`));
  } else {
    s.stitches.push(P(`M${C - hw + 2} ${hy - 19}Q${C} ${hy - 19 + drop} ${C + hw - 2} ${hy - 19}`), P(`M${C - hw + 2} ${hy - 14}Q${C} ${hy - 14 + drop} ${C + hw - 2} ${hy - 14}`));
  }
  if (!o.sl) for (const m of [0, 1]) { const p = P(`M${C + sw - 11} ${sy}Q${C + sw - pull - 11} ${(sy + ay) / 2} ${C + bw - 9} ${ay + 3}`); s.stitches.push(m ? mirror(p) : p); }

  // Neck finish.
  const ribW = o.neck === 'scoop' ? 12 : 21;
  if (o.neck === 'crew' || o.neck === 'v' || o.neck === 'scoop') {
    const d2 = depth + ribW, n2 = nw + ribW * 0.9;
    const inner = vee ? `L${C} ${y0 + depth}L${C - nw} ${y0}` : `C${C + nw * 0.85} ${y0 + depth * 0.95} ${C + nw * 0.4} ${y0 + depth} ${C} ${y0 + depth}C${C - nw * 0.4} ${y0 + depth} ${C - nw * 0.85} ${y0 + depth * 0.95} ${C - nw} ${y0}`;
    const outer = vee ? `M${C - n2} ${y0 + 4}L${C} ${y0 + d2 + 9}L${C + n2} ${y0 + 4}` : `M${C - n2} ${y0 + 4}C${C - n2 * 0.86} ${y0 + d2 * 0.95} ${C - n2 * 0.42} ${y0 + d2} ${C} ${y0 + d2}C${C + n2 * 0.42} ${y0 + d2} ${C + n2 * 0.86} ${y0 + d2 * 0.95} ${C + n2} ${y0 + 4}`;
    s.panels.push({ path: P(`${outer}L${C + nw} ${y0}${inner}Z`), role: 'trim', zone: 'none' });
    s.seams.push(P(outer));
  }
  if (o.neck === 'polo') {
    if (back) s.panels.push({ path: P(`M${C - nw - 14} ${y0 + 4}Q${C} ${y0 - 26} ${C + nw + 14} ${y0 + 4}L${C + nw + 30} ${y0 + 34}Q${C} ${y0 + 66} ${C - nw - 30} ${y0 + 34}Z`), role: 'trim', zone: 'none' });
    else {
      s.panels.push({ path: P(`M${C - 21} ${y0 + depth - 6}h42v128h-42Z`), role: 'body', zone: 'none' });
      s.seams.push(P(`M${C - 21} ${y0 + depth}v122h42v-122`));
      const c = P(`M${C + nw - 6} ${y0 - 14}L${C + 4} ${y0 + depth}L${C + 58} ${y0 + depth + 40}L${C + nw + 32} ${y0 + 26}Z`);
      s.panels.push({ path: c, role: 'trim', zone: 'none' }, { path: mirror(c), role: 'trim', zone: 'none' });
      s.seams.push(c, mirror(c));
      for (const y of [24, 62, 100]) s.hardware.push({ path: P(`M${C - 6} ${y0 + depth + y}a6 6 0 1 0 12 0a6 6 0 1 0-12 0`), fill: '#e9e6dd' });
    }
  }
  if (o.neck === 'stand') {
    s.panels.push({ path: P(back ? `M${C - nw - 8} ${y0 + 10}Q${C} ${y0 - 40} ${C + nw + 8} ${y0 + 10}Q${C} ${y0 + 46} ${C - nw - 8} ${y0 + 10}Z` : `M${C - nw - 8} ${y0 + 8}L${C - nw + 2} ${y0 - 26}Q${C - nw * 0.6} ${y0 + 26} ${C - 5} ${y0 + 34}L${C - 5} ${y0 + depth + 12}Q${C - nw * 0.7} ${y0 + depth} ${C - nw - 8} ${y0 + 8}Z M${C + nw + 8} ${y0 + 8}L${C + nw - 2} ${y0 - 26}Q${C + nw * 0.6} ${y0 + 26} ${C + 5} ${y0 + 34}L${C + 5} ${y0 + depth + 12}Q${C + nw * 0.7} ${y0 + depth} ${C + nw + 8} ${y0 + 8}Z`), role: 'trim', zone: 'none' });
  }
  if (o.neck === 'hood') {
    const hood = P(`M${C - 152} ${y0 + 30}C${C - 196} ${y0 - 95} ${C - 100} ${y0 - 172} ${C} ${y0 - 172}C${C + 100} ${y0 - 172} ${C + 196} ${y0 - 95} ${C + 152} ${y0 + 30}Q${C + 90} ${y0 + (back ? 84 : 92)} ${C} ${y0 + (back ? 92 : 112)}Q${C - 90} ${y0 + (back ? 84 : 92)} ${C - 152} ${y0 + 30}Z`);
    s.panels.push({ path: hood, role: 'body', zone: 'hood' });
    s.seams.push(P(`M${C - 152} ${y0 + 30}Q${C - 90} ${y0 + 92} ${C} ${y0 + (back ? 92 : 112)}Q${C + 90} ${y0 + 92} ${C + 152} ${y0 + 30}`));
    if (back) { s.seams.push(P(`M${C} ${y0 - 172}V${y0 + 92}`)); s.spots.hood = { side: 'back', zone: 'hood', x: C, y: y0 - 50, w: 5 }; }
    else {
      const open = `M${C} ${y0 + 92}C${C - 74} ${y0 + 50} ${C - 122} ${y0 - 10} ${C - 104} ${y0 - 66}C${C - 86} ${y0 - 122} ${C - 40} ${y0 - 130} ${C} ${y0 - 130}C${C + 40} ${y0 - 130} ${C + 86} ${y0 - 122} ${C + 104} ${y0 - 66}C${C + 122} ${y0 - 10} ${C + 74} ${y0 + 50} ${C} ${y0 + 92}Z`;
      s.panels.push({ path: P(open), role: 'inside', zone: 'neck' });
      s.stitches.push(P(`M${C - 8} ${y0 + 106}C${C - 94} ${y0 + 60} ${C - 142} ${y0 - 10} ${C - 122} ${y0 - 74}C${C - 100} ${y0 - 138} ${C - 40} ${y0 - 148} ${C} ${y0 - 148}C${C + 40} ${y0 - 148} ${C + 100} ${y0 - 138} ${C + 122} ${y0 - 74}C${C + 142} ${y0 - 10} ${C + 94} ${y0 + 60} ${C + 8} ${y0 + 106}`));
      s.label = { x: C, y: y0 - 36 };
      for (const m of [-1, 1]) s.hardware.push({ path: P(`M${C + m * 44} ${y0 + 78}q${m * 9} 60 ${m * 3} 158l${m * 9} 1q${m * 6}-100 ${-m * 2}-162Z`), fill: 'trim' });
    }
  }
  if (!back && o.open) {
    const top = o.neck === 'hood' ? y0 + 100 : y0 + depth;
    s.seams.push(P(`M${C} ${top}V${hy}`));
    if (o.open === 'zip') s.hardware.push({ path: P(`M${C - 5} ${top}h10V${hy}h-10Z`), fill: '#77777a' }, { path: P(`M${C - 5} ${top + 24}h10l3 34h-16Z`), fill: '#c9c9cc' });
    else for (let i = 0; i < 6; i++) s.hardware.push({ path: P(`M${C - 10} ${top + 34 + (i * (hy - top - 60)) / 5}a10 10 0 1 0 20 0a10 10 0 1 0-20 0`), fill: 'snap' });
  }
  if (!back && o.pocket === 'kangaroo') {
    const t = hemY - 205, k = P(`M${C - 128} ${t}H${C + 128}L${C + 188} ${t + 108}V${hemY - 6}H${C - 188}V${t + 108}Z`);
    s.panels.push({ path: k, role: 'body', zone: 'body' }); s.seams.push(k); s.pocket = k; s.pocketTop = t;
  }
  if (!back && o.pocket === 'welt') for (const m of [0, 1]) { const p = P(`M${C + bw - 118} ${hemY - 210}l52 118`); s.seams.push(m ? mirror(p) : p); }

  // Drape: pulls from the underarm, long hem folds, a soft chest.
  const span = hemY - ay;
  const F = (d: string, w: number, v: number, both = true) => { const p = P(d); s.folds.push({ path: p, w, v }); if (both) s.folds.push({ path: mirror(p), w: w * 1.1, v: v * 0.85 }); };
  F(`M${C + bw - 10} ${ay + 10}q-60 24-128 14`, 18, -0.62); F(`M${C + bw - 12} ${ay + 34}q-54 40-118 46`, 18, 0.6);
  F(`M${C + bw - 14} ${ay + 58}q-40 60-94 92`, 20, -0.5);
  if (span > 180) {
    F(`M${C + hw - 46} ${hemY - 6}q-16-${R(span * 0.3)} 10-${R(span * 0.58)}`, 26, 0.55);
    F(`M${C + hw - 88} ${hemY - 4}q-22-${R(span * 0.24)}-6-${R(span * 0.48)}`, 24, -0.55);
    F(`M${C - 34} ${hemY}q-20-${R(span * 0.2)} 8-${R(span * 0.42)}`, 32, 0.34, false);
    F(`M${C + 52} ${hemY}q14-${R(span * 0.16)}-6-${R(span * 0.34)}`, 30, -0.36, false);
    F(`M${C - bw + 26} ${ay + span * 0.55}q90 34 190 6`, 24, -0.3, false); F(`M${C + bw - 22} ${ay + span * 0.7}q-110 40-210 2`, 24, 0.28, false);
  }
  if (o.flare) for (let i = 0; i < 6; i++) F(`M${C - hw + 60 + i * ((hw * 2 - 120) / 5)} ${hemY}Q${C - hw / 2 + 60 + i * 60} ${ay + span * 0.6} ${C - 110 + i * 44} ${ay + span * 0.3}`, 26, i % 2 ? 0.8 : -0.8, false);
  F(`M${C + nw + 14} ${y0 + 20}q-10 60-46 104`, 18, -0.22);

  const ch = y0 + depth;
  const inch = s.perInch;
  s.collar = { y: o.neck === 'hood' ? y0 + (back ? 92 : 112) : o.neck === 'polo' ? (back ? y0 + 50 : y0 + depth) : o.neck === 'stand' ? (back ? y0 + 28 : ch + 12) : ch + ribW, name: o.neck === 'hood' ? 'hood seam' : 'collar seam' };
  s.hem = { y: hemY, name: o.hem ? 'hem rib' : 'hem' }; if (!back && o.open) s.opens = o.open;
  s.crops.hem = [C + hw - 220, hemY - 150, 270, 200]; s.tags.hem = { x: C + hw - 52, y: hemY - (o.hem ? 24 : 46), zone: 'body' }; s.tags.patch = { x: C + bw * 0.47, y: y0 + (o.neck === 'hood' ? 165 : 160), zone: 'body' };
  if (s.label) { s.crops.neck = o.neck === 'hood' ? [C - 150, y0 - 170, 300, 290] : [C - 130, y0 - 4, 260, 170]; s.tags.neck = { x: C, y: s.label.y + (o.neck === 'hood' ? 20 : 18), zone: 'neck' }; }
  s.spots.leftChest = { side: 'front', zone: 'body', x: C + bw * 0.47, y: y0 + (o.neck === 'hood' ? 165 : 160), w: 3.5 };
  s.spots.center = { side: 'front', zone: 'body', x: C, y: (o.neck === 'hood' ? y0 + 112 : ch) + inch * (o.neck === 'hood' ? 5 : 6.5), w: 10 };
  s.spots.full = { side: 'front', zone: 'body', x: C, y: (ch + hemY) / 2 + 10, w: 12 };
  s.spots.upperBack = { side: 'back', zone: 'body', x: C, y: y0 + inch * (o.neck === 'hood' ? 7.5 : 4), w: 5 };
  s.spots.fullBack = { side: 'back', zone: 'body', x: C, y: y0 + (hemY - y0) * 0.46, w: 12 };
  if (span < 180) for (const k of ['center', 'full', 'fullBack', 'upperBack']) s.spots[k] = { ...s.spots[k], y: ay + 14, w: 6 };
  return s;
}

function lower(o: { top: number; waist: number; hip: number; hemY: number; leg: number; gap: number; cuff?: number; band: number; wIn: number; skirt?: boolean; tight?: boolean }, side: Side): Shape {
  const { top, waist, hip, hemY, leg, gap, band } = o;
  const s: Shape = { panels: [], seams: [], stitches: [], folds: [], hardware: [], fit: { kind: 'lower', y0: top, ay: top + 150, hy: hemY, bw: hip, hw: leg + gap, sw: waist, neck: top + band, arms: false, hood: false, box: [C - (o.skirt ? leg : Math.max(hip, leg + gap)), top, C + (o.skirt ? leg : Math.max(hip, leg + gap)), hemY] }, perInch: (2 * hip) / o.wIn, top: { y: top, name: 'top of the waistband' }, spots: {}, collar: { y: top + band, name: 'waistband seam' }, hem: { y: hemY, name: 'leg opening' }, crops: {}, tags: {} };
  const crotch = top + 300, end = hemY - (o.cuff ?? 0), bot = top + band;
  if (o.skirt) {
    s.panels.push({ path: P(`M${C - waist} ${bot}H${C + waist}Q${C + hip} ${top + 170} ${C + leg} ${hemY}Q${C} ${hemY + 40} ${C - leg} ${hemY}Q${C - hip} ${top + 170} ${C - waist} ${bot}Z`), role: 'body', zone: 'body' });
    s.stitches.push(P(`M${C - leg + 4} ${hemY - 18}Q${C} ${hemY + 22} ${C + leg - 4} ${hemY - 18}`));
    for (let i = 0; i < 7; i++) s.folds.push({ path: P(`M${C - leg + 60 + (i * (leg * 2 - 120)) / 6} ${hemY + 10}L${C - waist * 0.8 + (i * waist * 1.6) / 6} ${bot + 60}`), w: 26, v: i % 2 ? 0.85 : -0.85 });
  } else {
    const l = P(`M${C - 1} ${bot}H${C + waist}Q${C + hip + 4} ${top + 150} ${C + hip} ${crotch - 40}Q${C + hip - 4} ${(crotch + end) / 2} ${C + gap + leg} ${end}H${C + gap}Q${C + gap - 8} ${(crotch + end) / 2} ${C} ${crotch}Z`);
    s.panels.push({ path: l, role: 'body', zone: 'body' }, { path: mirror(l), role: 'body', zone: 'body' });
    s.seams.push(P(`M${C} ${bot}V${crotch}`));
    if (o.cuff) { const c = P(`M${C + gap} ${end}H${C + gap + leg}L${C + gap + leg - 14} ${hemY}H${C + gap + 14}Z`); s.panels.push({ path: c, role: 'trim', zone: 'none' }, { path: mirror(c), role: 'trim', zone: 'none' }); const q = P(`M${C + gap} ${end}h${leg}`); s.seams.push(q, mirror(q)); }
    else { const q = P(`M${C + gap} ${end - 18}h${leg}`); s.stitches.push(q, mirror(q)); }
    if (!o.tight) { const pk = P(side === 'front' ? `M${C + waist - 46} ${bot + 8}Q${C + waist - 30} ${bot + 80} ${C + hip - 4} ${bot + 116}` : `M${C + 70} ${bot + 70}h100v112l-50 22-50-22Z`); s.seams.push(pk); s.seams.push(mirror(pk)); }
    const L = end - crotch, k = o.tight ? 0.35 : 0.9;
    for (let i = 0; i < 6; i++) { const y = crotch - 30 + (i * L) / 6, p = P(`M${C + 14 + (gap * i) / 6} ${y}q${leg * 0.4} ${28 + 8 * Math.sin(i * 3)} ${leg * (0.6 + 0.15 * Math.sin(i * 2))} ${-10 + 18 * Math.sin(i)}`); s.folds.push({ path: p, w: 20, v: (i % 2 ? 0.6 : -0.6) * k }, { path: mirror(p), w: 23, v: (i % 2 ? -0.5 : 0.62) * k }); }
    const c = P(`M${C + 8} ${crotch - 26}q70-30 140-86`); s.folds.push({ path: c, w: 20, v: -0.6 * k }, { path: mirror(c), w: 20, v: -0.6 * k });
  }
  s.panels.push({ path: P(`M${C - waist + 3} ${top}Q${C} ${top + 8} ${C + waist - 3} ${top}L${C + waist} ${bot + 2}H${C - waist}Z`), role: 'trim', zone: 'none' });
  s.seams.push(P(`M${C - waist} ${bot}H${C + waist}`));
  for (let i = 0; i < 13; i++) s.folds.push({ path: P(`M${C - waist + 20 + (i * (waist * 2 - 40)) / 12} ${top + 6}v${band + 20}`), w: 9, v: i % 2 ? 0.4 : -0.4 });
  if (side === 'front' && !o.tight && !o.skirt) for (const m of [-1, 1]) s.hardware.push({ path: P(`M${C + m * 16} ${bot - 12}q${m * 10} 60 ${m * 4} 130l${m * 8} 0q${m * 5}-70-${m * 4}-132Z`), fill: 'trim' });
  const mx = o.skirt ? C : C + gap + leg * 0.55;
  s.spots.leftChest = { side: 'front', zone: 'body', x: C + hip * 0.58, y: crotch - 20, w: 3.5 };
  s.spots.center = { side: 'front', zone: 'body', x: mx, y: crotch + (end - crotch) * 0.4, w: 5 };
  s.spots.full = { side: 'front', zone: 'body', x: C, y: o.skirt ? (bot + hemY) / 2 : crotch - 30, w: 22 };
  s.spots.upperBack = { side: 'back', zone: 'body', x: C + 120, y: bot + 126, w: 3.5 };
  s.spots.fullBack = { side: 'back', zone: 'body', x: C, y: bot + 160, w: 11 };
  s.tags.hem = { x: C + hip - 46, y: bot + 40, zone: 'body' }; s.tags.patch = { x: C + hip * 0.58, y: crotch - 20, zone: 'body' }; s.crops.hem = [C - 20, end - 220, gap + leg + 60, 270];
  return s;
}

const BOX: Partial<Record<Family, Fit['box']>> = { cap: [150, 245, 850, 818], bucket: [155, 300, 845, 860], beanie: [208, 240, 792, 868], tote: [188, 350, 812, 995], bag: [250, 165, 750, 965], socks: [120, 130, 880, 985] };
function accessory(f: Family, side: Side): Shape {
  const box = BOX[f]!, s: Shape = { fit: { kind: 'item', y0: box[1], ay: (box[1] + box[3]) / 2, hy: box[3], bw: (box[2] - box[0]) / 2, hw: (box[2] - box[0]) / 2, sw: (box[2] - box[0]) / 2, neck: box[1], arms: false, hood: false, box }, panels: [], seams: [], stitches: [], folds: [], hardware: [], perInch: 60, spots: {}, collar: { y: box[1], name: 'top edge' }, hem: { y: box[3], name: 'bottom edge' }, crops: {}, tags: {} };
  const back = side === 'back';
  const spot = (y: number, w: number, full: number, x = C) => { s.spots.center = { side: 'front', zone: 'body', x, y, w }; s.spots.full = { side: 'front', zone: 'body', x, y, w: full }; s.spots.fullBack = { side: 'back', zone: 'body', x, y, w }; };
  const body = (d: string) => s.panels.push({ path: P(d), role: 'body', zone: 'body' });
  if (f === 'cap') {
    s.perInch = 74;
    body('M195 640C180 380 320 245 500 245C680 245 820 380 805 640Q500 560 195 640Z');
    if (!back) {
      s.panels.push({ path: P('M190 636Q500 548 810 636C865 730 850 800 805 818Q500 700 195 818C150 800 135 730 190 636Z'), role: 'sleeve', zone: 'none' });
      s.seams.push(P('M190 636Q500 548 810 636'));
      for (const k of [18, 36, 54, 72, 90, 108]) s.stitches.push(P(`M${188 - k * 0.2} ${650 + k}Q500 ${566 + k * 0.98} ${812 + k * 0.2} ${650 + k}`));
    } else {
      s.panels.push({ path: P('M375 612C380 505 440 478 500 478C560 478 620 505 625 612Q500 588 375 612Z'), role: 'inside', zone: 'none' });
      s.panels.push({ path: P('M340 622Q500 572 660 622L655 660Q500 612 345 660Z'), role: 'trim', zone: 'none' });
      s.hardware.push({ path: P('M480 588h40v36h-40Z'), fill: '#b9b9bd' });
    }
    s.seams.push(P('M500 250V' + (back ? 478 : 572)), P('M496 250C380 300 330 420 322 604'), P('M504 250C620 300 670 420 678 604'));
    s.hardware.push({ path: P('M484 246a16 10 0 1 0 32 0a16 10 0 1 0-32 0'), fill: 'trim' }, { path: P('M402 372a7 7 0 1 0 14 0a7 7 0 1 0-14 0M584 372a7 7 0 1 0 14 0a7 7 0 1 0-14 0'), fill: 'trim' });
    s.folds.push({ path: P('M250 600C245 480 300 370 380 310'), w: 40, v: -0.4 }, { path: P('M430 300Q500 280 570 300'), w: 46, v: 0.45 });
    spot(back ? 420 : 452, 4.5, 8);
  } else if (f === 'bucket') {
    s.perInch = 62;
    body('M300 600L345 330Q500 285 655 330L700 600Q500 650 300 600Z');
    s.panels.push({ path: P('M300 596Q500 648 700 596L845 772Q500 900 155 772Z'), role: 'sleeve', zone: 'none' });
    s.seams.push(P('M300 598Q500 650 700 598'), P('M345 330Q500 378 655 330'));
    for (const k of [26, 52, 78, 104, 130]) s.stitches.push(P(`M${300 - k * 0.86} ${604 + k}Q500 ${650 + k * 1.3} ${700 + k * 0.86} ${604 + k}`));
    for (let i = 0; i < 5; i++) s.folds.push({ path: P(`M${360 + i * 70} 590L${350 + i * 74} 400`), w: 26, v: i % 2 ? 0.4 : -0.45 });
    spot(488, 4, 5.5);
  } else if (f === 'beanie') {
    s.perInch = 58;
    body('M232 700C215 420 330 240 500 240C670 240 785 420 768 700Z');
    s.panels.push({ path: P('M218 662Q500 640 782 662L792 850Q500 878 208 850Z'), role: 'trim', zone: 'body' });
    s.seams.push(P('M218 662Q500 640 782 662'));
    for (let i = 0; i < 23; i++) s.folds.push({ path: P(`M${222 + i * 25.3} 860L${232 + i * 24.4} 652Q${260 + i * 21.8} 420 ${478 + i * 2} 246`), w: 9, v: i % 2 ? 0.9 : -0.9 });
    spot(757, 2.8, 7);
  } else if (f === 'tote') {
    s.perInch = 42;
    for (const d of back ? [0] : [0, 1]) s.panels.push({ path: P(d ? 'M345 372C350 40 650 40 655 372H618C612 92 388 92 382 372Z' : 'M352 372C362 70 638 70 648 372H616C606 118 394 118 384 372Z'), role: 'trim', zone: 'none' });
    body('M205 352H795L812 988Q500 1002 188 988Z');
    s.stitches.push(P('M206 382H794'), P('M330 420h64v-62h-64ZM606 420h64v-62h-64Z'));
    s.folds.push({ path: P('M270 380Q300 640 240 960'), w: 36, v: -0.42 }, { path: P('M720 390Q690 700 760 960'), w: 36, v: 0.45 }, { path: P('M360 960Q500 900 650 965'), w: 36, v: -0.35 });
    spot(660, 10, 13.5);
  } else if (f === 'bag') {
    s.perInch = 46;
    if (back) for (const m of [0, 1]) { const p = P('M590 210C720 260 735 560 700 850H650C680 560 660 330 570 260Z'); s.panels.push({ path: m ? mirror(p) : p, role: 'trim', zone: 'none' }); }
    s.panels.push({ path: P('M430 172C430 88 570 88 570 172H545C545 120 455 120 455 172Z'), role: 'trim', zone: 'none' });
    body('M250 380C250 230 350 165 500 165C650 165 750 230 750 380V900Q750 965 685 965H315Q250 965 250 900Z');
    if (!back) { s.panels.push({ path: P('M290 640Q290 610 320 610H680Q710 610 710 640V890Q710 930 670 930H330Q290 930 290 890Z'), role: 'sleeve', zone: 'none' }); s.seams.push(P('M290 640Q290 610 320 610H680Q710 610 710 640V890Q710 930 670 930H330Q290 930 290 890Z')); s.hardware.push({ path: P('M300 640h400v7H300Z'), fill: '#6f6f73' }); }
    s.seams.push(P('M272 400C272 260 365 195 500 195C635 195 728 260 728 400V560'));
    s.folds.push({ path: P('M300 420Q360 520 300 600'), w: 40, v: -0.4 }, { path: P('M690 380Q640 500 700 600'), w: 40, v: 0.4 });
    spot(430, 6, 9);
  } else {
    s.perInch = 58;
    for (const m of [0, 1]) {
      const p = P('M560 150H745L740 640C740 720 790 790 850 850C905 910 880 985 800 985C740 985 700 950 655 905L590 840C560 805 552 760 556 700Z');
      const cuff = P('M556 130H750L746 236H558Z'), toe = P('M850 850C905 910 880 985 800 985C765 985 738 973 712 953Q800 930 822 822Z');
      s.panels.push({ path: m ? mirror(p) : p, role: 'body', zone: 'body' }, { path: m ? mirror(cuff) : cuff, role: 'trim', zone: 'none' }, { path: m ? mirror(toe) : toe, role: 'sleeve', zone: 'none' });
      for (let i = 0; i < 9; i++) { const r = P(`M${566 + i * 21.5} 134V234`); s.folds.push({ path: m ? mirror(r) : r, w: 8, v: i % 2 ? 0.8 : -0.8 }); }
      const a = P('M565 700q90 60 172-20'); s.folds.push({ path: m ? mirror(a) : a, w: 26, v: -0.55 });
    }
    spot(420, 2.6, 3.2, 650);
  }
  const t = ({ cap: [690, 580], beanie: [712, 800], tote: [752, 880], bag: [690, 900] } as Partial<Record<Family, [number, number]>>)[f]; if (t) { s.tags.hem = { x: t[0], y: t[1], zone: f === 'bag' ? 'all' : 'body' }; s.crops.hem = [t[0] - 190, t[1] - 160, 300, 220]; } if (f === 'cap') { s.collar = { y: 252, name: 'top button' }; s.hem = { y: 598, name: 'brim seam' }; }
  s.tags.patch = { x: s.spots.center.x, y: s.spots.center.y, zone: 'body' }; return s;
}

const cache = new Map<string, Shape>();
export function shapeOf(f: Family, side: Side): Shape {
  const key = f + side;
  let s = cache.get(key);
  if (!s) {
    const tee: Upper = { y0: 150, nw: 92, nd: 74, sw: 236, bw: 262, ay: 412, hw: 260, hy: 930, sl: 232, sa: 39, cw: 146, neck: 'crew', wIn: 22 };
    const fleece: Upper = { y0: 205, nw: 100, nd: 66, sw: 250, bw: 278, ay: 480, hw: 256, hy: 985, sl: 610, sa: 68, cw: 104, neck: 'crew', wIn: 24, hem: 62, cuff: 66 };
    const u: Partial<Record<Family, Upper>> = {
      tee, croptee: { ...tee, y0: 210, sw: 226, bw: 250, ay: 460, hw: 246, hy: 800, wIn: 19, sl: 190, nd: 68 },
      longsleeve: { ...tee, sl: 640, sa: 67, cw: 92, cuff: 46 },
      tank: { ...tee, sl: 0, sw: 178, nw: 104, nd: 150, bw: 246, hw: 250, ay: 400, neck: 'scoop', wIn: 21 },
      bra: { ...tee, y0: 300, sl: 0, sw: 160, nw: 100, nd: 130, bw: 226, hw: 206, ay: 510, hy: 690, neck: 'scoop', wIn: 15, hem: 48 },
      polo: { ...tee, neck: 'polo', nd: 70, cuff: 26 },
      jersey: { ...tee, neck: 'v', nd: 96, sl: 262, cw: 158, bw: 276, hw: 280, hy: 960, wIn: 24 },
      hoodie: { ...fleece, neck: 'hood', pocket: 'kangaroo' },
      ziphoodie: { ...fleece, neck: 'hood', pocket: 'welt', open: 'zip' },
      crewneck: fleece,
      jacket: { ...fleece, neck: 'stand', open: 'zip', pocket: 'welt' },
      varsity: { ...fleece, neck: 'stand', open: 'snap', pocket: 'welt' },
      dress: { ...tee, y0: 110, bw: 216, sw: 200, hw: 312, hy: 1010, ay: 350, nw: 88, sl: 170, cw: 118, neck: 'scoop', nd: 84, wIn: 18, flare: true },
    };
    if (u[f]) s = upper(u[f]!, side);
    else if (f === 'pants') s = lower({ top: 100, waist: 188, hip: 236, hemY: 1040, leg: 124, gap: 74, cuff: 62, band: 50, wIn: 22 }, side);
    else if (f === 'leggings') s = lower({ top: 90, waist: 142, hip: 186, hemY: 1040, leg: 78, gap: 62, band: 66, wIn: 16, tight: true }, side);
    else if (f === 'shorts') s = lower({ top: 200, waist: 232, hip: 292, hemY: 800, leg: 268, gap: 38, band: 58, wIn: 23 }, side);
    else if (f === 'skirt') s = lower({ top: 220, waist: 190, hip: 262, hemY: 800, leg: 356, gap: 0, band: 52, wIn: 19, skirt: true }, side);
    else s = accessory(f, side);
    cache.set(key, s);
  }
  return s;
}
const SPOTS: Record<string, string> = { leftChest: 'Left chest', center: 'Center', full: 'Full front', sleeve: 'Sleeve', hood: 'Hood', upperBack: 'Upper back', fullBack: 'Full back' };
const LEGS = { leftChest: 'Hip', center: 'Leg', full: 'All over front', upperBack: 'Back pocket', fullBack: 'Seat' }, SKIRT = { leftChest: 'Hip', center: 'Low center', full: 'All over front', upperBack: 'Back hip', fullBack: 'Center back' }, ITEM = { full: 'Large', fullBack: 'Back' };
/** What to call a spot on this garment: shorts have a hip and a leg, not a chest. */
export const spotName = (f: Family, k: string): string => (({ pants: LEGS, shorts: LEGS, leggings: LEGS, skirt: SKIRT, cap: ITEM, beanie: ITEM, bucket: ITEM, tote: ITEM, bag: ITEM, socks: ITEM } as Partial<Record<Family, Record<string, string>>>)[f]?.[k] ?? SPOTS[k] ?? k);

export type Part = 'all' | 'arms' | 'torso' | 'hood';
const inPart = (p: Panel, part: Part) => part === 'all' || (part === 'arms' ? !!p.arm : part === 'hood' ? p.zone === 'hood' || (p.role === 'inside' && !p.arm) : !p.arm);
/** A garment moved and scaled into another garment's space, optionally only some of its panels. */
export function placed(f: Family, side: Side, m: [number, number, number, number], part: Part): Shape {
  const key = `${f}${side}${m.map((v) => v.toFixed(3))}${part}`, hit = cache.get(key); if (hit) return hit;
  const s = shapeOf(f, side), M = new DOMMatrix([m[0], 0, 0, m[1], m[2], m[3]]), t = (p: Path2D) => { const q = new Path2D(); q.addPath(p, M); return q; };
  const out: Shape = { ...s, panels: s.panels.filter((p) => inPart(p, part)).map((p) => ({ ...p, path: t(p.path) })), seams: s.seams.map(t), stitches: s.stitches.map(t), folds: s.folds.map((x) => ({ ...x, path: t(x.path) })), hardware: s.hardware.map((x) => ({ ...x, path: t(x.path) })), label: s.label && { x: s.label.x * m[0] + m[2], y: s.label.y * m[1] + m[3] } };
  if (cache.size > 160) for (const k of [...cache.keys()].slice(0, 60)) if (k.includes(',')) cache.delete(k);
  cache.set(key, out); return out;
}
export const fitOf = (f: Family, side: Side = 'front') => shapeOf(f, side).fit;
