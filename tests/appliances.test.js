import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rowKwh, homeEstimate, monthlyCost, daysFrom, gap } from '../public/lib/appliances.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/appliances.json', import.meta.url)));

test('appliances: a row is watts x hours x count, and bad numbers are left out by name', () => {
  assert.equal(rowKwh({ watts: 65, hours: 8, count: 2 }), 1.04);
  assert.equal(rowKwh({ watts: null, hours: 6, count: 1 }), null);
  assert.equal(rowKwh({ watts: 100, hours: 25, count: 1 }), null);
  assert.equal(rowKwh({ watts: -5, hours: 2, count: 1 }), null);
  const h = homeEstimate([{ watts: 80, hours: 24, count: 1 }, { watts: null, hours: 6, count: 1 }, { watts: 120, hours: 5, count: 1 }]);
  assert.equal(h.perDay.toFixed(2), '2.52');
  assert.equal(h.perMonth.toFixed(1), '75.6');
  assert.deepEqual(h.missing, [1]);
});

test('appliances: money, days and the gap to the meter readings', () => {
  assert.ok(Math.abs(monthlyCost(2.52, 209.5) - 17026.07) < 0.01);
  assert.equal(monthlyCost(2.52, 0), null);
  assert.equal(daysFrom(71.4, 5.8).toFixed(1), '12.3');
  assert.equal(daysFrom(10, 0), null);
  assert.equal(gap(4.35, 5.8).toFixed(2), '-0.25');
  assert.equal(gap(0, 5.8), null);
});

test('appliance list: every preset has a source, fridges use the measured yearly averages', () => {
  for (const a of data.appliances) {
    assert.ok(data.sources[a.source], a.id);
    assert.ok(a.watts === null || a.watts > 0, a.id);
    assert.ok(a.hours > 0 && a.hours <= 24, a.id);
  }
  const w = (id) => data.appliances.find((a) => a.id === id).watts;
  assert.equal(w('fridge'), Math.round(420 / 8.76));
  assert.equal(w('fridge-freezer'), Math.round(698 / 8.76));
  assert.equal(w('freezer'), Math.round(756 / 8.76));
  for (const s of data.start) assert.ok(data.appliances.some((a) => a.id === s.id));
});
