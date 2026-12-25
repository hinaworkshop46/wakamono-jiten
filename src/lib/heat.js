import { eraRank } from './eras.js';
import { words, wordsBySlug } from './words.js';
import trends from '../data/trends.json';
import { HEAT_MAX, rankTrends } from './trends.js';

// Only the popular list uses heat.json.
const heatModules = import.meta.glob('../data/heat.json', {
  eager: true,
  import: 'default',
});

export { HEAT_MAX };

export const HEAT_PATH = '/hot/';


/** fallback: 定番の語を年代の新しい順に。 */
export function fallbackPopular(limit = HEAT_MAX) {
  return [...words]
    .filter((word) => word.status === '定番')
    .sort(
      (a, b) =>
        eraRank(b.era) - eraRank(a.era) || a.kana.localeCompare(b.kana, 'ja')
    )
    .slice(0, limit);
}

function readHeatFile(warnings) {
  const data = Object.values(heatModules)[0];
  if (data === undefined) {
    warnings.push('src/data/heat.json 不存在，使用 fallback 榜单。');
    return null;
  }
  return data;
}

function resolveList(rawSlugs, fallback, label, warnings) {
  if (!Array.isArray(rawSlugs) || rawSlugs.length === 0) {
    warnings.push(`${label} 缺失或为空，使用 fallback。`);
    return { entries: fallback(), source: 'fallback' };
  }

  const entries = [];
  const seen = new Set();
  for (const value of rawSlugs) {
    if (typeof value !== 'string' || value.trim() === '') {
      warnings.push(`${label}: 忽略非字符串 slug。`);
      continue;
    }
    const slug = value.trim();
    if (seen.has(slug)) {
      warnings.push(`${label}: 重复 slug「${slug}」，已跳过。`);
      continue;
    }
    const word = wordsBySlug.get(slug);
    if (!word) {
      warnings.push(`${label}: slug「${slug}」不在 words.json 中，已跳过。`);
      continue;
    }
    seen.add(slug);
    entries.push(word);
    if (entries.length >= HEAT_MAX) break;
  }

  if (entries.length === 0) {
    warnings.push(`${label}: 没有有效 slug，使用 fallback。`);
    return { entries: fallback(), source: 'fallback' };
  }
  return { entries, source: 'file' };
}

const warnings = [];
const data = readHeatFile(warnings);
const latest = rankTrends(trends, wordsBySlug, HEAT_MAX);
const popular = resolveList(data?.popular, fallbackPopular, 'popular', warnings);
const source = popular.source;

export const heat = {
  updated:
    source === 'file' && typeof data?.updated === 'string' && data.updated.trim() !== ''
      ? data.updated.trim()
      : null,
  latest,
  popular: popular.entries,
  source,
  isFallback: source !== 'file',
  warnings,
};

if (warnings.length > 0) {
  console.warn(`[heat] ${warnings.join(' / ')}`);
}
