// Meter balance codes. Pure functions so node can test them.

/** The published entry whose prefix is the longest match for this meter number. */
export function findMeter(meters, meterNumber) {
  const digits = String(meterNumber || '').replace(/\D/g, '');
  if (digits.length < 2) return null;
  return meters
    .filter((m) => digits.startsWith(m.prefix))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0] || null;
}
