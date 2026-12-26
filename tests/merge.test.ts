import test from 'node:test';
import assert from 'node:assert/strict';
import { merge } from '../src/lib/merge.ts';

const base = { name: 'Tee', retail: 40, layers: [{ id: 'a', x: 1, w: 5 }, { id: 'b', x: 2, w: 5 }] };
test('two people changing different things both keep their work', () => {
  const ours = { ...base, name: 'Ours', layers: [{ id: 'a', x: 9, w: 5 }, base.layers[1]] }, theirs = { ...base, retail: 50, layers: [{ id: 'a', x: 1, w: 7 }, { id: 'b', x: 4, w: 5 }, { id: 'c', x: 3, w: 1 }] };
  assert.deepEqual(merge(base, ours, theirs), { name: 'Ours', retail: 50, layers: [{ id: 'a', x: 9, w: 7 }, { id: 'b', x: 4, w: 5 }, { id: 'c', x: 3, w: 1 }] });
});
test('a removed layer stays removed unless the other person changed it', () => {
  assert.equal(merge(base, { ...base, layers: [base.layers[0]] }, { ...base, retail: 1 }).layers.length, 1);
  assert.equal(merge(base, { ...base, layers: [base.layers[0]] }, { ...base, layers: [base.layers[0], { id: 'b', x: 8, w: 5 }] }).layers.length, 2);
});
test('a cleared setting stays cleared, and reordering survives', () => {
  assert.equal('retail' in merge(base, { name: 'Tee', layers: base.layers }, { ...base, name: 'X' }), false);
  assert.deepEqual(merge(base, { ...base, layers: [...base.layers].reverse() }, { ...base, layers: [{ id: 'a', x: 5, w: 5 }, base.layers[1]] }).layers, [{ id: 'b', x: 2, w: 5 }, { id: 'a', x: 5, w: 5 }]);
});
