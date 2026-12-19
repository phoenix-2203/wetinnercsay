import { findMeter, estimate } from './lib/balance.js';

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
});
$('#logList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-del]');
  if (!b) return;
  const list = load();
  list.splice(Number(b.dataset.del), 1);
  save(list);
  render();
});
$('#clearLog').addEventListener('click', () => { save([]); render(); });

const params = new URLSearchParams(location.search);
if (params.get('meter')) { $('#meterNo').value = params.get('meter'); $('#codeForm').requestSubmit(); }
render();
