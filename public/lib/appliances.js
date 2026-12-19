// The appliance estimate: what a home uses a day, from what is in it.
// Pure functions so node can test them.

import { VAT } from './money.js';

const ok = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** kWh a day for one row: watts x hours x how many / 1000. Null if something is missing. */
export function rowKwh({ watts, hours, count }) {
  if (!ok(watts) || !ok(hours) || !ok(count) || hours > 24) return null;
  return (watts * hours * count) / 1000;
}

/**
 * Add the rows up. Rows with a missing or impossible number are left out and
 * listed in `missing`, so the page can say which ones still need a value.
 */
export function homeEstimate(rows) {
  let perDay = 0;
  const missing = [];
  (rows || []).forEach((r, i) => {
    const k = rowKwh(r);
    if (k === null) missing.push(i);
    else perDay += k;
  });
  return { perDay, perMonth: perDay * 30, missing };
}

/** Naira a month for that use at a tariff (naira per kWh), VAT on top. */
export function monthlyCost(perDay, tariff, vat = VAT) {
  if (!ok(perDay) || !(tariff > 0)) return null;
  return perDay * 30 * tariff * (1 + vat);
}

/** Days the units on the meter would last at that use. */
export function daysFrom(units, perDay) {
  if (!ok(units) || !(perDay > 0)) return null;
  return units / perDay;
}

/**
 * How far the list is from what the meter readings show, as a share of the
 * readings (0.25 = the list is 25% higher). Null if either is missing.
 */
export function gap(listPerDay, readingsPerDay) {
  if (!(listPerDay > 0) || !(readingsPerDay > 0)) return null;
  return (listPerDay - readingsPerDay) / readingsPerDay;
}
