import { words } from '../lib/words.js';

/** 索引只保留搜索必需字段；meaning_zh 截到 60 字，控制 JSON 体积。 */
const clip = (value, max = 60) => Array.from(String(value ?? '')).slice(0, max).join('');

export const GET = () =>
  new Response(
    JSON.stringify(
      words.map((word) => ({
        slug: word.slug,
        word: word.word,
        kana: word.kana,
        romaji: word.romaji,
        meaning_zh: clip(word.meaning_zh),
      }))
    ),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    }
  );
