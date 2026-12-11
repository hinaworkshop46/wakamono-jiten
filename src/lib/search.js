import { KANA_ROWS, getKanaRow, rowForKana, toHiragana } from './kana.js';

/**
 * 検索インデックスの分割規則。
 *
 * 総当たり 1 ファイル（4,000 語で 600KB 超）を避けるため、語の「先頭文字」で
 * 9 個のシャードに分ける（五十音行 8 + 拉丁/その他 1）。入力の先頭文字から
 * 対応シャードだけを遅延ロードし、判定できない入力（漢字・中国語など）や
 * シャード内で 0 件だった場合は全量インデックス（all）にフォールバックする。
 *
 * 分割はビルド時に固定される。語は必ず 1 つのシャードだけに入る。
 */
const ROW_TO_SHARD = new Map();

export const SEARCH_SHARDS = [
  { key: 'a', label: 'あ行', rows: ['a'] },
  { key: 'ka', label: 'か行', rows: ['ka'] },
  { key: 'sa', label: 'さ行', rows: ['sa'] },
  { key: 'ta', label: 'た行', rows: ['ta'] },
  { key: 'na', label: 'な行', rows: ['na'] },
  { key: 'ha', label: 'は行', rows: ['ha'] },
  { key: 'ma', label: 'ま行', rows: ['ma'] },
  { key: 'ya-ra-wa', label: 'や・ら・わ行', rows: ['ya', 'ra', 'wa'] },
  { key: 'latin-other', label: '拉丁 / その他', rows: ['other'], latin: true },
].map((shard) => {
  for (const row of shard.rows) ROW_TO_SHARD.set(row, shard.key);
  const chars = shard.rows
    .map((row) => getKanaRow(row)?.chars ?? '')
    .join('');
  return { ...shard, chars };
});

export const SEARCH_SHARD_KEYS = SEARCH_SHARDS.map((shard) => shard.key);

const LATIN_SHARD = 'latin-other';

/** 語をどのシャードに入れるか。拉丁表記の語と判定不能な語は latin-other。 */
export function shardKeyForWord(word) {
  if (/^[a-z0-9]/i.test(String(word.word ?? ''))) return LATIN_SHARD;
  const row = word.kanaRow ?? rowForKana(word.kana);
  return ROW_TO_SHARD.get(row) ?? LATIN_SHARD;
}

/** 入力の先頭文字からシャードを引く（フロント側 manifest と同じ規則）。 */
export function shardKeyForChar(char) {
  const first = Array.from(toHiragana(String(char ?? '')))[0];
  if (!first) return null;
  const row = KANA_ROWS.find((candidate) => candidate.chars.includes(first));
  return row ? ROW_TO_SHARD.get(row.slug) ?? null : null;
}

/** インデックスに載せる最小フィールド。meaning_zh は 60 字で切る。 */
const clip = (value, max = 60) => Array.from(String(value ?? '')).slice(0, max).join('');

export function toSearchEntry(word) {
  return {
    slug: word.slug,
    word: word.word,
    kana: word.kana,
    romaji: word.romaji,
    meaning_zh: clip(word.meaning_zh),
  };
}
