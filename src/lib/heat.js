import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { eraRank } from './eras.js';
import { BUILD_DATE } from './site.js';
import { words, wordsBySlug } from './words.js';

/**
 * 首页・/hot/ 用のヒートランキング。
 *
 * データは src/data/heat.json（編集部が更新）。ファイルが無い、または
 * latest / popular が空のときは words.json から機械的に fallback を組む。
 *   - latest  : era が 2026 / 2020s の語を first_seen の新しい順に 20 件
 *   - popular : status が「定番」の語を era の新しい順に 20 件
 */

const HEAT_FILE = fileURLToPath(new URL('../data/heat.json', import.meta.url));

export const HEAT_MAX = 20;

export const HEAT_PATH = '/hot/';

export const HEAT_METHOD_FALLBACK =
  '编辑热度：综合小红书讨论样本、日本年度榜单与词龄，非搜索量';

export const HEAT_UPDATED_FALLBACK = BUILD_DATE;

/** first_seen（「2025年頃」「2010年代後半」など）を比較用の年号に落とす。 */
export function firstSeenYear(value) {
  const text = String(value ?? '');
  const year = text.match(/(?:19|20)\d{2}/)?.[0];
  if (year) return Number(year);
  if (text.includes('2020年代')) return 2020;
  if (text.includes('2010年代')) return 2015;
  if (text.includes('2000年代')) return 2005;
  if (text.includes('1990年代')) return 1995;
  return 0;
}

/** fallback: 新しい年代の語を first_seen の新しい順に。 */
export function fallbackLatest(limit = HEAT_MAX) {
  return [...words]
    .filter((word) => word.era === '2026' || word.era === '2020s')
    .sort(
      (a, b) =>
        firstSeenYear(b.first_seen) - firstSeenYear(a.first_seen) ||
        a.kana.localeCompare(b.kana, 'ja')
    )
    .slice(0, limit);
}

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
  if (!existsSync(HEAT_FILE)) {
    warnings.push('src/data/heat.json 不存在，使用 fallback 榜单。');
    return null;
  }
  try {
    return JSON.parse(readFileSync(HEAT_FILE, 'utf8'));
  } catch (error) {
    warnings.push(`src/data/heat.json 读取失败（${error.message}），使用 fallback 榜单。`);
    return null;
  }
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
const latest = resolveList(data?.latest, fallbackLatest, 'latest', warnings);
const popular = resolveList(data?.popular, fallbackPopular, 'popular', warnings);

const source =
  latest.source === 'file' && popular.source === 'file'
    ? 'file'
    : latest.source === 'fallback' && popular.source === 'fallback'
      ? 'fallback'
      : 'mixed';

export const heat = {
  updated:
    typeof data?.updated === 'string' && data.updated.trim() !== ''
      ? data.updated.trim()
      : HEAT_UPDATED_FALLBACK,
  method:
    typeof data?.method === 'string' && data.method.trim() !== ''
      ? data.method.trim()
      : HEAT_METHOD_FALLBACK,
  latest: latest.entries,
  popular: popular.entries,
  source,
  isFallback: source !== 'file',
  warnings,
};

if (warnings.length > 0) {
  console.warn(`[heat] ${warnings.join(' / ')}`);
}
