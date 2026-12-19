import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { search, words } from '../public/lib/search.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const lagos = load('lagos.json').feeders;
const aedc = load('nerc/aedc.json').feeders;

test('abbreviations expand', () => {
  assert.deepEqual(words('12 Bola Ajibola Str.'), ['12', 'BOLA', 'AJIBOLA', 'STREET']);
});

test('Osborne Road finds the Alagbon Local Osborne feeder marked for compensation', () => {
  const r = search(lagos, 'Osborne Road', { limit: 50 });
  const hit = r.matches.find((f) => f.feeder.includes('LOCAL_OSBORNE') && f.status === 'compensate');
  assert.ok(hit);
  assert.equal(hit.hours, 19.86);
  assert.equal(r.matches[0].status, 'compensate');
});

test('1st Avenue in Abuja finds D2_M42_K6 at 18.81 h and not "First Baptist"', () => {
  const r = search(aedc, '1st Avenue');
  assert.ok(r.matches.some((f) => f.feeder.includes('D2_M42_K6') && f.hours === 18.81));
  assert.ok(!r.matches.some((f) => /FIRST BAPTIST/.test(f.streets) && !/1ST AVENUE/.test(f.streets)));
});

test('whole words only: Wuse does not match Wusu', () => {
  const r = search(lagos, 'Wuse', { limit: 50 });
  assert.ok(r.matches.every((f) => words(f.streets + ' ' + f.location + ' ' + f.feeder).includes('WUSE')));
});

test('city first: an Abuja street searched in Lagos data never returns Abuja rows', () => {
  const r = search(lagos, 'Gwarinpa');
  assert.equal(r.total, 0);
});

test('an unknown street returns no matches, not an error', () => {
  const r = search(lagos, 'Zzyzx Close');
  assert.equal(r.total, 0);
});

test('a lone "Road" or a number is too vague to match anything', () => {
  for (const q of ['Road', 'street', '12', '1st']) {
    const r = search(lagos, q);
    assert.equal(r.total, 0, q);
    assert.equal(r.tooVague, true, q);
  }
});
