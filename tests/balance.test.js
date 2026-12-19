import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findMeter } from '../public/lib/balance.js';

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
