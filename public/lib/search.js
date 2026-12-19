// Street search over feeder rows. Pure functions, no DOM, so node can test them.

const ABBREV = {
  STR: 'STREET', ST: 'STREET', RD: 'ROAD', AVE: 'AVENUE', AV: 'AVENUE',
  CRES: 'CRESCENT', CRT: 'CRESCENT', CL: 'CLOSE', DR: 'DRIVE', EST: 'ESTATE',
  QTRS: 'QUARTERS', QTR: 'QUARTERS', EXT: 'EXTENSION', EXPY: 'EXPRESSWAY',
  '1ST': 'FIRST', '2ND': 'SECOND', '3RD': 'THIRD', '4TH': 'FOURTH', '5TH': 'FIFTH',
};
// Common short forms that stand for more than one word.
const MULTI = { VI: ['VICTORIA', 'ISLAND'], GRA: ['GRA'] };

// Words that say nothing about where you live: street types and address filler.
const STREET_TYPES = new Set(['STREET', 'ROAD', 'AVENUE', 'CLOSE', 'CRESCENT', 'DRIVE', 'WAY',
  'LANE', 'ESTATE', 'EXPRESSWAY', 'EXTENSION']);
const FILLER = new Set(['THE', 'OF', 'AND', 'OFF', 'BY', 'IN', 'AT', 'PART', 'NEAR', 'NO', 'NUMBER',
  'PLOT', 'HOUSE', 'FLAT', 'BLOCK', 'BESIDE', 'OPPOSITE', 'BEHIND', 'ALONG', 'CLOSE', 'TO']);
const STOP = new Set([...STREET_TYPES, ...FILLER]);

// Numbers and ordinals only count together with the words around them:
// "1st Avenue" must not match "First Baptist Church", and the 12 in
// "12 Allen Avenue" is a house number the orders never list.
const WEAK = new Set(['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH',
  'EIGHTH', 'NINTH', 'TENTH', 'ONE', 'TWO', 'THREE']);
const isWeak = (w) => WEAK.has(w) || /^[0-9]+[A-Z]?$/.test(w);

export function words(text) {
  return String(text || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .flatMap((w) => MULTI[w] || [ABBREV[w] || w]);
}

export function rowText(row) {
  return [row.streets, row.location, row.region, row.feeder].join(' ');
}

const STATUS_RANK = { compensate: 0, downgrade: 1, upgrade: 2, other: 3, list: 4 };

/** "OSBORNE ROAD", "FIRST AVENUE": a street name with its type, from the query. */
function namedStreets(q) {
  const out = [];
  for (let i = 1; i < q.length; i += 1) {
    if (STREET_TYPES.has(q[i]) && !FILLER.has(q[i - 1]) && !STREET_TYPES.has(q[i - 1])) {
      out.push(`${q[i - 1]} ${q[i]}`);
    }
  }
  return out;
}

function scan(rows, need, streets, phraseOnly) {
  const matches = [];
  const nearby = [];
  for (const row of rows) {
    const ws = words(rowText(row));
    const set = new Set(ws);
    const joined = ` ${ws.join(' ')} `;
    const hit = need.filter((w) => set.has(w)).length;
    const streetHits = streets.filter((s) => joined.includes(` ${s} `)).length;
    if (hit === need.length && (!phraseOnly || streetHits === streets.length)) {
      const inStreets = need.every((w) => words(row.streets).includes(w));
      matches.push({ row, score: (streets.length - streetHits) + (inStreets ? 0 : 0.5) });
    } else if (hit > 0 || need.length === 1) {
      const partial = hit + need.filter((w) => !set.has(w) && w.length >= 4
        && ws.some((x) => x.startsWith(w) || (w.startsWith(x) && x.length >= 4))).length * 0.5;
      if (partial > 0 && partial >= need.length / 2 && !phraseOnly) nearby.push({ row, score: -partial });
    }
  }
  return { matches, nearby };
}

/**
 * Find rows that mention the query.
 * - matches: every meaningful query word appears as a whole word in the row.
 *   If the query names a street with its type ("Bauchi Road"), rows that carry
 *   that name-and-type together beat rows that only share the name.
 * - If no row has every word (a city name the order doesn't print, say), the
 *   largest set of words that does match is used, and `dropped` says which
 *   words were left out.
 * - nearby: some meaningful word matches whole, or a word starts with it.
 * Whole-word only, so "Wuse" never matches "Wusu" and "Ago" never matches "Agodi".
 */
export function search(rows, query, { limit = 8 } = {}) {
  const q = words(query);
  const key = q.filter((w) => !STOP.has(w));
  const strong = key.filter((w) => !isWeak(w));
  const streets = namedStreets(q);
  // "Road" or "12" alone says nothing about where you live: ask for more.
  if (!strong.length && !(key.length && streets.length)) {
    return { matches: [], nearby: [], query: q, total: 0, tooVague: q.length > 0, dropped: [] };
  }
  // Only ordinals plus a street type ("1st Avenue"): the street phrase must match.
  const phraseOnly = !strong.length;
  let need = phraseOnly ? [] : strong;
  let { matches, nearby } = scan(rows, need, streets, phraseOnly);
  let dropped = [];
  if (!matches.length && need.length > 1) {
    // Try every way of leaving out words, fewest left out first; longer words count more.
    for (let size = need.length - 1; size >= 1 && !matches.length; size -= 1) {
      const combos = [];
      const pick = (start, acc) => {
        if (acc.length === size) { combos.push(acc); return; }
        for (let i = start; i < need.length; i += 1) pick(i + 1, [...acc, need[i]]);
      };
      pick(0, []);
      combos.sort((a, b) => b.join('').length - a.join('').length);
      for (const c of combos) {
        const r = scan(rows, c, streets.filter((s) => c.some((w) => s.startsWith(`${w} `))), false);
        if (r.matches.length) {
          dropped = need.filter((w) => !c.includes(w));
          ({ matches } = r);
          need = c;
          break;
        }
      }
    }
  }
  const order = (a, b) => (STATUS_RANK[a.row.status] - STATUS_RANK[b.row.status])
    || (a.score - b.score) || (a.row.sn - b.row.sn);
  // Rows that carry the named street ("BAUCHI ROAD") beat rows that only share a word.
  if (streets.length && matches.some((m) => m.score < 1)) {
    matches = matches.filter((m) => m.score < 1);
  }
  matches.sort(order);
  nearby.sort((a, b) => (a.score - b.score) || order(a, b));
  return {
    query: q,
    matches: matches.slice(0, limit).map((m) => m.row),
    total: matches.length,
    nearby: dropped.length ? [] : nearby.slice(0, 5).map((m) => m.row),
    dropped,
  };
}

/** The same feeder can appear in the compensation table and the full list. */
export function sameFeeder(rows, row) {
  const name = words(row.feeder).join(' ');
  return rows.filter((r) => r !== row && r.order === row.order && words(r.feeder).join(' ') === name);
}
