import { KANA_ROWS } from './kana.js';
import { words } from './words.js';

const rowOrder = new Map(KANA_ROWS.map((row, index) => [row.slug, index]));

const sortedWords = [...words].sort((a, b) => {
  const rowA = rowOrder.get(a.kanaRow) ?? KANA_ROWS.length;
  const rowB = rowOrder.get(b.kanaRow) ?? KANA_ROWS.length;
  if (rowA !== rowB) return rowA - rowB;
  const kanaOrder = String(a.kana ?? '').localeCompare(String(b.kana ?? ''), 'ja');
  if (kanaOrder !== 0) return kanaOrder;
  return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
});

/** 同じ五十音行の中だけで、五十音順の前後 1 件を返す。 */
export function kanaNeighbors(entry) {
  const peers = sortedWords.filter((candidate) => candidate.kanaRow === entry.kanaRow);
  const index = peers.findIndex((candidate) => candidate.slug === entry.slug);
  if (index === -1) return { previous: null, next: null };
  return {
    previous: peers[index - 1] ?? null,
    next: peers[index + 1] ?? null,
  };
}
