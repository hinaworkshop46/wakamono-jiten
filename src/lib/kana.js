/**
 * 五十音行（kana row）。kana の先頭文字から導出する。
 * URL は /kana/<slug>/。並び順はこの配列順。
 */
export const KANA_ROWS = [
  { slug: 'a', label: 'あ行', chars: 'あいうえおぁぃぅぇぉゔ' },
  { slug: 'ka', label: 'か行', chars: 'かきくけこがぎぐげご' },
  { slug: 'sa', label: 'さ行', chars: 'さしすせそざじずぜぞ' },
  { slug: 'ta', label: 'た行', chars: 'たちつてとだぢづでどっ' },
  { slug: 'na', label: 'な行', chars: 'なにぬねの' },
  { slug: 'ha', label: 'は行', chars: 'はひふへほばびぶべぼぱぴぷぺぽ' },
  { slug: 'ma', label: 'ま行', chars: 'まみむめも' },
  { slug: 'ya', label: 'や行', chars: 'やゆよゃゅょ' },
  { slug: 'ra', label: 'ら行', chars: 'らりるれろ' },
  { slug: 'wa', label: 'わ行', chars: 'わをんゎゐゑ' },
  { slug: 'other', label: 'その他', chars: '' },
];

const ROW_BY_SLUG = new Map(KANA_ROWS.map((row) => [row.slug, row]));
const ROW_BY_CHAR = new Map();
for (const row of KANA_ROWS) {
  for (const char of row.chars) ROW_BY_CHAR.set(char, row.slug);
}

/** カタカナをひらがなに寄せる（ァ〜ヶ → ぁ〜ゖ）。 */
export function toHiragana(value) {
  return String(value ?? '').replace(/[\u30a1-\u30f6]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60)
  );
}

/** kana の先頭文字から行 slug を返す。判定できなければ 'other'。 */
export function rowForKana(kana) {
  const first = Array.from(toHiragana(kana).trim())[0];
  return ROW_BY_CHAR.get(first) ?? 'other';
}

export function getKanaRow(slug) {
  return ROW_BY_SLUG.get(slug) ?? ROW_BY_SLUG.get('other');
}

export function isKanaRow(value) {
  return ROW_BY_SLUG.has(value);
}

export function kanaPath(slug) {
  return `/kana/${slug}/`;
}
