import rawWords from '../data/words.json';
import { CATEGORIES, getCategory, toCategorySlug } from './categories.js';

/** 分類 slug を配列で持つ正規化済みの語彙一覧（五十音順）。 */
export const words = rawWords
  .map((entry) => ({
    ...entry,
    categorySlugs: [
      ...new Set((entry.categories ?? []).map(toCategorySlug).filter((slug) => slug !== null)),
    ],
  }))
  .sort((a, b) => a.kana.localeCompare(b.kana, 'ja'));

export const wordsBySlug = new Map(words.map((entry) => [entry.slug, entry]));

export function getWord(slug) {
  return wordsBySlug.get(slug) ?? null;
}

export function isNew2026(entry) {
  return Array.isArray(entry.tags) && entry.tags.includes('2026');
}

export function words2026() {
  return words.filter(isNew2026);
}

export function wordsByCategory(slug) {
  return words.filter((entry) => entry.categorySlugs.includes(slug));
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

export function wordPath(slug) {
  return `/words/${slug}/`;
}

export function categoryPath(slug) {
  return `/c/${slug}/`;
}

export function relatedWords(entry) {
  return (entry.related ?? []).map(getWord).filter(Boolean);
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

/** meaning_zh の最初の 1 文を短い定義として使う。 */
export function shortDefinition(meaningZh) {
  const first = String(meaningZh).split(/(?<=。)/)[0] ?? String(meaningZh);
  return first.trim();
}

/** meta description 用：meaning_zh の先頭 80 文字 + 語。 */
export function metaDescription(entry) {
  const chars = Array.from(entry.meaning_zh);
  const head = chars.slice(0, 80).join('');
  return `「${entry.word}」${head}`;
}

/** 語の分類オブジェクト（先頭 1 件）。 */
export function primaryCategory(entry) {
  return getCategory(entry.categorySlugs[0]) ?? CATEGORIES[0];
}
