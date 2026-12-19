// Unit maths. Pure functions so node can test them.

export const VAT = 0.075;

/** kWh a payment should buy: amount = kWh x tariff x (1 + VAT). */
export function unitsFor(amount, tariff, vat = VAT) {
  if (!(amount > 0) || !(tariff > 0) || !Number.isFinite(amount) || !Number.isFinite(tariff)) return null;
  return amount / (tariff * (1 + vat));
}

/** Naira of a payment that the units received do not account for. */
export function unaccounted(amount, units, tariff, vat = VAT) {
  if (!(amount > 0) || !(units >= 0) || !(tariff > 0) || ![amount, units, tariff].every(Number.isFinite)) return null;
  return amount - units * tariff * (1 + vat);
}

export const naira = (n) => `₦${Number(n).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const kwh = (n) => `${Number(n).toLocaleString('en-NG', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} kWh`;
