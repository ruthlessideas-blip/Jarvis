import test from 'node:test';
import assert from 'node:assert/strict';
import { align, armsOf, facing, inPlane, isOnePiece, joinBlock, KINDS, regionOf, type Fit } from '../src/lib/stitch.ts';
import type { Piece, PieceKind } from '../src/lib/types.ts';

const top = (o: Partial<Fit> = {}): Fit => ({ kind: 'upper', y0: 150, ay: 412, hy: 930, bw: 262, hw: 260, sw: 236, neck: 224, arms: true, hood: false, box: [238, 150, 762, 930], ...o });
const hoodie = top({ y0: 205, ay: 480, hy: 985, bw: 278, hw: 256, sw: 250, neck: 317, hood: true, box: [222, 205, 778, 985] });
const pants: Fit = { kind: 'lower', y0: 100, ay: 250, hy: 1040, bw: 236, hw: 198, sw: 188, neck: 150, arms: false, hood: false, box: [264, 100, 736, 1040] };
const cap: Fit = { kind: 'item', y0: 245, ay: 531, hy: 818, bw: 350, hw: 350, sw: 350, neck: 245, arms: false, hood: false, box: [150, 245, 850, 818] };
const pc = (kind: PieceKind, pos = 0): Piece => ({ id: 'p', family: 'tee', colors: { body: '#fff', sleeve: '#fff', trim: '#fff' }, fabric: 'jersey', wash: 'none', kind, pos, angle: KINDS.find((k) => k.id === kind)!.angle ?? 0 });

test('halves take the sleeve on their own side only', () => {
  assert.deepEqual(armsOf(pc('right'), top(), 'front'), { L: false, R: true });
  assert.deepEqual(armsOf(pc('left'), top(), 'front'), { L: true, R: false });
  assert.deepEqual(armsOf(pc('upper'), top(), 'front'), { L: true, R: true });
  assert.deepEqual(armsOf(pc('lower'), top(), 'front'), { L: false, R: false });
});
test('the back view mirrors the front', () => {
  assert.deepEqual(armsOf(facing(pc('right'), 'back'), top(), 'back'), { L: true, R: false });
  assert.deepEqual(armsOf(pc('sleeveR'), top(), 'front'), { L: false, R: true });
  assert.deepEqual(armsOf(pc('sleeveR'), top(), 'back'), { L: true, R: false });
  assert.deepEqual(armsOf(facing(pc('lower'), 'back'), top(), 'back'), { L: false, R: false });
});
test('moving the seam changes what is claimed', () => {
  assert.equal(inPlane(pc('right', 0), top(), [560, 500]), true);
  assert.equal(inPlane(pc('right', 0.5), top(), [560, 500]), false);
});
test('tops line up at the neck, armhole and chest', () => {
  const [sx, sy, tx, ty] = align(pc('right'), top(), hoodie);
  assert.ok(Math.abs(205 * sy + ty - 150) < 0.01); assert.ok(Math.abs(480 * sy + ty - 412) < 0.01); assert.ok(Math.abs(778 * sx + tx - 762) < 0.01);
});
test('a bottom sewn under a top hangs from the seam at the waist', () => {
  const p = { ...pc('lower'), family: 'pants' as const }, [sx, sy, tx, ty] = align(p, top(), pants);
  assert.equal(sx, sy); assert.ok(Math.abs(100 * sy + ty - 536) < 0.01); assert.ok(Math.abs(688 * sx + tx - 754.8) < 0.1);
  assert.equal(isOnePiece({ pieces: [p] }, top(), () => pants), true);
});
test('every pair of garments has at least one join, and halves always work', () => {
  for (const a of [top(), hoodie, pants, cap]) for (const b of [top(), hoodie, pants, cap]) { for (const k of ['left', 'right', 'lower', 'upper', 'diagonal', 'center', 'panels'] as PieceKind[]) { assert.equal(joinBlock(k, a, b), null); assert.ok(regionOf(pc(k, 0.4), a).length); } assert.ok(align(pc('right'), a, b).every(Number.isFinite)); }
  assert.ok(joinBlock('hood', top(), top())); assert.equal(joinBlock('hood', top(), hoodie), null); assert.ok(joinBlock('sleeves', top(), pants));
});
