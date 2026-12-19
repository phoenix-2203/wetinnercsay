// Street search over feeder rows. Pure functions, no DOM, so node can test them.

const ABBREV = {
  STR: 'STREET', ST: 'STREET', RD: 'ROAD', AVE: 'AVENUE', AV: 'AVENUE',
  CRES: 'CRESCENT', CRT: 'CRESCENT', CL: 'CLOSE', DR: 'DRIVE', EST: 'ESTATE',
  QTRS: 'QUARTERS', QTR: 'QUARTERS', EXT: 'EXTENSION', EXPY: 'EXPRESSWAY',
  '1ST': 'FIRST', '2ND': 'SECOND', '3RD': 'THIRD', '4TH': 'FOURTH', '5TH': 'FIFTH',
};

// Words that say nothing about where you live.
const STOP = new Set(['STREET', 'ROAD', 'AVENUE', 'CLOSE', 'CRESCENT', 'DRIVE', 'WAY',
  'LANE', 'ESTATE', 'THE', 'OF', 'AND', 'OFF', 'BY', 'IN', 'AT', 'PART', 'NEAR']);

// Numbers and ordinals only count together with the words around them:
// "1st Avenue" must not match "First Baptist Church".
const WEAK = new Set(['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH',
  'EIGHTH', 'NINTH', 'TENTH']);
const isWeak = (w) => WEAK.has(w) || /^[0-9]+$/.test(w);

export function words(text) {
  return String(text || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => ABBREV[w] || w);
}

export function rowText(row) {
  return [row.streets, row.location, row.region, row.feeder].join(' ');
}

const STATUS_RANK = { compensate: 0, downgrade: 1, upgrade: 2, other: 3, list: 4 };

/**
 * Find rows that mention the query.
 * - matches: every meaningful query word appears as a whole word in the row.
 * - nearby: some meaningful word matches whole, or a word starts with it.
 * Whole-word only, so "Wuse" never matches "Wusu" and "Ago" never matches "Agodi".
 */
export function search(rows, query, { limit = 8 } = {}) {
  const q = words(query);
  const key = q.filter((w) => !STOP.has(w));
  // "Road" or "12" alone says nothing about where you live: ask for more.
  if (!key.length || (key.every(isWeak) && q.length < 2)) {
    return { matches: [], nearby: [], query: q, total: 0, tooVague: q.length > 0 };
  }
  const phraseOnly = key.every(isWeak);
  const need = key;
  const phrase = q.join(' ');
  const matches = [];
  const nearby = [];
  for (const row of rows) {
    const ws = words(rowText(row));
    const set = new Set(ws);
    const hit = need.filter((w) => set.has(w)).length;
    const joined = ` ${ws.join(' ')} `;
    if (hit === need.length && (!phraseOnly || joined.includes(` ${phrase} `))) {
      const inStreets = need.every((w) => words(row.streets).includes(w));
      const score = (joined.includes(phrase) ? 0 : 1) + (inStreets ? 0 : 0.5);
      matches.push({ row, score });
    } else if (hit > 0 || need.length === 1) {
      const partial = hit + need.filter((w) => !set.has(w) && w.length >= 4
        && ws.some((x) => x.startsWith(w) || w.startsWith(x) && x.length >= 4)).length * 0.5;
      if (partial > 0 && partial >= need.length / 2 && !phraseOnly) nearby.push({ row, score: -partial });
    }
  }
  const order = (a, b) => (STATUS_RANK[a.row.status] - STATUS_RANK[b.row.status])
    || (a.score - b.score) || (a.row.sn - b.row.sn);
  // If some rows carry the whole phrase ("BAUCHI ROAD"), the rest only share a word.
  if (q.length > 1 && matches.some((m) => m.score < 1)) {
    for (let i = matches.length - 1; i >= 0; i -= 1) if (matches[i].score >= 1) matches.splice(i, 1);
  }
  matches.sort(order);
  nearby.sort((a, b) => (a.score - b.score) || order(a, b));
  return {
    query: q,
    matches: matches.slice(0, limit).map((m) => m.row),
    total: matches.length,
    nearby: nearby.slice(0, 5).map((m) => m.row),
  };
}

/** The same feeder can appear in the compensation table and the full list. */
export function sameFeeder(rows, row) {
  const name = words(row.feeder).join(' ');
  return rows.filter((r) => r !== row && r.order === row.order && words(r.feeder).join(' ') === name);
}
