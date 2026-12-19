import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findMeter, estimate } from '../public/lib/balance.js';

const codes = JSON.parse(fs.readFileSync(new URL('../public/data/meter-codes.json', import.meta.url)));

test('meter codes: longest published prefix wins, spaces ignored, unknown meters get nothing', () => {
  assert.equal(findMeter(codes.meters, '43901234567').balance, '01 ↩');
  assert.equal(findMeter(codes.meters, '43902234567').balance, '10 ↩');
  assert.equal(findMeter(codes.meters, '43012345678').balance, '10 ↩');
  assert.equal(findMeter(codes.meters, '0101 2345 6789 0').balance, '01 ↩');
  assert.equal(findMeter(codes.meters, '04123456789').balance, '#009#');
  assert.equal(findMeter(codes.meters, '43812345678'), null);
  assert.equal(findMeter(codes.meters, '9'), null);
  for (const m of codes.meters) assert.ok(codes.sources[m.source]?.url.startsWith('https://'));
});

test('estimate: use between readings counts tokens loaded in between', () => {
  const r = estimate([
    { type: 'reading', date: '2026-12-01', kwh: 50 },
    { type: 'token', date: '2026-12-05', kwh: 44.4 },
    { type: 'reading', date: '2026-12-11', kwh: 60.4 },
  ], '2026-12-19');
  assert.equal(r.ok, true);
  assert.equal(r.perDay.toFixed(1), '3.4');
  assert.equal(r.left.toFixed(1), '33.2');
  assert.equal(Math.round(r.daysLeft), 10);
});

test('estimate: needs two readings on different days, never goes below zero, flags impossible numbers', () => {
  assert.equal(estimate([{ type: 'reading', date: '2026-12-01', kwh: 50 }], '2026-12-02').need, 1);
  assert.equal(estimate([{ type: 'reading', date: '2026-12-01', kwh: 50 }, { type: 'reading', date: '2026-12-01', kwh: 40 }], '2026-12-02').sameDay, true);
  const out = estimate([{ type: 'reading', date: '2026-12-01', kwh: 10 }, { type: 'reading', date: '2026-12-03', kwh: 2 }], '2026-12-30');
  assert.equal(out.left, 0);
  const odd = estimate([{ type: 'reading', date: '2026-12-01', kwh: 10 }, { type: 'reading', date: '2026-12-03', kwh: 30 }], '2026-12-03');
  assert.equal(odd.problems.length, 1);
  assert.equal(estimate([{ type: 'reading', date: 'bad', kwh: 1 }, { type: 'reading', date: '2026-12-01', kwh: NaN }], '2026-12-02').ok, false);
});
