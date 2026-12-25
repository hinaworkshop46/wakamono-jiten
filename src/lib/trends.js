export const HEAT_MAX = 20;

// Bounds are sorting keys only. Never display the lower bound as an observed date.
export function parsePeriod(value) {
  if (typeof value !== 'string') return null;
  const match = /^((?:19|20)\d{2})(?:-(0[1-9]|1[0-2]|Q[1-4]|H[12]|spring|summer|autumn|winter))?$/.exec(value);
  if (!match) return null;
  const [, year, part] = match;
  if (!part) return { year, start: 1, span: 12 };
  // Meteorological seasons in Japan. Winter is named for the year it starts.
  const season = ['spring', 'summer', 'autumn', 'winter'].indexOf(part);
  if (season >= 0) {
    return { year, start: 3 * (season + 1), span: 3 };
  }
  const n = Number(part.slice(1));
  if (part.startsWith('H')) {
    return { year, start: n === 1 ? 1 : 7, span: 6 };
  }
  if (part.startsWith('Q')) {
    return { year, start: 3 * n - 2, span: 3 };
  }
  return { year, start: Number(part), span: 1 };
}

export function rankTrends({ waves, sources }, wordsBySlug, limit, now = new Date()) {
  const currentMonth = now.getUTCFullYear() * 12 + now.getUTCMonth() + 1;
  const rows = [];
  for (const wave of waves) {
    const period = parsePeriod(wave?.period);
    const word = wordsBySlug.get(wave?.slug);
    if (!period || period.year * 12 + period.start > currentMonth || !word ||
        typeof wave.basis !== 'string' || !wave.basis.trim() || !Array.isArray(wave.sources) ||
        !wave.sources.length || !wave.sources.every(id => sources[id]?.url && (sources[id].published || sources[id].updated))) continue;
    rows.push({ word, period, revival: wave.revival === true });
  }
  rows.sort((a, b) =>
    b.period.year - a.period.year || b.period.start - a.period.start ||
    a.period.span - b.period.span || a.word.slug.localeCompare(b.word.slug, 'en') ||
    Number(b.revival) - Number(a.revival)
  );
  const latest = new Map();
  for (const { word, revival } of rows) {
    if (!latest.has(word.slug)) {
      latest.set(word.slug, { ...word, revival });
    }
  }
  return [...latest.values()].slice(0, limit);
}
