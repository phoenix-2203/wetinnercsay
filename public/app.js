import { AREAS, byId } from './lib/areas.js';
import { search, sameFeeder } from './lib/search.js';

const $ = (sel) => document.querySelector(sel);
const areaSel = $('#area');
const streetIn = $('#street');
const answer = $('#answer');
const cache = new Map();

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

const BAND_HOURS = { A: 20, B: 16, C: 12, D: 8, E: 4 };

function verdict(row, list) {
  const band = row.band || list.find((r) => r.band)?.band || '';
  const promised = row.min_hours ?? list.find((r) => r.min_hours)?.min_hours ?? BAND_HOURS[band];
  if (row.status === 'compensate') {
    const got = row.hours != null ? `${row.hours.toFixed(2)} h a day` : row.hours_text.toLowerCase();
    return {
      tone: 'bad',
      badge: 'Order says: compensate customers',
      line: `Band ${band || 'A'} promises at least ${promised || 20} hours a day. `
        + `This feeder delivered ${esc(got)}. The order lists it under feeders whose customers are to be compensated.`,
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
  return { tone: 'plain', badge: `Band ${esc(band || '?')}`,
    line: promised ? `The order commits this feeder to at least ${promised} hours of supply a day.` : '',
    band, promised };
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
      <a href="${esc(pdf)}" target="_blank" rel="noopener" title="Open the order at this page">
        <img src="${esc(row.img)}" alt="Row ${row.sn} of ${esc(order.order_no)}, page ${row.page}, as printed" loading="lazy">
      </a>
      <figcaption>
        The row as printed in <b>${esc(order.order_no)}</b> (${esc(order.regulator)}), page ${row.page},
        row ${row.sn}. In force from ${fmtDate(order.effective)}.
        ${order.measured ? `Hours measured over ${esc(period(order.measured))}.` : ''}
        <a href="${esc(pdf)}" target="_blank" rel="noopener">Open the order</a>
        ${row.ocr ? '<br><span class="ocr">NERC published this order as a scan, so the text above was read by OCR. The picture is the original.</span>' : ''}
      </figcaption>
    </figure>
  </article>`;
}

function orderNotes(data) {
  return data.orders.filter((o) => o.known_issue).map((o) => `
    <div class="note warn"><b>About ${esc(o.order_no)}:</b> ${esc(o.known_issue)}</div>`).join('');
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
  if (res.total) {
    html += `<h2>${res.total} feeder${res.total > 1 ? 's' : ''} in ${esc(where)} ${res.total > 1 ? 'mention' : 'mentions'} “${esc(q)}”</h2>
      <p class="hint">A street can be served by more than one feeder. Your DisCo can tell you which one is yours; it is also printed on some bills.</p>`;
    html += res.matches.map((r) => card(r, data)).join('');
    if (res.total > res.matches.length) html += `<p class="hint">Showing the first ${res.matches.length}. Add more of your address to narrow it down.</p>`;
  } else {
    html += `<h2>No feeder in ${esc(where)} lists “${esc(q)}” by name</h2>
      <p class="hint">The orders only name major streets. Try a bigger road or landmark near you.</p>`;
    if (res.nearby.length) {
      html += `<p class="hint">Did you mean one of these?</p><ul class="near">${res.nearby.map((r) =>
        `<li><button type="button" class="link" data-q="${esc(r.location)}">${esc(r.location)}</button>: ${esc(r.streets.slice(0, 90))}</li>`).join('')}</ul>`;
    }
  }
  answer.innerHTML = html;
  const url = new URL(location.href);
  url.searchParams.set('area', area.id);
  url.searchParams.set('q', q);
  history.replaceState(null, '', url);
}

answer.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-q]');
  if (b) { streetIn.value = b.dataset.q; ask(); }
});
$('#ask').addEventListener('submit', ask);

const params = new URLSearchParams(location.search);
if (params.get('area') && byId(params.get('area'))) {
  areaSel.value = params.get('area');
  streetIn.value = params.get('q') || '';
  if (streetIn.value) ask();
}
