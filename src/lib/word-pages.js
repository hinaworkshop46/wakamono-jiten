import { KANA_ROWS, getKanaRow } from './kana.js';
import { PAGE_SIZE, pageRange, paginate, pagerPath } from './pagination.js';
import { words } from './words.js';

/**
 * /words/ の全量一覧ページ（五十音順・100 語/ページ）。
 * ページ 1 は /words/、2 ページ目以降は /words/page/<n>/。
 */
export const WORD_PAGE_SIZE = PAGE_SIZE;
export const wordPages = paginate(words);
export const wordPageTotal = wordPages.length;

/** 五十音行ごとの全件とページ数（行内索引・/kana/ ページ用）。 */
export const wordRows = KANA_ROWS.map((row) => {
  const entries = words.filter((word) => word.kanaRow === row.slug);
  return {
    row,
    entries,
    pages: entries.length > 0 ? Math.ceil(entries.length / PAGE_SIZE) : 0,
  };
});

const rowFirstIndex = new Map();
words.forEach((word, index) => {
  if (!rowFirstIndex.has(word.kanaRow)) rowFirstIndex.set(word.kanaRow, index);
});

/** 1 ページ分の語を五十音行ごとのセクションに分ける（行の途中から始まるページは continued）。 */
export function groupPageEntries(entries, page) {
  const pageStart = (page - 1) * PAGE_SIZE;
  const groups = [];
  for (const word of entries) {
    const last = groups.at(-1);
    if (last && last.row.slug === word.kanaRow) {
      last.entries.push(word);
    } else {
      groups.push({
        row: getKanaRow(word.kanaRow),
        entries: [word],
        continued: (rowFirstIndex.get(word.kanaRow) ?? 0) < pageStart,
      });
    }
  }
  return groups;
}

/** 「あ行〜か行」のような、そのページが跨る行のラベル。 */
export function groupRangeLabel(groups) {
  const labels = groups.map((group) => group.row.label);
  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  return `${labels[0]}〜${labels[labels.length - 1]}`;
}

export function wordPagePath(page) {
  return pagerPath('/words/', page);
}

export function wordPageMeta(page) {
  return {
    ...pageRange(page, words.length),
    totalPages: wordPageTotal,
    total: words.length,
  };
}
