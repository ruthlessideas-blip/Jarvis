import test from 'node:test';
import assert from 'node:assert/strict';
import { inchFmt, money } from '../src/lib/units.ts';
test('whole tens and zero survive formatting', () => { assert.equal(inchFmt(10), '10 in'); assert.equal(inchFmt(0), '0 in'); assert.equal(inchFmt(20.01), '20 in'); assert.equal(inchFmt(3.52), '3.5 in'); });
test('losses read as losses', () => { assert.equal(money(-77.6), '-$77.60'); assert.equal(money(1234.5), '$1,234.50'); });
