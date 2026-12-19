// Audit everything the app says, without a browser.
//   node scripts/audit.mjs            -> prints findings, exits 1 if any
// Each finding: [area] what is wrong (example). Fix the cause, then re-run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { search, words } from '../public/lib/search.js';
import { unitsFor, unaccounted } from '../public/lib/money.js';
import { draftLetter } from '../public/lib/letter.js';
import { AREAS } from '../public/lib/areas.js';
import { RULES } from '../public/lib/rules.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const findings = [];
const flag = (area, msg, eg = '') => findings.push(`[${area}] ${msg}${eg ? ` (e.g. ${eg})` : ''}`);
const sample = (arr, n = 3) => arr.slice(0, n).join('; ');

// ---------- load ----------
const files = ['public/data/lagos.json',
  ...fs.readdirSync(path.join(PUB, 'data/nerc')).map((f) => `public/data/nerc/${f}`)];
const orders = [];
const rows = [];
for (const f of files) {
  const d = json(f);
  orders.push(...d.orders);
  rows.push(...d.feeders);
}
const orderById = Object.fromEntries(orders.map((o) => [o.id, o]));
const sources = json('scripts/sources.json');
const tariffs = json('public/data/tariffs.json');
const BAND_HOURS = { A: 20, B: 16, C: 12, D: 8, E: 4 };

