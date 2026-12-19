import { findMeter } from './lib/balance.js';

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

const params = new URLSearchParams(location.search);
if (params.get('meter')) { $('#meterNo').value = params.get('meter'); $('#codeForm').requestSubmit(); }
