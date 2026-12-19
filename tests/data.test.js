import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { draftLetter } from '../public/lib/letter.js';

const pub = new URL('../public/', import.meta.url).pathname;
const files = ['lagos.json', ...fs.readdirSync(path.join(pub, 'data/nerc')).map((f) => `nerc/${f}`)];
const sets = files.map((f) => [f, JSON.parse(fs.readFileSync(path.join(pub, 'data', f)))]);

test('every row has its order, a picture on disk, a page and a known status', () => {
  for (const [f, d] of sets) {
    const ids = new Set(d.orders.map((o) => o.id));
    const seen = new Set();
    for (const r of d.feeders) {
      assert.ok(ids.has(r.order), `${f}: ${r.id} has no order`);
      assert.ok(fs.existsSync(path.join(pub, r.img)), `${f}: missing ${r.img}`);
      assert.ok(r.page >= 1);
      assert.ok(['compensate', 'upgrade', 'downgrade', 'list', 'other'].includes(r.status));
      assert.ok(!seen.has(r.id), `${f}: duplicate id ${r.id}`);
      seen.add(r.id);
    }
  }
});

test('every order names its source URL, hash and order number', () => {
  for (const [, d] of sets) {
    for (const o of d.orders) {
      assert.match(o.url, /^https:\/\//);
      assert.match(o.sha256, /^[0-9a-f]{64}$/);
      assert.ok(o.order_no);
    }
  }
});

test('EEDC order rows are withheld and the reason is shown', () => {
  const [, d] = sets.find(([f]) => f === 'nerc/eedc.json');
  assert.equal(d.feeders.length, 0);
  assert.match(d.orders[0].known_issue, /BEDC/);
});

test('the letter only states facts it was given', () => {
  const [, d] = sets.find(([f]) => f === 'lagos.json');
  const row = d.feeders.find((r) => r.status === 'compensate');
  const order = d.orders.find((o) => o.id === row.order);
  for (const lang of ['en', 'pcm']) {
    const t = draftLetter({ lang, disco: 'Eko', regulator: 'LASERC', street: 'Osborne Road', row, order });
    assert.ok(t.includes(order.order_no));
    assert.ok(t.includes(`page ${row.page}, row ${row.sn}`));
    assert.ok(t.includes('LASERC'));
    assert.ok(!/₦/.test(t), 'no money figures unless the user gave them');
  }
});

test('every service-level row has a band and a minimum; short feeder names are kept', () => {
  const H = { A: 20, B: 16, C: 12, D: 8, E: 4 };
  for (const [f, d] of sets) {
    for (const r of d.feeders.filter((x) => x.section === 'list')) {
      assert.ok(/^[A-E]$/.test(r.band), `${f}: ${r.id} band "${r.band}"`);
      assert.ok(r.min_hours != null, `${f}: ${r.id} has no minimum`);
      if (r.min_from_band) assert.equal(r.min_hours, H[r.band]);
    }
  }
  const [, bedc] = sets.find(([f]) => f === 'nerc/bedc.json');
  assert.ok(bedc.feeders.some((r) => r.feeder === 'GSM'), 'BEDC feeder "GSM" kept');
});

test('every "compensate" row has hours under 20 or the order\'s "affected by" note', () => {
  for (const [f, d] of sets) {
    for (const r of d.feeders.filter((x) => x.status === 'compensate')) {
      assert.ok(r.hours != null ? r.hours < 20 : /AFFECTED BY/i.test(r.hours_text), `${f}: ${r.id}`);
    }
  }
});

test('a "downgrade and compensate" row is worded as both', () => {
  const [, jed] = sets.find(([f]) => f === 'nerc/jed.json');
  const row = jed.feeders.find((r) => /DOWNGRADE TO BAND B/.test(r.remark));
  assert.ok(row, 'JED has the downgrade-and-compensate row');
  const t = draftLetter({ lang: 'en', disco: 'JED', regulator: 'NERC', street: 'x', row, order: jed.orders[0] });
  assert.match(t, /down to Band B/);
  assert.match(t, /compensation/);
});
