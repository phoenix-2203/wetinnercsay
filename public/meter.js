import { findMeter, estimate } from './lib/balance.js';
import { rowKwh, homeEstimate, monthlyCost, daysFrom, gap } from './lib/appliances.js';
import { AREAS } from './lib/areas.js';
import { naira } from './lib/money.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n, d = 1) => Number(n).toLocaleString('en-NG', { maximumFractionDigits: d, minimumFractionDigits: d });
const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// ---------- 1. balance code ----------
let codes = null;
const getCodes = () => (codes ??= fetch('data/meter-codes.json').then((r) => r.json()));

$('#codeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = await getCodes();
  const raw = $('#meterNo').value;
  const m = findMeter(data.meters, raw);
  const out = $('#codeOut');
  if (!m) {
    out.innerHTML = `<div class="note">
      <p><b>We don't have a published code for a meter starting “${esc(raw.replace(/\D/g, '').slice(0, 5))}”.</b></p>
      <p>So far only Eko DisCo publishes balance codes for the meters it installs, and those are the ones listed here. For other meters, look at the meter's manual or the sticker on the keypad, or ask your DisCo. Many meters also show the balance on the main meter screen as it scrolls.</p>
    </div>`;
    return;
  }
  const src = data.sources[m.source];
  out.innerHTML = `
    <div class="keypad">
      <div class="lcd" aria-label="Balance code">${esc(m.balance)}</div>
      <div>
        <p><b>Type this on your keypad (CIU) to see your balance.</b> ↩ means the Enter key.</p>
        <p>Meters starting <b>${esc(m.pattern)}</b>.</p>
      </div>
    </div>
    <p><b>Keypad not showing anything? Pair it with the meter:</b></p>
    <ol class="steps-sm">${m.pairing.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
    ${m.note ? `<p>${esc(m.note)}</p>` : ''}
    <p><b>Came with ${m.preloaded_kwh} kWh already loaded.</b> ${esc(src.disco)} says new meters ship with preloaded units, and the value is deducted at your first token purchase or spread over the next ones. If your first tokens gave fewer units than you paid for, that may be why.</p>
    <p class="src">Source: ${esc(src.disco)}, <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.url.replace('https://', ''))}</a> (“${esc(src.page)}”), checked ${esc(src.checked)}.</p>`;
});

// ---------- 2. estimate ----------
const KEY = 'wetinnercsay-meter-log';
let mem = [];
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return mem; } };
const save = (list) => { mem = list; try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode */ } };

function render() {
  const list = load();
  const today = todayISO();
  const r = estimate(list, today);
  const out = $('#estOut');
  if (r.ok) {
    const runOut = r.perDay > 0 && Number.isFinite(r.daysLeft)
      ? new Date(Date.parse(`${today}T12:00:00Z`) + r.daysLeft * 86400000).toLocaleDateString('en-NG', { day: 'numeric', month: 'long' })
      : null;
    out.innerHTML = `
      <div class="result">
        <div><b>${num(r.perDay)}</b><span>kWh a day, on average over ${r.days} day${r.days > 1 ? 's' : ''}</span></div>
        <div><b>${num(r.left)}</b><span>kWh left today, estimated</span></div>
        <div><b>${r.left <= 0 ? '0' : Number.isFinite(r.daysLeft) ? num(r.daysLeft, 0) : '—'}</b><span>${r.left <= 0 ? 'days: you may have run out; check the meter' : `days left${runOut ? `, around ${runOut}` : ''}`}</span></div>
      </div>
      <p class="hint">This is an estimate from your own numbers. The meter's own reading is always right.${r.since > 7 ? ' Your last reading is over a week old; add a new one for a better estimate.' : ''}</p>
      ${r.problems.map((p) => `<div class="note warn">${esc(p)}</div>`).join('')}`;
  } else if (r.sameDay) {
    out.innerHTML = '<p class="hint">Your readings are all on the same day. Add one from another day.</p>';
  } else {
    out.innerHTML = `<p class="hint">Add ${r.need === 2 ? 'two meter readings on different days' : 'one more meter reading, on another day'} to see your estimate.</p>`;
  }
  const rows = list.map((e, i) => ({ ...e, i })).sort((a, b) => b.date.localeCompare(a.date));
  $('#logList').innerHTML = rows.length ? `<table class="log"><thead><tr><th>Date</th><th>What</th><th>kWh</th><th></th></tr></thead><tbody>
    ${rows.map((e) => `<tr><td>${esc(e.date)}</td><td>${e.type === 'token' ? 'Token loaded' : 'Meter showed'}</td><td>${num(e.kwh)}</td>
      <td><button type="button" class="link" data-del="${e.i}" aria-label="Remove this entry">Remove</button></td></tr>`).join('')}
    </tbody></table>` : '';
}

