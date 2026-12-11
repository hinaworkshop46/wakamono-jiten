import { words, wordsByCategory, wordsByEra } from './words.js';

/**
 * 語詳細ページの「同分類 3 / 同年代 3 / 五十音前後 1+1」用。
 * すべて slug 昇順（五十音前後だけは kana 順）の決定的な近傍で、ランダム性はない。
 * 同分類・同年代は環状（末尾→先頭）に取るので、小さなグループでも必ず埋まる。
 */
const bySlug = (a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);

function neighborSequence(peers, entry, limit, exclude = []) {
  const excluded = new Set(exclude.map((candidate) => (typeof candidate === 'string' ? candidate : candidate.slug)));
  const pool = peers.filter(
    (candidate) => candidate.slug !== entry.slug && !excluded.has(candidate.slug)
  );
  if (pool.length === 0 || limit <= 0) return [];
  pool.sort(bySlug);

  // entry を slug 順に挿入したときの位置。
  let index = 0;
  while (index < pool.length && pool[index].slug < entry.slug) index += 1;

  const picked = [];
  const seen = new Set();
  const want = Math.min(limit, pool.length);
  const total = pool.length;

  for (let step = 0; picked.length < want && step <= total * 2; step += 1) {
    const candidates = [
      (index + step) % total,
      (index - 1 - step + total * 2) % total,
    ];
    for (const position of candidates) {
      if (picked.length >= want) break;
      const candidate = pool[position];
      if (!candidate || seen.has(candidate.slug)) continue;
      seen.add(candidate.slug);
      picked.push(candidate);
    }
  }
  return picked;
}

/** 同分類（複数分類を持つ語は和集合）の slug 順近傍。 */
export function categoryNeighbors(entry, limit = 3, exclude = []) {
  const slugs = entry.categorySlugs ?? [];
  if (slugs.length === 0) return [];
  const seen = new Set();
  const pool = [];
  for (const slug of slugs) {
    for (const candidate of wordsByCategory(slug)) {
      if (candidate.slug === entry.slug || seen.has(candidate.slug)) continue;
      seen.add(candidate.slug);
      pool.push(candidate);
    }
  }
  return neighborSequence(pool, entry, limit, exclude);
}

/** 同年代の slug 順近傍。exclude で他ブロックと重複しない語を優先する。 */
export function eraNeighbors(entry, limit = 3, exclude = []) {
  return neighborSequence(wordsByEra(entry.era), entry, limit, exclude);
}

/** 五十音順（サイトの並び）で前後 1 件ずつ。 */
export function kanaNeighbors(entry) {
  const index = words.findIndex((candidate) => candidate.slug === entry.slug);
  if (index === -1 || words.length < 2) return { previous: null, next: null };
  const previous = words[(index - 1 + words.length) % words.length];
  const next = words[(index + 1) % words.length];
  return {
    previous: previous.slug === entry.slug ? null : previous,
    next: next.slug === entry.slug ? null : next,
  };
}

export function wordNeighbors(entry) {
  const { previous, next } = kanaNeighbors(entry);
  const category = categoryNeighbors(entry, 3);
  // 同年代は同カテゴリと重複しない語を優先し、3 件に満たない小グループだけ重複を許す。
  let era = eraNeighbors(entry, 3, category);
  if (era.length < 3) {
    const picked = new Set(era.map((word) => word.slug));
    const fill = eraNeighbors(entry, 3).filter((word) => !picked.has(word.slug));
    era = [...era, ...fill].slice(0, 3);
  }
  return { category, era, previous, next };
}
