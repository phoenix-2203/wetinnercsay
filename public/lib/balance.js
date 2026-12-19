// Meter codes and the balance estimate. Pure functions so node can test them.

/** The published entry whose prefix is the longest match for this meter number. */
export function findMeter(meters, meterNumber) {
  const digits = String(meterNumber || '').replace(/\D/g, '');
  if (digits.length < 2) return null;
  return meters
    .filter((m) => digits.startsWith(m.prefix))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0] || null;
}

const DAY = 86400000;
const toDay = (iso) => Math.round(Date.parse(`${iso}T12:00:00Z`) / DAY);

/**
 * Estimate daily use and what is left, from what the user typed:
 *   { type: 'reading', date: 'YYYY-MM-DD', kwh }  units the meter showed
 *   { type: 'token',   date: 'YYYY-MM-DD', kwh }  units loaded from a token
 * Use between two readings = first reading + tokens loaded after it, up to and
 * including the second reading's day - second reading.
 * A token loaded on the same day as a reading is assumed to be in that reading.
 */
export function estimate(entries, today) {
  const list = (entries || [])
    .filter((e) => e && (e.type === 'reading' || e.type === 'token') && /^\d{4}-\d{2}-\d{2}$/.test(e.date)
      && Number.isFinite(e.kwh) && e.kwh >= 0)
    .map((e) => ({ ...e, day: toDay(e.date) }))
    .sort((a, b) => a.day - b.day || (a.type === 'token' ? -1 : 1));
  const readings = list.filter((e) => e.type === 'reading');
  const problems = [];
  if (readings.length < 2) {
    return { ok: false, need: 2 - readings.length, problems };
  }
  let used = 0;
  let days = 0;
  for (let i = 1; i < readings.length; i += 1) {
    const a = readings[i - 1];
    const b = readings[i];
    const loaded = list.filter((e) => e.type === 'token' && e.day > a.day && e.day <= b.day)
      .reduce((s, e) => s + e.kwh, 0);
    const span = a.kwh + loaded - b.kwh;
    if (span < 0) problems.push(`${b.date}: the meter shows more than the earlier reading plus the tokens in between. A token may be missing.`);
    if (b.day > a.day) { used += Math.max(span, 0); days += b.day - a.day; }
  }
  if (!days) return { ok: false, need: 0, sameDay: true, problems };
  const perDay = used / days;
  const last = readings[readings.length - 1];
  const now = toDay(today);
  const since = Math.max(0, now - last.day);
  const after = list.filter((e) => e.type === 'token' && e.day > last.day && e.day <= now)
    .reduce((s, e) => s + e.kwh, 0);
  const left = Math.max(0, last.kwh + after - perDay * since);
  return {
    ok: true,
    perDay,
    days,
    left,
    daysLeft: perDay > 0 ? left / perDay : Infinity,
    since,
    problems,
  };
}