$('#logDate').value = todayISO();
$('#logDate').max = todayISO();
$('#logForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const kwh = parseFloat($('#logKwh').value);
  const date = $('#logDate').value;
  if (!Number.isFinite(kwh) || kwh < 0 || !date) return;
  save([...load(), { type: $('#logType').value, date, kwh }]);
  $('#logKwh').value = '';
  render();
  renderHome();
});
$('#logList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-del]');
  if (!b) return;
  const list = load();
  list.splice(Number(b.dataset.del), 1);
  save(list);
  render();
  renderHome();
});
$('#clearLog').addEventListener('click', () => { save([]); render(); renderHome(); });

const params = new URLSearchParams(location.search);
if (params.get('meter')) { $('#meterNo').value = params.get('meter'); $('#codeForm').requestSubmit(); }
render();

// ---------- 2. what the home uses ----------
const HKEY = 'wetinnercsay-home';
let hmem = null;
let apps = null;
let tariffs = null;
const hload = () => { try { return JSON.parse(localStorage.getItem(HKEY) || 'null') || hmem; } catch { return hmem; } };
const hsave = (st) => { hmem = st; try { localStorage.setItem(HKEY, JSON.stringify(st)); } catch { /* private mode */ } };
const tariffKey = (a) => (a.regulator === 'LASERC' ? a.id : a.disco);
const areaList = AREAS.filter((a) => a.disco);
const preset = (id) => apps.appliances.find((a) => a.id === id);
const fresh = (id, count = 1) => { const a = preset(id); return { id, name: a.name, count, hours: a.hours, watts: a.watts }; };
const val = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

function state() {
  return hload() || { rows: apps.start.map((r) => fresh(r.id, r.count)), area: 'aedc', band: 'A', units: '' };
}

function drawRows(st) {
  $('#rows').innerHTML = `<div class="apps">${st.rows.map((r, i) => {
    const k = rowKwh({ watts: val(r.watts), hours: val(r.hours), count: val(r.count) });
    return `<div class="app${k === null ? ' need' : ''}" data-i="${i}">
      <label class="field"><span>Appliance</span><input data-k="name" type="text" value="${esc(r.name)}" aria-label="Appliance name"></label>
      <label class="field"><span>How many</span><input data-k="count" type="number" inputmode="numeric" min="0" step="1" value="${esc(r.count)}"></label>
      <label class="field"><span>Hours a day</span><input data-k="hours" type="number" inputmode="decimal" min="0" max="24" step="any" value="${esc(r.hours)}"></label>
      <label class="field w"><span>Watts</span><input data-k="watts" type="number" inputmode="numeric" min="0" step="any" value="${esc(r.watts ?? '')}" placeholder="see label"></label>
      <div class="out" aria-live="off"><small>kWh a day</small>${k === null ? '—' : num(k, 2)}</div>
      <button type="button" class="x" data-del="${i}" aria-label="Remove ${esc(r.name)}">×</button>
    </div>`;
  }).join('')}</div>`;
}

