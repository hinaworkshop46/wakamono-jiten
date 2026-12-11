#!/usr/bin/env node
/**
 * 新しい語彙バッチを src/data/words.json にマージする。
 *
 * - canonical key（scripts/normalize.mjs）で重複判定
 * - 重複時は「フィールドがより埋まっている方」を残す
 * - 残した側に無いフィールドは、もう一方から補完する
 * - 既存 slug は URL を壊さないため常に保持する
 * - 衝突は JSON に記録する（既定: scripts/merge-conflicts.json）
 *
 * 使い方:
 *   node scripts/merge.mjs scripts/batches/wave3-zokugo.json --dry-run
 *   node scripts/merge.mjs scripts/batches/wave3-zokugo.json
 *   node scripts/merge.mjs --batch a.json --batch b.json
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalKey, toHiragana } from './normalize.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const DEFAULT_DATA = resolve(ROOT, 'src/data/words.json');
const DEFAULT_CONFLICTS = resolve(__dirname, 'merge-conflicts.json');

const SCALAR_FIELDS = [
  'slug',
  'word',
  'kana',
  'romaji',
  'pos',
  'meaning_zh',
  'meaning_ja',
  'zh_equivalent',
  'nuance',
  'first_seen',
  'era',
  'status',
  'sourceUrl',
  'eraConfidence',
];
const ARRAY_FIELDS = ['categories', 'examples', 'sources', 'related', 'tags'];

const WEIGHTS = {
  word: 1,
  kana: 2,
  romaji: 1,
  pos: 1,
  meaning_zh: 4,
  meaning_ja: 3,
  zh_equivalent: 1,
  nuance: 2,
  first_seen: 1,
  era: 1,
  status: 1,
  sourceUrl: 2,
  categories: 1,
  examples: 2,
  sources: 2,
  related: 1,
  tags: 1,
};

function parseArgs(argv) {
  const options = {
    data: DEFAULT_DATA,
    conflicts: DEFAULT_CONFLICTS,
    batches: [],
    dryRun: false,
    quiet: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--quiet') options.quiet = true;
    else if (arg === '--data') options.data = resolve(argv[++i]);
    else if (arg === '--conflicts') options.conflicts = resolve(argv[++i]);
    else if (arg === '--batch') options.batches.push(resolve(argv[++i]));
    else if (arg.startsWith('--')) throw new Error(`未知のオプション: ${arg}`);
    else options.batches.push(resolve(arg));
  }
  if (options.batches.length === 0) {
    throw new Error('バッチ JSON を 1 つ以上指定してください');
  }
  return options;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function isFilled(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/** フィールドの充実度。examples / sources は中身の長さも少し加点する。 */
export function completeness(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  let score = 0;
  for (const [field, weight] of Object.entries(WEIGHTS)) {
    if (!isFilled(entry[field])) continue;
    score += weight;
    if (field === 'examples' && Array.isArray(entry.examples)) {
      score += Math.min(entry.examples.length, 3);
    }
    if (field === 'sources' && Array.isArray(entry.sources)) {
      score += Math.min(entry.sources.length, 2);
    }
    if (field === 'meaning_zh') {
      score += Math.min(Math.floor(String(entry.meaning_zh).length / 40), 3);
    }
  }
  return score;
}

/** 既存 slug を守りつつ、欠けているフィールドだけ補完する。 */
function pickRicher(existing, incoming) {
  const existingScore = completeness(existing);
  const incomingScore = completeness(incoming);
  const incomingWins = incomingScore > existingScore;
  const base = incomingWins ? { ...incoming } : { ...existing };
  const other = incomingWins ? existing : incoming;

  // slug は既存 URL を優先。既存が無い場合だけ incoming の slug。
  base.slug = existing.slug || incoming.slug;

  for (const field of [...SCALAR_FIELDS, ...ARRAY_FIELDS]) {
    if (field === 'slug') continue;
    if (!isFilled(base[field]) && isFilled(other[field])) {
      base[field] = other[field];
    }
  }

  // 配列は和集合（related / tags / categories）。examples は richer 側を採用。
  for (const field of ['categories', 'related', 'tags']) {
    const merged = [...new Set([...(existing[field] ?? []), ...(incoming[field] ?? [])])];
    if (merged.length > 0) base[field] = merged;
  }
  // sources は URL で和集合。
  const sources = new Map();
  for (const source of [...(existing.sources ?? []), ...(incoming.sources ?? [])]) {
    if (source && typeof source === 'object' && source.url) sources.set(source.url, source);
  }
  if (sources.size > 0) base.sources = [...sources.values()];

  return {
    entry: base,
    incomingWins,
    existingScore,
    incomingScore,
  };
}

function uniqueSlug(candidate, usedSlugs, currentSlug) {
  let slug = String(candidate ?? '').trim();
  if (!slug) slug = 'word';
  if (currentSlug && slug === currentSlug) return slug;
  if (!usedSlugs.has(slug)) return slug;
  let index = 2;
  while (usedSlugs.has(`${slug}-${index}`)) index += 1;
  return `${slug}-${index}`;
}

