import { SEARCH_SHARDS, shardKeyForWord } from '../../lib/search.js';
import { words } from '../../lib/words.js';

/**
 * 検索シャードの manifest。
 * フロントはまずこれだけを読み、入力の先頭文字から必要なシャードを決める。
 * file は base 無しの相対名。フロント側で withBase 相当の prefix を付ける。
 */
export const GET = () => {
  const shards = SEARCH_SHARDS.map(({ key, label, chars, latin }) => ({
    key,
    label,
    chars,
    file: `${key}.json`,
    count: words.filter((word) => shardKeyForWord(word) === key).length,
    ...(latin ? { latin: true } : {}),
  }));

  const body = {
    version: 1,
    total: words.length,
    shards,
    full: { key: 'all', label: '全量', file: 'all.json', count: words.length },
  };

  return new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