function renderHome(redraw = false) {
  if (!apps) return;
  const st = state();
  if (redraw) drawRows(st);
  const rows = st.rows.map((r) => ({ watts: val(r.watts), hours: val(r.hours), count: val(r.count) }));
  const h = homeEstimate(rows);
  document.querySelectorAll('#rows .app').forEach((el, i) => {
    const k = rowKwh(rows[i] || {});
    el.classList.toggle('need', k === null);
    el.querySelector('.out').innerHTML = `<small>kWh a day</small>${k === null ? '—' : num(k, 2)}`;
  });
  const area = areaList.find((a) => a.id === st.area) || areaList[0];
  const tariff = tariffs?.[tariffKey(area)]?.[st.band];
  const cost = monthlyCost(h.perDay, tariff);
  const units = val(st.units);
  const days = daysFrom(units, h.perDay);
  const meter = estimate(load(), todayISO());
  const g = meter.ok ? gap(h.perDay, meter.perDay) : null;
  const missing = h.missing.map((i) => st.rows[i]?.name).filter(Boolean);
  $('#homeOut').innerHTML = `
    <div class="result">
      <div><b>${num(h.perDay)}</b><span>kWh a day, about ${num(h.perMonth, 0)} kWh a month</span></div>
      <div><b>${cost === null ? '—' : naira(Math.round(cost)).replace(/\.\d\d$/, '')}</b><span>a month at Band ${esc(st.band)} (${tariff ? `₦${num(tariff, 2)}/kWh + 7.5% VAT` : 'tariff not found'})</span></div>
      <div><b>${days === null ? '—' : num(days, 0)}</b><span>${days === null ? 'days: type the units on your meter now' : `days your ${num(units)} kWh would last`}</span></div>
    </div>
    ${missing.length ? `<div class="note warn">Not counted yet, because the watts are missing: ${esc(missing.join(', '))}. Type the watts printed on the label.</div>` : ''}
    <div class="note info"><b>This is an estimate, not your bill.</b> What you really use depends on how many hours you have light, how long each thing actually runs, how old your appliances are and the weather. Use it as a guide; your meter's own reading is always right.</div>
    ${g === null ? '<p class="hint">Add two meter readings below and we compare this list with what your meter really shows.</p>'
      : `<div class="note info"><b>Your meter readings say ${num(meter.perDay)} kWh a day; this list says ${num(h.perDay)}.</b> ${Math.abs(g) < 0.15 ? 'They agree closely, so the list is a fair picture of your home.'
        : g < 0 ? `The list is ${num(Math.abs(g) * 100, 0)}% lower. Something on it runs longer than you think, or something is missing, like an iron, a kettle, a pump or chargers.`
        : `The list is ${num(g * 100, 0)}% higher. Some things run fewer hours than listed, often because light is off part of the day.`}</div>`}`;
  $('#homeSrc').innerHTML = `Starting values: fridges and freezers from ${esc(apps.sources.ecn.title)} (<a href="${esc(apps.sources.ecn.url)}" target="_blank" rel="noopener">PDF</a>), their measured yearly use spread over the day; other watts from ${esc(apps.sources.psu.title)} (<a href="${esc(apps.sources.psu.url)}" target="_blank" rel="noopener">page</a>), low end of each range. Hours are only a starting guess.`;
}

function updateHome(fn, redraw = false) {
  const st = state();
  fn(st);
  hsave(st);
  renderHome(redraw);
}

Promise.all([fetch('data/appliances.json').then((r) => r.json()), fetch('data/tariffs.json').then((r) => r.json())]).then(([a, t]) => {
  apps = a;
  tariffs = t;
  $('#addPick').innerHTML = apps.appliances.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  $('#homeArea').innerHTML = areaList.map((x) => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('');
  const st = state();
  $('#homeArea').value = st.area;
  $('#homeBand').value = st.band;
  $('#homeUnits').value = st.units ?? '';
  renderHome(true);
});
$('#rows').addEventListener('input', (e) => {
  const inp = e.target.closest('input[data-k]');
  const row = e.target.closest('.app');
  if (!inp || !row) return;
  updateHome((st) => { st.rows[Number(row.dataset.i)][inp.dataset.k] = inp.dataset.k === 'name' ? inp.value : inp.value; });
});
$('#rows').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-del]');
  if (!b) return;
  updateHome((st) => { st.rows.splice(Number(b.dataset.del), 1); }, true);
});
$('#addBtn').addEventListener('click', () => updateHome((st) => { st.rows.push(fresh($('#addPick').value)); }, true));
$('#homeArea').addEventListener('change', (e) => updateHome((st) => { st.area = e.target.value; }));
$('#homeBand').addEventListener('change', (e) => updateHome((st) => { st.band = e.target.value; }));
$('#homeUnits').addEventListener('input', (e) => updateHome((st) => { st.units = e.target.value; }));
