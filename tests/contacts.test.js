import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EMAIL, mailto, telHref, subjectFor } from '../public/lib/contacts.js';
import { AREAS } from '../public/lib/areas.js';

const c = JSON.parse(fs.readFileSync(new URL('../public/data/contacts.json', import.meta.url)));

test('contacts: every DisCo in the area list has an entry with an official https source', () => {
  for (const a of AREAS.filter((x) => x.disco)) {
    const d = c.discos[a.disco];
    assert.ok(d, a.disco);
    assert.match(d.source, /^https:\/\//, a.disco);
    assert.ok(d.email || d.phones.length || d.gap, `${a.disco} has a contact or says why not`);
    if (d.email) assert.match(d.email, EMAIL, a.disco);
    for (const p of d.phones) assert.match(telHref(p), /^tel:0\d{10,11}$/, `${a.disco} ${p}`);
  }
  assert.match(c.checked, /^\d{4}-\d{2}-\d{2}$/);
});

test('contacts: every NERC-area DisCo has at least one Forum Office, emails and phones well formed', () => {
  for (const a of AREAS.filter((x) => x.regulator === 'NERC')) {
    const list = c.forum.offices[a.disco];
    assert.ok(list?.length, a.disco);
    for (const [city, phone, mail] of list) {
      assert.ok(city);
      assert.match(mail, EMAIL, city);
      assert.match(telHref(phone), /^tel:0\d{10,11}$/, city);
    }
  }
});

test('mailto: short letters go in the link, long ones fall back to copy', () => {
  const short = mailto('a@b.ng', subjectFor('en', 'Osborne Road'), 'Hello there');
  assert.equal(short.fits, true);
  assert.match(short.href, /^mailto:a@b\.ng\?subject=Complaint%20about%20electricity%20supply%20at%20Osborne%20Road&body=Hello%20there$/);
  const long = mailto('a@b.ng', 'S', 'x'.repeat(3000));
  assert.equal(long.fits, false);
  assert.equal(long.href, 'mailto:a@b.ng?subject=S');
  assert.equal(subjectFor('pcm', ''), 'Complaint about my light supply');
});
