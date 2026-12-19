import { AREAS, byId } from './lib/areas.js';
import { search, sameFeeder } from './lib/search.js';
import { unitsFor, unaccounted, naira, kwh, VAT } from './lib/money.js';
import { RULES, BAND_HOURS } from './lib/rules.js';
import { draftLetter } from './lib/letter.js';
import { mailto, telHref, subjectFor } from './lib/contacts.js';

const DISCO_NAMES = {
  IE: 'Ikeja Electric', Eko: 'Eko Electricity (Eko Power)', AEDC: 'Abuja Electricity Distribution Company (AEDC)',
  IBEDC: 'Ibadan Electricity Distribution Company (IBEDC)', BEDC: 'Benin Electricity Distribution Company (BEDC)',
  PHED: 'Port Harcourt Electricity Distribution Company (PHED)', EEDC: 'Enugu Electricity Distribution Company (EEDC)',
  KEDCO: 'Kano Electricity Distribution Company (KEDCO)', KAEDC: 'Kaduna Electric', JED: 'Jos Electricity Distribution (JED)',
  YEDC: 'Yola Electricity Distribution Company (YEDC)',
};
let state = null;

const $ = (sel) => document.querySelector(sel);
const areaSel = $('#area');
const streetIn = $('#street');
const answer = $('#answer');
const cache = new Map();
let tariffs = null;
const getTariffs = () => (tariffs ??= fetch('data/tariffs.json').then((r) => r.json()));
let contacts = null;
let contactsP = null;
const getContacts = () => (contactsP ??= fetch('data/contacts.json').then((r) => r.json()).then((c) => (contacts = c)));

for (const a of AREAS) {
  const o = document.createElement('option');
  o.value = a.id;
  o.textContent = a.label;
  areaSel.append(o);
}

