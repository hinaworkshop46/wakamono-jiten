import rawWords from '../data/words.json';
import { CATEGORIES, getCategory, toCategorySlug } from './categories.js';
import { ERAS, eraRank, getEra, isEra } from './eras.js';
import { STATUSES, getStatus, isStatus } from './status.js';
import { KANA_ROWS, getKanaRow, rowForKana } from './kana.js';
import { TAGS, getTag, tagByName } from './tags.js';

/**
 * 旧 schema（era/status なし）でもビルドできるよう、first_seen と tags から
 * 暫定値を導出する。正式データには era/status を明示すること。
 */
function deriveEra(entry) {
  if (isEra(entry.era)) return entry.era;
  if ((entry.tags ?? []).includes('2026')) return '2026';

  const text = String(entry.first_seen ?? '');
  if (text.includes('2020年代')) return '2020s';
  if (text.includes('2010年代')) return '2010s';
  if (text.includes('2000年代')) return '2000s';
  if (text.includes('1990年代')) return '1990s';

  const year = text.match(/(?:19|20)\d{2}/)?.[0];
  if (year) {
    const value = Number(year);
    if (value >= 2026) return '2026';
    if (value >= 2020) return '2020s';
    if (value >= 2010) return '2010s';
    if (value >= 2000) return '2000s';
    if (value >= 1990) return '1990s';
  }
  return '2020s';
}

function deriveStatus(entry) {
  if (isStatus(entry.status)) return entry.status;
  const tags = entry.tags ?? [];
  if (tags.includes('死語')) return '死語';
  if (tags.includes('定番')) return '定番';
  return '旬';
}

/** 分類 slug・年代・status・五十音行を持つ正規化済みの語彙一覧（五十音順）。 */
export const words = rawWords
  .map((entry) => ({
    ...entry,
    era: deriveEra(entry),
    status: deriveStatus(entry),
    kanaRow: rowForKana(entry.kana),
    categorySlugs: [
      ...new Set((entry.categories ?? []).map(toCategorySlug).filter((slug) => slug !== null)),
    ],
  }))
  .sort((a, b) => a.kana.localeCompare(b.kana, 'ja'));

export const wordsBySlug = new Map(words.map((entry) => [entry.slug, entry]));

export function getWord(slug) {
  return wordsBySlug.get(slug) ?? null;
}

export function wordsByCategory(slug) {
  return words.filter((entry) => entry.categorySlugs.includes(slug));
}

export function wordsByEra(slug) {
  return words.filter((entry) => entry.era === slug);
}

export function wordsByKanaRow(slug) {
  return words.filter((entry) => entry.kanaRow === slug);
}

export function wordsByStatus(slug) {
  return words.filter((entry) => entry.status === slug);
}

export function wordsByTag(slug) {
  const tag = getTag(slug);
  if (!tag) return [];
  return words.filter((entry) => (entry.tags ?? []).includes(tag.name));
}

export function tagCounts() {
  const counts = {};
  for (const tag of TAGS) counts[tag.slug] = 0;
  for (const entry of words) {
    for (const name of entry.tags ?? []) {
      const tag = tagByName(name);
      if (tag && tag.slug in counts) counts[tag.slug] += 1;
    }
  }
  return counts;
}

export function categoryCounts() {
  const counts = {};
  for (const category of CATEGORIES) counts[category.slug] = 0;
  for (const entry of words) {
    for (const slug of entry.categorySlugs) {
      if (slug in counts) counts[slug] += 1;
    }
  }
  return counts;
}

export function eraCounts() {
  const counts = {};
  for (const era of ERAS) counts[era.slug] = 0;
  for (const entry of words) counts[entry.era] = (counts[entry.era] ?? 0) + 1;
  return counts;
}

export function statusCounts() {
  const counts = {};
  for (const status of STATUSES) counts[status.slug] = 0;
  for (const entry of words) counts[entry.status] = (counts[entry.status] ?? 0) + 1;
  return counts;
}

export function kanaRowCounts() {
  const counts = {};
  for (const row of KANA_ROWS) counts[row.slug] = 0;
  for (const entry of words) counts[entry.kanaRow] = (counts[entry.kanaRow] ?? 0) + 1;
  return counts;
}

/** 最新収録：年代の新しい順、同年代内は五十音順。 */
export function latestWords(limit = 12) {
  return [...words]
    .sort(
      (a, b) =>
        eraRank(b.era) - eraRank(a.era) || a.kana.localeCompare(b.kana, 'ja')
    )
    .slice(0, limit);
}

export function wordPath(slug) {
  return `/words/${slug}/`;
}

export function categoryPath(slug) {
  return `/c/${slug}/`;
}

/**
 * 同分類の語を 3〜6 件返す（related と自分自身は除外）。
 * 同分類が足りない場合は 0 件のこともある。
 */
export function sameCategoryWords(entry, limit = 6) {
  const exclude = new Set([entry.slug, ...(entry.related ?? [])]);
  return words
    .filter(
      (candidate) =>
        !exclude.has(candidate.slug) &&
        candidate.categorySlugs.some((slug) => entry.categorySlugs.includes(slug))
    )
    .slice(0, limit);
}

/** Prefer an edited gloss. Avoid repeating an untranslated headword or placeholder. */
export function shortDefinition(entry) {
  if (entry.short_definition_zh) return entry.short_definition_zh;
  const equivalent = entry.zh_equivalent?.trim();
  if (equivalent && equivalent !== entry.word && /\p{Unified_Ideograph}/u.test(equivalent)) {
    return equivalent;
  }
  return entry.meaning_zh.split(/(?<=。)/)[0].trim();
}

export function usageWarning(entry) {
  if (entry.usage_warning_zh) return entry.usage_warning_zh;
  if (entry.risk_note) return entry.risk_note;
  if (entry.risk_level === '失礼') return '容易冒犯对方，别用来称呼不熟的人。';
  if (entry.risk_level === '注意') return '使用时请留意对象和场合。';
  return '';
}

/** Stop at a complete Chinese sentence, never at punctuation inside quoted examples. */
export function truncateDescription(text, max = 100) {
  const meaning = String(text ?? '').trim();
  if (meaning.length <= max) return meaning;
  const sentences = meaning.match(/(?:「[^」]*」|“[^”]*”|[^。「“])+。/gu);
  if (!sentences || !meaning.startsWith(sentences[0])) return meaning;
  let summary = sentences[0];
  for (const sentence of sentences.slice(1)) {
    if (summary.length + sentence.length > max || !meaning.startsWith(summary + sentence)) break;
    summary += sentence;
  }
  return summary;
}

/** meta description 用：語 + 文末で切った meaning_zh。 */
export function metaDescription(entry) {
  return `「${entry.word}」${truncateDescription(entry.meaning_zh, 100)}`;
}

/** 語の分類オブジェクト（先頭 1 件）。 */
export function primaryCategory(entry) {
  return getCategory(entry.categorySlugs[0]) ?? CATEGORIES[0];
}

/** 語の年代オブジェクト。 */
export function primaryEra(entry) {
  return getEra(entry.era) ?? ERAS[ERAS.length - 1];
}

/** 語の status オブジェクト。 */
export function primaryStatus(entry) {
  return getStatus(entry.status);
}

/** 語の五十音行オブジェクト。 */
export function primaryKanaRow(entry) {
  return getKanaRow(entry.kanaRow);
}
