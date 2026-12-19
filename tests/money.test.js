import test from 'node:test';
import assert from 'node:assert/strict';
import { unitsFor, unaccounted } from '../public/lib/money.js';

test('N10,000 at Band A (209.50 + 7.5% VAT) buys 44.4 kWh', () => {
  assert.equal(unitsFor(10000, 209.5).toFixed(1), '44.4');
});

test('N5,000 at Band A buys 22.2 kWh; receiving 4.5 kWh leaves N3,986.54 unaccounted', () => {
  assert.equal(unitsFor(5000, 209.5).toFixed(1), '22.2');
  assert.equal(unaccounted(5000, 4.5, 209.5).toFixed(2), '3986.54');
});

test('bad input gives null, not NaN', () => {
  assert.equal(unitsFor(0, 209.5), null);
  assert.equal(unitsFor(1000, 0), null);
  assert.equal(unaccounted(1000, -1, 209.5), null);
});

test('infinite or non-numeric input gives null', () => {
  assert.equal(unitsFor(Infinity, 209.5), null);
  assert.equal(unitsFor('abc', 209.5), null);
  assert.equal(unaccounted(1000, Infinity, 209.5), null);
});
