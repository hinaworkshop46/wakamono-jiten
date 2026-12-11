#!/usr/bin/env node
/**
 * 全库重算 related：
 *  - 同 categories ∩ 共享 ≥2 个语义 tags，或
 *  - 同 era + 同 categories
 * 每词 2–3 条；目标被关联次数 ≤ 50；输出分布报告。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA = resolve(ROOT, 'src/data/words.json');
const OUT = resolve(__dirname, 'related-report.json');
const MAX_TARGET = 50;
const MIN_PER_WORD = 2;
const MAX_PER_WORD = 3;

const words = JSON.parse(readFileSync(DATA, 'utf8'));
const bySlug = new Map(words.map((word) => [word.slug, word]));
const tags = new Map(words.map((word) => [word.slug, new Set(word.tags ?? [])]));
const cats = new Map(words.map((word) => [word.slug, new Set(word.categories ?? [])]));

function sharedCount(a, b) {
  let n = 0;
  for (const value of a) if (b.has(value)) n += 1;
  return n;
}

const candidates = new Map();
const sourceCounts = { semantic: 0, era: 0, category: 0, any: 0 };
for (const word of words) {
  const ownTags = tags.get(word.slug);
  const ownCats = cats.get(word.slug);
  const scored = [];
  for (const other of words) {
    if (other.slug === word.slug) continue;
    const otherCats = cats.get(other.slug);
    const catOverlap = sharedCount(ownCats, otherCats);
    if (catOverlap === 0) continue;
    const tagOverlap = sharedCount(ownTags, tags.get(other.slug));
    const sameEra = other.era === word.era;
    const sameStatus = other.status === word.status;
    const samePos = other.pos === word.pos;
    if (tagOverlap >= 2) {
      scored.push({ slug: other.slug, score: 1000 + tagOverlap * 100 + catOverlap * 10 + (sameEra ? 3 : 0) + (sameStatus ? 2 : 0) + (samePos ? 1 : 0), kind: 'semantic' });
    } else if (sameEra) {
      scored.push({ slug: other.slug, score: 500 + catOverlap * 10 + tagOverlap * 50 + (sameStatus ? 5 : 0) + (samePos ? 2 : 0), kind: 'era' });
    } else {
      scored.push({ slug: other.slug, score: 100 + catOverlap * 10 + tagOverlap * 50, kind: 'category' });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
  candidates.set(word.slug, scored);
}
// 先处理候选少的词，避免被抢光
function hash(value) {
  let h = 2166136261;
  for (const char of value) h = Math.imul(h ^ char.codePointAt(0), 16777619);
  return h >>> 0;
}
const order = [...words].sort((a, b) => (candidates.get(a.slug)?.length ?? 0) - (candidates.get(b.slug)?.length ?? 0) || hash(a.slug) - hash(b.slug));
const indegree = new Map(words.map((word) => [word.slug, 0]));
const related = new Map(words.map((word) => [word.slug, []]));
const pickedKind = { semantic: 0, era: 0, category: 0, any: 0 };

function tryPick(word, candidate) {
  const list = related.get(word.slug);
  if (list.length >= MAX_PER_WORD) return false;
  if (list.includes(candidate.slug)) return false;
  if (indegree.get(candidate.slug) >= MAX_TARGET) return false;
  list.push(candidate.slug);
  indegree.set(candidate.slug, indegree.get(candidate.slug) + 1);
  pickedKind[candidate.kind ?? 'any'] += 1;
  return true;
}

for (const word of order) {
  const list = candidates.get(word.slug) ?? [];
  const ranked = list
    .map((candidate) => ({ ...candidate, dynamic: candidate.score - (indegree.get(candidate.slug) ?? 0) * 8 }))
    .sort((a, b) => b.dynamic - a.dynamic || a.slug.localeCompare(b.slug));
  for (const candidate of ranked) {
    if (related.get(word.slug).length >= MAX_PER_WORD) break;
    if (related.get(word.slug).length >= MIN_PER_WORD && candidate.score < 100) break;
    tryPick(word, candidate);
  }
}

// 兜底：仍不足 2 条，放宽到同 categories 任意词（仍守 50 cap）
for (const word of order) {
  if (related.get(word.slug).length >= MIN_PER_WORD) continue;
  const ownCats = cats.get(word.slug);
  const fallback = words
    .filter((other) => other.slug !== word.slug && sharedCount(ownCats, cats.get(other.slug)) > 0)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  for (const other of fallback) {
    if (related.get(word.slug).length >= MAX_PER_WORD) break;
    tryPick(word, { slug: other.slug, kind: 'any' });
  }
}

const top = [...indegree.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const maxIndegree = top[0]?.[1] ?? 0;
const byWord = {};
for (const word of words) {
  const n = related.get(word.slug).length;
  byWord[n] = (byWord[n] ?? 0) + 1;
  word.related = related.get(word.slug);
}
writeFileSync(DATA, `${JSON.stringify(words, null, 2)}\n`);
writeFileSync(
  OUT,
  `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    totalWords: words.length,
    totalEdges: top.reduce((sum, [, n]) => sum + n, 0),
    maxIndegree,
    maxTarget: top[0]?.[0] ?? null,
    topTargets: top.slice(0, 20).map(([slug, count]) => ({ slug, count })),
    byWordCount: byWord,
    pickedKind,
    cap: MAX_TARGET,
  }, null, 2)}\n`
);
console.log(`related: ${words.length} words / ${top.reduce((s, [, n]) => s + n, 0)} edges / max ${maxIndegree} (${top[0]?.[0]})`);
console.log('per-word', byWord);
if (maxIndegree > MAX_TARGET) {
  console.error(`× max indegree ${maxIndegree} > ${MAX_TARGET}`);
  process.exit(1);
}