async function loadArea(area) {
  const parts = await Promise.all(area.files.map(async (f) => {
    if (!cache.has(f)) cache.set(f, fetch(f).then((r) => r.json()));
    return cache.get(f);
  }));
  const orders = parts.flatMap((p) => p.orders);
  const want = area.orders ? new Set(area.orders) : null;
  return {
    orders: want ? orders.filter((o) => want.has(o.id)) : orders,
    feeders: parts.flatMap((p) => p.feeders).filter((f) => !want || want.has(f.order)),
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NG',
  { day: 'numeric', month: 'long', year: 'numeric' });

const period = (m) => m.replace(/\b(AVE|AVERAGE|PERFORMANCE|PERF|AVAILABILITY)\b/gi, '').replace(/\s+/g, ' ').trim();


function verdict(row, list) {
  const band = row.band || list.find((r) => r.band)?.band || '';
  const promised = row.min_hours ?? list.find((r) => r.min_hours)?.min_hours ?? BAND_HOURS[band];
  if (row.status === 'compensate') {
    const got = row.hours != null
      ? `delivered ${row.hours.toFixed(2)} hours a day`
      : `has no hours figure in the order, which records it as “${esc(row.hours_text.toLowerCase())}”`;
    const down = /DOWNGRADE TO BAND ([A-E])/i.exec(row.remark);
    return {
      tone: 'bad',
      badge: down ? `Order says: downgrade to Band ${down[1]} and compensate` : 'Order says: compensate customers',
      line: `Band ${band || 'A'} promises at least ${promised || 20} hours a day. `
        + `This feeder ${got}. The order lists it under feeders whose customers are to be compensated`
        + (down ? `, and moves it down to Band ${down[1]}.` : '.'),
      band: band || 'A', promised: promised || 20,
    };
  }
  if (row.status === 'upgrade') {
    return { tone: 'good', badge: `Order says: approved for Band A`,
      line: `Measured at ${esc(row.hours_text)} h a day while on Band ${esc(row.band)}; the order approves it for Band A.`,
      band: 'A', promised: 20 };
  }
  if (row.status === 'downgrade') {
    return { tone: 'bad', badge: 'Order says: downgrade', line: esc(row.remark), band, promised };
  }
  let line = promised ? `The order commits this feeder to at least ${promised} hours of supply a day.` : '';
  if (row.min_from_band) line += ' (The hours figure was unreadable in the scan, so this is the band’s standard minimum.)';
  if (band && row.min_hours != null && !row.min_from_band && BAND_HOURS[band] !== row.min_hours) {
    line = `The order prints Band ${esc(band)} with a minimum of ${row.min_hours} hours a day, although Band ${esc(band)} normally means at least ${BAND_HOURS[band]}. Check the row below; you can ask your DisCo which is right.`;
  }
  return { tone: 'plain', badge: `Band ${esc(band || '?')}`, line, band, promised };
}

function card(row, data) {
  const order = data.orders.find((o) => o.id === row.order);
  const others = sameFeeder(data.feeders, row);
  const v = verdict(row, others);
  const pdf = `${order.url}#page=${row.page}`;
  return `
  <article class="hit ${v.tone}">
    <p class="badge">${v.badge}</p>
    <h3>${esc(row.feeder)}</h3>
    <p class="where">${esc(row.location)}${row.streets ? ` · ${esc(row.streets)}` : ''}</p>
    ${v.line ? `<p class="verdict">${v.line}</p>` : ''}
    <figure class="row">
      <a href="${esc(row.img)}" target="_blank" rel="noopener" title="Open the row picture full size">
        <span class="half"><img src="${esc(row.img)}" alt="Row ${row.sn} of ${esc(order.order_no)}, page ${row.page}, as printed" loading="lazy"></span>
        <span class="half right" aria-hidden="true"><img src="${esc(row.img)}" alt="" loading="lazy"></span>
      </a>
      <figcaption>
        The row as printed in <b>${esc(order.order_no)}</b> (${esc(order.regulator)}), page ${row.page},
        row ${row.sn}. In force from ${fmtDate(order.effective)}.
        ${order.measured && row.section !== 'list' ? `Hours measured over ${esc(period(order.measured))}.` : ''}
        Tap the picture to zoom. <a href="${esc(pdf)}" target="_blank" rel="noopener">Open the order</a>
        <br><button type="button" class="link" data-use="${esc(row.id)}">Use this feeder in my complaint</button>
        ${row.ocr ? '<br><span class="ocr">NERC published this order as a scan, so the text above was read by OCR. The picture is the original.</span>' : ''}
      </figcaption>
    </figure>
  </article>`;
}

function tariffFor(t, area) {
  if (area.regulator === 'LASERC') return t[area.id] || (area.disco ? null : null);
  return t[area.disco];
}

function moneySection(t, area, band, amount, units) {
  const table = tariffFor(t, area);
  const rows = Object.entries(BAND_HOURS).map(([b, h]) => {
    const rate = table?.[b];
    return `<tr${b === band ? ' class="me"' : ''}><td>Band ${b}</td><td>${h} h/day</td>
      <td>${rate ? naira(rate) : '–'}</td>
      <td>${rate && amount ? kwh(unitsFor(amount, rate)) : ''}</td></tr>`;
  }).join('');
  let out = '';
  if (amount && band && table?.[band]) {
    const rate = table[band];
    const want = unitsFor(amount, rate);
    out += `<p class="big">${naira(amount)} at Band ${band} (${naira(rate)}/kWh + ${VAT * 100}% VAT) should buy <b>${kwh(want)}</b>.</p>`;
    if (units >= 0 && units !== null && !Number.isNaN(units)) {
      const gap = unaccounted(amount, units, rate);
      out += gap > 1
        ? `<p class="big warnline">You received ${kwh(units)}. That leaves <b>${naira(gap)}</b> of your payment not turned into units. Ask your DisCo for the breakdown: debt recovery, a wrong band or a wrong tariff class are common reasons.</p>`
        : `<p class="big okline">You received ${kwh(units)}, which matches what this payment should buy.</p>`;
    }
  }
  const note = area.regulator === 'LASERC' && !area.disco
    ? '<p class="hint">Pick Ikeja Electric or Eko area above to see your DisCo’s rates.</p>' : '';
  return `<section class="panel">
    <h2>What your money should buy</h2>${out}${note}
    <table class="rates"><thead><tr><th>Band</th><th>Promise</th><th>Per kWh</th><th>${amount ? naira(amount) + ' buys' : ''}</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p class="hint">Rates for ordinary (non-maximum-demand) customers, before 7.5% VAT. ${esc(table?.source || t._nerc_source)}</p>
    <p><a class="more-link" href="meter">Find your meter's balance code, and how many days your units will last →</a></p>
  </section>`;
}

function letterSection() {
  return `<section class="panel" id="letter">
    <h2>Your complaint, ready to send</h2>
    <div class="tabs" role="tablist">
      <button type="button" class="tab" data-lang="en" aria-selected="true">English</button>
      <button type="button" class="tab" data-lang="pcm" aria-selected="false">Pidgin</button>
    </div>
    <textarea id="letterText" rows="16" spellcheck="false"></textarea>
    <div class="sendrow">
      <a class="btn" id="sendMail" href="#" hidden>Send by email</a>
      <button type="button" id="copy">Copy</button>
    </div>
    <p class="hint" id="sendNote">Fill in the parts in [brackets] first. Keep the ticket number they give you.</p>
    <div id="sendTo"></div>
  </section>`;
}

function renderLetter() {
  if (!state) return;
  const { area, data, q, rowId, lang, money } = state;
  const row = data.feeders.find((r) => r.id === rowId) || null;
  const order = row && data.orders.find((o) => o.id === row.order);
  const disco = DISCO_NAMES[row ? order.disco_short : area.disco] || 'your DisCo';
  $('#letterText').value = draftLetter({ lang, disco, regulator: area.regulator, street: q, row, order, money });
  renderSendTo(row ? order.disco_short : area.disco, disco, area);
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.lang === lang)));
}