function indexExisting(data) {
  const byWord = new Map();
  const byReading = new Map();
  for (const entry of data) {
    const wordKey = canonicalKey(entry.word);
    const readingKey = canonicalKey(entry.kana || entry.reading);
    if (wordKey) byWord.set(wordKey, entry);
    if (readingKey) {
      if (!byReading.has(readingKey)) byReading.set(readingKey, []);
      byReading.get(readingKey).push(entry);
    }
  }
  return { byWord, byReading };
}

function findMatch(entry, index) {
  const wordKey = canonicalKey(entry.word);
  if (wordKey && index.byWord.has(wordKey)) {
    return { entry: index.byWord.get(wordKey), reason: 'word+canonical' };
  }
  // 読みだけで同一語とはみなさない。ニキ（アニキ）と二季、ウソ電と嘘電のように
  // 同じ読みでも別語があり、読み一致でまとめると語を落とすため。
  // 表記ゆれは build 側の selection で word / kana 両方を見て除外している。
  return null;
}

function isKanaOnly(value) {
  return /^[\u3041-\u3096\u30a1-\u30f6ーｰ・･\s]+$/u.test(String(value ?? ''));
}

/** どちらかがかなのみ、または同じ読みを共有する表記差なら同一語とみなす。 */
function sameScriptFamily(a, b) {
  if (isKanaOnly(a) || isKanaOnly(b)) return true;
  const stripKanji = (value) => toHiragana(String(value ?? '')).replace(/[^\u3041-\u3096ー]/gu, '');
  return stripKanji(a) === stripKanji(b);
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`× ${error.message}`);
    process.exit(1);
  }

  if (!existsSync(options.data)) {
    console.error(`× データファイルが見つかりません: ${options.data}`);
    process.exit(1);
  }

  const data = readJson(options.data);
  if (!Array.isArray(data)) {
    console.error('× words.json のルートは配列である必要があります');
    process.exit(1);
  }

  const index = indexExisting(data);
  const usedSlugs = new Set(data.map((entry) => entry.slug));
  const conflicts = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const batchPath of options.batches) {
    if (!existsSync(batchPath)) {
      console.error(`× バッチが見つかりません: ${batchPath}`);
      process.exit(1);
    }
    const batch = readJson(batchPath);
    if (!Array.isArray(batch)) {
      console.error(`× バッチのルートは配列である必要があります: ${batchPath}`);
      process.exit(1);
    }

    for (const entry of batch) {
      if (!entry || typeof entry !== 'object' || !entry.word) {
        conflicts.push({ batch: batchPath, reason: 'invalid-entry', entry });
        skipped += 1;
        continue;
      }

      const match = findMatch(entry, index);
      if (!match) {
        entry.slug = uniqueSlug(entry.slug, usedSlugs, null);
        usedSlugs.add(entry.slug);
        data.push(entry);
        index.byWord.set(canonicalKey(entry.word), entry);
        const readingKey = canonicalKey(entry.kana);
        if (readingKey) {
          const list = index.byReading.get(readingKey) ?? [];
          list.push(entry);
          index.byReading.set(readingKey, list);
        }
        added += 1;
        continue;
      }

      const { entry: merged, incomingWins, existingScore, incomingScore } = pickRicher(
        match.entry,
        entry
      );
      merged.slug = uniqueSlug(merged.slug, usedSlugs, match.entry.slug);
      if (merged !== match.entry) {
        const position = data.indexOf(match.entry);
        if (position !== -1) data[position] = merged;
        // インデックスを張り替える。
        index.byWord.set(canonicalKey(merged.word), merged);
        const readingKey = canonicalKey(merged.kana);
        if (readingKey) index.byReading.set(readingKey, [merged]);
      }

      if (incomingWins) updated += 1;
      else skipped += 1;

      // 同一バッチの再実行は全件が「重複」になる。中身まで同じ no-op は
      // 衝突として記録しない（レポートが 200 件の偽衝突で埋まるのを防ぐ）。
      const isNoop =
        canonicalKey(match.entry.word) === canonicalKey(entry.word) &&
        match.entry.meaning_zh === entry.meaning_zh;
      if (!isNoop) {
        conflicts.push({
          reason: match.reason,
          existingSlug: match.entry.slug,
          incomingWord: entry.word,
          kept: incomingWins ? 'incoming' : 'existing',
          existingScore,
          incomingScore,
          mergedSlug: merged.slug,
        });
      }
    }
  }

  const conflictsPayload = {
    generatedAt: new Date().toISOString(),
    batchFiles: options.batches.map((path) => path.replace(`${ROOT}/`, '')),
    counts: { added, updated, skipped, conflicts: conflicts.length },
    conflicts,
  };

  if (!options.quiet) {
    console.log(
      `merge: +${added} 追加 / ${updated} 更新 / ${skipped} スキップ（衝突 ${conflicts.length}）`
    );
    console.log(`  before: ${data.length - added} → after: ${data.length}`);
  }

  if (options.dryRun) {
    console.log('（--dry-run のため書き込みません）');
    return;
  }

  const tempPath = `${options.data}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  renameSync(tempPath, options.data);
  writeFileSync(options.conflicts, `${JSON.stringify(conflictsPayload, null, 2)}\n`, 'utf8');
  if (!options.quiet) console.log(`  書き込み: ${options.data}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
