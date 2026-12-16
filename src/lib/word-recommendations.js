import audit from '../../scripts/template-audit.json';
import { words } from './words.js';

// Keep pilot pages out of both ends of the graph.
const frozen = new Set([
  'kasuhara', 'dousetsu', 'sukuiizu', 'resuba', 'dodopagaki',
  'dopagaki', 'chikuri', 'tarekomi', 'rasuichi',
]);
// These pages already have hand-written links in the definition.
const withInlineLinks = new Set(['oshi', 'oshikatsu', 'kusa', 'kusafukahi']);

const byName = new Map();
for (const entry of words) {
  byName.set(entry.word, byName.has(entry.word) ? null : entry);
}

function mentions(entry) {
  const fields = [entry.meaning_zh, entry.meaning_ja];
  if (!audit.bySlug[entry.slug]?.hiddenNuance) fields.push(entry.nuance);
  const matches = new Set();
  if (fields.some(text => /完全无关|まったく違う意味/.test(text))) return matches;
  for (const field of fields) {
    for (const [, name] of (field ?? '').matchAll(/「([^「」]+)」/gu)) {
      const target = byName.get(name);
      if (target && target !== entry) matches.add(target);
    }
  }
  return matches;
}

const citations = new Map(words.map(entry => [entry, mentions(entry)]));
const names = new Intl.Collator('ja', { sensitivity: 'base' });
const candidates = new Map(words.map(entry => [entry.slug, new Set()]));

function sharesStem(a, b) {
  const chars = Array.from(a.word);
  return chars.some((c, i) => i > 0 && b.word.includes(chars[i - 1] + c));
}

// A one-way quotation needs independent support. Short names in particular
// can have a different sense in the dictionary than in the quoted phrase.
for (const [source, targets] of citations) {
  for (const target of targets) {
    if ([source, target].some(w => frozen.has(w.slug) || w.risk_level === '失礼')) continue;
    if (!citations.get(target).has(source)) {
      if (Array.from(target.word).length < 3 || !sharesStem(source, target)) continue;
      if (!source.categories.some(category => target.categories.includes(category))) continue;
    }
    candidates.get(source.slug).add(target);
    candidates.get(target.slug).add(source);
  }
}

export function recommendations(entry, { previous, next }) {
  if (withInlineLinks.has(entry.slug)) return [];
  const selected = [];
  for (const target of candidates.get(entry.slug)) {
    if (target.slug === previous?.slug || target.slug === next?.slug) continue;
    if (selected.some(w => names.compare(w.word, target.word) === 0)) continue;
    selected.push(target);
    if (selected.length === 3) break;
  }
  return selected;
}