function renderSendTo(key, name, area) {
  const box = $('#sendTo');
  const btn = $('#sendMail');
  const c = key && contacts?.discos[key];
  if (!c) {
    btn.hidden = true;
    box.innerHTML = `<p class="hint">Pick Ikeja Electric or Eko area above to see where to send it.</p>`;
    return;
  }
  const checked = new Date(contacts.checked).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const host = new URL(c.source).hostname.replace(/^www\./, '');
  btn.hidden = !c.email;
  if (c.email) {
    const m = mailto(c.email, subjectFor(state.lang, state.q), $('#letterText').value);
    btn.href = m.href;
    btn.dataset.fits = String(m.fits);
  }
  const lines = [
    c.email ? `<li><span>Email</span><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : '',
    c.phones.length ? `<li><span>Call</span><span class="nums">${c.phones.map((p) => `<a href="${telHref(p)}">${esc(p)}</a>`).join(' · ')}</span></li>` : '',
    c.form ? `<li><span>Form</span><a href="${esc(c.form)}" rel="noopener">Log a complaint online</a></li>` : '',
  ].join('');
  const forum = contacts.forum.offices[key];
  const next = area.regulator === 'LASERC'
    ? `<p class="hint"><b>If they don't fix it in 15 working days:</b> take it to LASERC. ${esc(contacts.laserc)}</p>`
    : forum ? `<details class="forum"><summary>If they don't fix it in 15 working days: NERC Forum Offices in ${esc(key)}'s area</summary>
      <ul class="contacts">${forum.map(([city, phone, mail]) => `<li><span>${esc(city)}</span><span class="nums"><a href="mailto:${esc(mail)}">${esc(mail)}</a> · <a href="${telHref(phone)}">${esc(phone)}</a></span></li>`).join('')}</ul>
      <p class="src">From <a href="${esc(contacts.forum.source)}" rel="noopener">nerc.gov.ng/forum-offices</a>, checked ${esc(checked)}.</p></details>` : '';
  box.innerHTML = `<div class="sendto"><h3>Send it to ${esc(name)}</h3>
    ${c.gap ? `<p class="hint">${esc(c.gap)}</p>` : ''}
    <ul class="contacts">${lines}</ul>
    <p class="src">From <a href="${esc(c.source)}" rel="noopener">${esc(host)}</a>, checked ${esc(checked)}. Numbers change; your bill also lists them.</p>
    ${next}</div>`;
}

function rulesSection(area) {
  return `<section class="panel">
    <h2>Rules that apply wherever you live</h2>
    ${RULES.map((r) => `<div class="rule"><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p>
      ${r.lagos && area.regulator === 'LASERC' ? `<p><b>${esc(r.lagos)}</b></p>` : ''}
      ${r.nerc && area.regulator === 'NERC' ? `<p><b>${esc(r.nerc)}</b></p>` : ''}
      <p class="src">Source: ${esc(r.source)}</p></div>`).join('')}
  </section>`;
}

function orderNotes(data) {
  return data.orders.filter((o) => o.known_issue || o.notice).map((o) => `
    <div class="note ${o.known_issue ? 'warn' : 'info'}"><b>About ${esc(o.order_no)}:</b> ${esc(o.known_issue || o.notice)}</div>`).join('');
}

async function ask(e) {
  e?.preventDefault();
  const area = byId(areaSel.value);
  const q = streetIn.value.trim();
  if (!area || !q) return;
  answer.innerHTML = '<p class="loading">Checking the orders…</p>';
  const data = await loadArea(area);
  const res = search(data.feeders, q);
  const where = area.regulator === 'LASERC' ? 'Lagos' : `the ${area.disco} area`;
  let html = orderNotes(data);
  if (res.total && res.dropped.length) {
    const kept = res.query.filter((w) => !res.dropped.includes(w) && !/^(STREET|ROAD|AVENUE|CLOSE|CRESCENT|DRIVE|WAY|LANE)$/.test(w));
    html += `<h2>No feeder in ${esc(where)} lists all of “${esc(q)}”</h2>
      <p class="hint">These ${res.total > 1 ? `${res.total} feeders mention` : 'feeder mentions'} <b>${esc(kept.join(' ').toLowerCase())}</b> but not <b>${esc(res.dropped.join(' ').toLowerCase())}</b>. Check the street names on each card before relying on it.</p>`;
  } else if (res.total) {
    html += `<h2>${res.total} feeder${res.total > 1 ? 's' : ''} in ${esc(where)} ${res.total > 1 ? 'mention' : 'mentions'} “${esc(q)}”</h2>
      <p class="hint">A street can be served by more than one feeder. Your DisCo can tell you which one is yours; it is also printed on some bills.</p>`;
    html += res.matches.map((r) => card(r, data)).join('');
    if (res.total > res.matches.length) html += `<p class="hint">Showing the first ${res.matches.length}. Add more of your address to narrow it down.</p>`;
  } else if (res.tooVague) {
    html += `<h2>Add a name to “${esc(q)}”</h2>
      <p class="hint">Words like “road”, “street” or a number on their own match half the orders. Type the street’s name, e.g. “Osborne Road” or “Admiralty Way”.</p>`;
  } else {
    html += `<h2>No feeder in ${esc(where)} lists “${esc(q)}” by name</h2>
      <p class="hint">The orders only name major streets. Try a bigger road or landmark near you.</p>`;
    if (res.nearby.length) {
      html += `<p class="hint">Did you mean one of these?</p><ul class="near">${res.nearby.map((r) =>
        `<li><button type="button" class="link" data-q="${esc(r.location)}">${esc(r.location)}</button>: ${esc(r.streets.slice(0, 90))}</li>`).join('')}</ul>`;
    }
  }
  const [t] = await Promise.all([getTariffs(), getContacts()]);
  const band = $('#band').value || (res.matches[0]?.band ?? '');
  const amount = parseFloat($('#amount').value) || 0;
  const unitsRaw = $('#units').value;
  const units = unitsRaw === '' ? null : parseFloat(unitsRaw);
  html += moneySection(t, area, band, amount, units);
  html += letterSection();
  html += rulesSection(area);
  answer.innerHTML = html;
  const rate = tariffFor(t, area)?.[band];
  const money = amount && rate && units != null && !Number.isNaN(units)
    ? { amount, band, rate, units, want: unitsFor(amount, rate), gap: unaccounted(amount, units, rate) } : null;
  state = { area, data, q, rowId: res.matches[0]?.id, lang: state?.lang || 'en', money };
  renderLetter();
  const url = new URL(location.href);
  url.searchParams.set('area', area.id);
  url.searchParams.set('q', q);
  history.replaceState(null, '', url);
}

answer.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-q]');
  if (b) { streetIn.value = b.dataset.q; ask(); return; }
  const use = e.target.closest('button[data-use]');
  if (use && state) { state.rowId = use.dataset.use; renderLetter(); $('#letter').scrollIntoView({ behavior: 'smooth' }); return; }
  const tab = e.target.closest('button[data-lang]');
  if (tab && state) { state.lang = tab.dataset.lang; renderLetter(); return; }
  const send = e.target.closest('#sendMail');
  if (send && contacts && state) {
    const m = mailto(send.href.slice(7).split('?')[0], subjectFor(state.lang, state.q), $('#letterText').value);
    send.href = m.href;
    send.dataset.fits = String(m.fits);
  }
  if (send && send.dataset.fits === 'false') {
    try { await navigator.clipboard.writeText($('#letterText').value); } catch { /* user can still copy */ }
    $('#sendNote').textContent = 'The letter is long, so it is copied: paste it into the email that opens.';
  }
  if (e.target.id === 'copy') {
    try { await navigator.clipboard.writeText($('#letterText').value); e.target.textContent = 'Copied'; }
    catch { $('#letterText').select(); }
  }
});
$('#ask').addEventListener('submit', ask);

const params = new URLSearchParams(location.search);
if (params.get('area') && byId(params.get('area'))) {
  areaSel.value = params.get('area');
  streetIn.value = params.get('q') || '';
  if (streetIn.value) ask();
}
