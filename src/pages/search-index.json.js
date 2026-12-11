import { words } from '../lib/words.js';

export const GET = () =>
  new Response(
    JSON.stringify(
      words.map((word) => ({
        slug: word.slug,
        word: word.word,
        kana: word.kana,
        romaji: word.romaji,
        meaning_zh: word.meaning_zh,
        zh_equivalent: word.zh_equivalent,
      }))
    ),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    }
  );
