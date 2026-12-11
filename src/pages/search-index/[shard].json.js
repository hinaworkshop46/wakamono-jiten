import { SEARCH_SHARD_KEYS, shardKeyForWord, toSearchEntry } from '../../lib/search.js';
import { words } from '../../lib/words.js';

/**
 * /search-index/<shard>.json と /search-index/all.json。
 * 各語はどれか 1 シャードだけに入り、all は全量のフォールバック。
 */
export function getStaticPaths() {
  return [...SEARCH_SHARD_KEYS, 'all'].map((key) => ({ params: { shard: key } }));
}

export const GET = ({ params }) => {
  const key = params.shard;
  const entries = key === 'all' ? words : words.filter((word) => shardKeyForWord(word) === key);

  return new Response(JSON.stringify(entries.map(toSearchEntry)), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