// ---------- 1. rows ----------
{
  const bad = { feeder: [], band: [], hours: [], page: [], img: [], compHours: [], minHours: [], bandMismatch: [], noise: [], dupe: [] };
  const seen = new Map();
  for (const r of rows) {
    const o = orderById[r.order];
    if (!r.feeder || r.feeder.replace(/[^A-Za-z0-9]/g, '').length < 2) bad.feeder.push(r.id);
    if (r.band && !/^[A-E]$/.test(r.band)) bad.band.push(`${r.id}=${r.band}`);
    if (r.hours != null && (r.hours < 0 || r.hours > 24)) bad.hours.push(`${r.id}=${r.hours}`);
    if (!o || r.page < 1 || r.page > o.pages) bad.page.push(r.id);
    if (!fs.existsSync(path.join(PUB, r.img)) || fs.statSync(path.join(PUB, r.img)).size < 500) bad.img.push(r.img);
    // The orders sometimes give no hours, only 'AFFECTED BY GRID CONSTRAINTS' or
    // 'LOW GENERATION'; the app words those rows differently (checked in the UI audit).
    if (r.status === 'compensate' && (r.hours == null ? !/AFFECTED BY/i.test(r.hours_text) : r.hours >= 20)) bad.compHours.push(`${r.id} hours=${r.hours} text="${r.hours_text}"`);
    if (r.section === 'list' && r.min_hours != null && !Object.values(BAND_HOURS).includes(r.min_hours)) bad.minHours.push(`${r.id}=${r.min_hours}`);
    // Printed that way in the order itself; the app says so on the card.
    const KNOWN = new Set(['laserc-ie-2026-10-list-341']);
    if (r.section === 'list' && r.band && r.min_hours != null && BAND_HOURS[r.band] !== r.min_hours && !KNOWN.has(r.id)) bad.bandMismatch.push(`${r.id} band ${r.band} min ${r.min_hours}`);
    if (r.section === 'list' && (!r.band || r.min_hours == null)) bad.minHours.push(`${r.id} band="${r.band}" min=${r.min_hours}`);
    const text = `${r.feeder} ${r.streets} ${r.location}`;
    const junk = (text.match(/[^A-Za-z0-9\s,./&()'_-]/g) || []).length;
    if (junk / Math.max(text.length, 1) > 0.04) bad.noise.push(`${r.id}: "${text.slice(0, 60)}"`);
    const key = `${r.order}|${r.section}|${words(r.feeder).join(' ')}|${r.sn}`;
    if (seen.has(key)) bad.dupe.push(`${r.id} = ${seen.get(key)}`);
    seen.set(key, r.id);
  }
  if (bad.feeder.length) flag('rows', `${bad.feeder.length} rows with an empty or too-short feeder name`, sample(bad.feeder));
  if (bad.band.length) flag('rows', `${bad.band.length} rows with a band that is not A-E`, sample(bad.band));
  if (bad.hours.length) flag('rows', `${bad.hours.length} rows with hours outside 0-24`, sample(bad.hours));
  if (bad.page.length) flag('rows', `${bad.page.length} rows point at a page the order doesn't have`, sample(bad.page));
  if (bad.img.length) flag('rows', `${bad.img.length} row pictures missing or empty`, sample(bad.img));
  if (bad.compHours.length) flag('rows', `${bad.compHours.length} 'compensate' rows without hours below 20`, sample(bad.compHours, 5));
  if (bad.minHours.length) flag('rows', `${bad.minHours.length} list rows without a clean band and minimum hours`, sample(bad.minHours, 5));
  if (bad.bandMismatch.length) flag('rows', `${bad.bandMismatch.length} list rows whose band and minimum hours disagree`, sample(bad.bandMismatch, 5));
  if (bad.noise.length) flag('ocr', `${bad.noise.length} rows with OCR noise characters`, sample(bad.noise, 4));
  if (bad.dupe.length) flag('rows', `${bad.dupe.length} duplicate rows`, sample(bad.dupe));
}

// S/N runs per order section: gaps or repeats hint at lost or doubled rows.
{
  const groups = {};
  for (const r of rows) (groups[`${r.order}|${r.section}`] ??= []).push(r.sn);
  for (const [k, sns] of Object.entries(groups)) {
    const uniq = [...new Set(sns)].sort((a, b) => a - b);
    const missing = [];
    for (let i = uniq[0]; i <= uniq[uniq.length - 1]; i += 1) if (!uniq.includes(i)) missing.push(i);
    if (missing.length && missing.length <= 40) flag('rows', `${k}: S/N gaps, rows may be missing`, missing.slice(0, 12).join(','));
    else if (missing.length > 40) flag('rows', `${k}: ${missing.length} S/N gaps`, missing.slice(0, 12).join(','));
  }
}

// ---------- 2. orders and sources ----------
for (const o of orders) {
  const src = [...sources.lagos, ...sources.nerc].find((s) => s.id === o.id);
  if (!src) flag('orders', `${o.id} not in sources.json`);
  else if (src.sha256 !== o.sha256) flag('orders', `${o.id} data built from a different file than sources.json pins`);
  if (!o.measured && rows.some((r) => r.order === o.id && r.section !== 'list')) flag('orders', `${o.id} has flagged rows but no measurement period`);
}
for (const a of AREAS) {
  const key = a.regulator === 'LASERC' ? a.id : a.disco;
  if (a.id === 'lagos') continue;
  const t = tariffs[key];
  if (!t) flag('tariffs', `no tariff table for area ${a.id}`);
  else for (const b of 'ABCDE') {
    const used = rows.some((r) => r.band === b && orderById[r.order] && (a.disco ? orderById[r.order].disco_short === a.disco : true));
    if (!(t[b] > 0) && used) flag('tariffs', `area ${a.id} has Band ${b} feeders but no Band ${b} rate`);
  }
}

// ---------- 3. search ----------
// Recall: every row must be found by each of its first three streets, in its own area.
{
  const misses = [];
  const leaks = [];
  for (const a of AREAS) {
    const ids = a.orders || orders.filter((o) => a.files.some((f) => f.endsWith(`${o.disco_short.toLowerCase()}.json`))).map((o) => o.id);
    const areaRows = rows.filter((r) => ids.includes(r.order));
    // Every row, by each of its first three streets.
    for (const r of areaRows) for (const first of r.streets.split(/[,/;]| AND /).map((x) => x.trim()).filter(Boolean).slice(0, 3)) {
      const res = search(areaRows, first, { limit: 500 });
      if (res.tooVague) continue; // e.g. 'ALONG 2ND': nothing to search on
      if (!res.matches.includes(r)) misses.push(`${a.id}: "${first}" -> not ${r.feeder.slice(0, 30)}`);
      if (res.matches.some((m) => !ids.includes(m.order))) leaks.push(`${a.id}: ${first}`);
    }
  }
  if (misses.length) flag('search', `${misses.length} rows not found by one of their own streets`, sample(misses, 5));
  if (leaks.length) flag('search', `${leaks.length} searches returned rows from another area`, sample(leaks));
}
// Robustness on odd input.
for (const q of ['', '   ', '!!!', '1', '12345', 'a', '<img src=x onerror=alert(1)>', "'; DROP TABLE--", 'ROAD', 'Street', '🙂', 'x'.repeat(5000)]) {
  try {
    const res = search(rows, q);
    if (['', '   ', '!!!', 'ROAD', 'Street', '🙂'].includes(q) && res.total > 0) flag('search', `query "${q.slice(0, 20)}" should match nothing but matched ${res.total}`);
    if (['1', '12345', 'a'].includes(q) && res.total > 50) flag('search', `query "${q}" matches ${res.total} rows; too vague to show`);
  } catch (e) {
    flag('search', `query "${q.slice(0, 20)}" throws: ${e.message}`);
  }
}

// ---------- 4. money ----------
for (const [amt, rate] of [[1, 209.5], [10000, 209.5], [5000, 63.35], [999999, 32.44], [0.01, 209.5]]) {
  const u = unitsFor(amt, rate);
  if (Math.abs(u * rate * 1.075 - amt) > 1e-6) flag('money', `units do not convert back to the amount for ${amt} at ${rate}`);
  if (Math.abs(unaccounted(amt, u, rate)) > 1e-6) flag('money', `full units still leave money unaccounted for ${amt}`);
}
for (const bad of [[-5, 209.5], [NaN, 209.5], [100, NaN], [Infinity, 209.5]]) {
  const u = unitsFor(...bad);
  if (u !== null && !Number.isFinite(u)) flag('money', `unitsFor(${bad}) returns ${u}`);
}

// ---------- 5. letters ----------
{
  const bad = [];
  for (const r of rows.filter((x) => x.status !== 'list').concat(rows.filter((x) => x.status === 'list').slice(0, 200))) {
    const o = orderById[r.order];
    for (const lang of ['en', 'pcm']) {
      const t = draftLetter({ lang, disco: 'X DisCo', regulator: o.regulator, street: 'Test Street', row: r, order: o,
        money: { amount: 10000, band: 'A', rate: 209.5, units: 30, want: unitsFor(10000, 209.5), gap: unaccounted(10000, 30, 209.5) } });
      if (/undefined|null|NaN|\[object/.test(t)) bad.push(`${r.id} ${lang}`);
      if (!t.includes(o.order_no) || !t.includes(`page ${r.page}`)) bad.push(`${r.id} ${lang}: missing reference`);
      if (r.status !== 'compensate' && /compensat/i.test(t)) bad.push(`${r.id} ${lang}: mentions compensation for a non-compensate row`);
    }
  }
  if (bad.length) flag('letter', `${bad.length} letters with a problem`, sample(bad, 5));
  for (const lang of ['en', 'pcm']) {
    const t = draftLetter({ lang, disco: 'X', regulator: 'NERC', street: 'Nowhere' });
    if (/undefined|null|NaN/.test(t)) flag('letter', `a letter with no feeder and no money says undefined (${lang})`);
  }
}

// ---------- 6. numbers we state vs data ----------
{
  const comp = rows.filter((r) => r.status === 'compensate').length;
  const up = rows.filter((r) => r.status === 'upgrade').length;
  const total = rows.length;
  const nOrders = orders.length;
  const fmt = (n) => n.toLocaleString('en-US');
  const docs = { 'README.md': read('README.md'), 'CLAIMS.md': read('CLAIMS.md'), 'public/index.html': read('public/index.html') };
  for (const [f, txt] of Object.entries(docs)) {
    for (const [label, n] of [['total rows', total], ['compensate', comp]]) {
      const shown = label === 'total rows' ? [...txt.matchAll(/(\d{1,2},\d{3}) (?:feeder rows|feeders|row pictures)/g)].map((m) => m[1]) : [...txt.matchAll(/(\d{2,3})(?:<\/p>\s*<p class="lede">)? (?:marked|feeders (?:the regulators say|marked))/g)].map((m) => m[1]);
      for (const s of shown) if (s !== fmt(n) && s !== String(n)) flag('claims', `${f} says ${s} for ${label}, data has ${fmt(n)}`);
    }
    const m = txt.match(/(\d+) regulator orders|(\d+) orders/);
    if (m && Number(m[1] || m[2]) !== nOrders) flag('claims', `${f} says ${m[0]}, data has ${nOrders} orders`);
  }
  if (!/232/.test(docs['public/index.html']) || comp !== 232) flag('claims', `landing hero number 232 vs data ${comp}`);
  // per-order table on the landing page and README
  for (const o of orders) {
    const rs = rows.filter((r) => r.order === o.id);
    const c = rs.filter((r) => r.status === 'compensate').length;
    for (const [f, txt] of Object.entries({ README: docs['README.md'], landing: docs['public/index.html'] })) {
      const line = txt.split('\n').find((l) => l.includes(o.order_no) && /<td>|\|/.test(l));
      if (!line) { if (o.id !== 'nerc-bedc-2026-12') flag('claims', `${f} coverage table has no row for ${o.order_no}`); continue; }
      const nums = [...line.matchAll(/(?:<td>|\| )(\d+)\*?(?:<\/td>| \||$)/g)].map((x) => Number(x[1]));
      if (nums.length >= 2 && (nums[0] !== rs.length || nums[1] !== c)) flag('claims', `${f} coverage row for ${o.order_no} says ${nums[0]}/${nums[1]}, data ${rs.length}/${c}`);
    }
  }
  // test count
  const testCount = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.js'))
    .map((f) => (read(`tests/${f}`).match(/^test\(/gm) || []).length).reduce((a, b) => a + b, 0);
  for (const [f, txt] of Object.entries(docs)) {
    for (const m of txt.matchAll(/(\d+) tests/g)) if (Number(m[1]) !== testCount) flag('claims', `${f} says ${m[0]}, there are ${testCount}`);
    for (const m of txt.matchAll(/<b>(\d+)<\/b><span>tests/g)) if (Number(m[1]) !== testCount) flag('claims', `${f} shows ${m[1]} tests, there are ${testCount}`);
  }
  if (up && !/14 upgrades|upgrade/.test(docs['CLAIMS.md'])) flag('claims', 'CLAIMS.md does not mention upgrades');
}

// ---------- 7. wording we must not use ----------
{
  const banned = [
    [/\byou will be paid\b/i, 'promises payment'],
    [/\billegal\b/i, '"illegal"'],
    [/\bNERC[- ]approved\b|\bLASERC[- ]approved\b/i, 'claims approval'],
    [/\ball of Nigeria\b/i, '"all of Nigeria"'],
    [/\bfirst (?:tool|app) to (?:look up|search) feeders by street\b/i, 'false first claim'],
    [/\bguarantee/i, 'guarantee'],
  ];
  const surfaces = ['README.md', 'public/index.html', 'public/app.html', 'public/meter.html', 'public/meter.js', 'public/app.js', 'public/lib/letter.js', 'public/lib/rules.js'];
  for (const f of surfaces) {
    const t = read(f);
    for (const [re, why] of banned) if (re.test(t.replace(/Don't use:[\s\S]*$/, ''))) flag('wording', `${f}: ${why}`);
    if (/\bofficial\b/i.test(t)) {
      const ok = t.match(/[^.\n]*\bofficial\b[^.\n]*/gi).filter((s) => !/not an official|official row|official order|regulator's own|Is this official/i.test(s));
      if (ok.length) flag('wording', `${f}: "official" used loosely`, ok[0].trim().slice(0, 80));
    }
  }
  for (const r of RULES) if (!r.source) flag('rules', `rule ${r.id} has no source`);
}

// ---------- 8. HTML basics ----------
for (const f of ['public/index.html', 'public/app.html', 'public/meter.html']) {
  const t = read(f);
  for (const m of t.matchAll(/<img\b[^>]*>/g)) if (!/\salt=/.test(m[0])) flag('html', `${f}: image without alt`, m[0].slice(0, 60));
  for (const m of t.matchAll(/href="(#[^"]+)"/g)) if (!t.includes(`id="${m[1].slice(1)}"`)) flag('html', `${f}: link to missing anchor ${m[1]}`);
  for (const m of t.matchAll(/(?:href|src)="(?!https?:|#|mailto:)([^"?#]+)/g)) {
    const p = m[1];
    const target = path.join(PUB, p);
    if (!fs.existsSync(target) && !fs.existsSync(`${target}.html`)) flag('html', `${f}: local link to missing file ${p}`);
  }
  if (!/<html lang=/.test(t)) flag('html', `${f}: no lang attribute`);
  if (!/<meta name="viewport"/.test(t)) flag('html', `${f}: no viewport meta`);
}

// ---------- report ----------
if (findings.length) {
  console.log(`${findings.length} finding(s):\n`);
  for (const f of findings) console.log(`- ${f}`);
  process.exit(1);
}
console.log(`No findings. Checked ${rows.length} rows, ${orders.length} orders, ${AREAS.length} areas.`);
