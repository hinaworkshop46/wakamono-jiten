#!/usr/bin/env node
/**
 * src/data/words.json の統計レポート。
 *
 * 使い方:
 *   node scripts/report.mjs
 *   node scripts/report.mjs --json
 *   node scripts/report.mjs --baseline /path/to/words-before.json
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ERAS } from '../src/lib/eras.js';
import { STATUSES } from '../src/lib/status.js';
import { CATEGORIES } from '../src/lib/categories.js';
import { canonicalKey } from './normalize.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = resolve(__dirname, '../src/data/words.json');
const CORPUS = process.env.WAKAMONO_CORPUS || '/Users/licht/orca/projects/wakamono-corpus';
const SCOPE_REVIEW_PATH = resolve(__dirname, 'scope-review.json');

function parseArgs(argv) {
  const options = { json: false, baseline: null, data: DATA_PATH };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--baseline') options.baseline = resolve(argv[++i]);
    else if (arg === '--data') options.data = resolve(argv[++i]);
    else throw new Error(`未知のオプション: ${arg}`);
  }
  return options;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function countBy(items, selector) {
  const counts = new Map();
  for (const item of items) {
    const key = selector(item) ?? '(unknown)';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function sortedCounts(map, order = null) {
  const entries = [...map.entries()];
  if (order) {
    entries.sort((a, b) => {
      const ai = order.indexOf(a[0]);
      const bi = order.indexOf(b[0]);
      return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi) || b[1] - a[1];
    });
  } else {
    entries.sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'ja'));
  }
  return entries;
}

function hostOf(url) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return '(invalid)';
  }
}

function isFilled(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

const FIELD_CHECKS = [
  'slug',
  'word',
  'kana',
  'romaji',
  'pos',
  'categories',
  'meaning_zh',
  'meaning_ja',
  'zh_equivalent',
  'nuance',
  'examples',
  'first_seen',
  'sources',
  'sourceUrl',
  'related',
  'tags',
  'era',
  'status',
];

function parseFirstSeenEra(text) {
  const value = String(text ?? '');
  const years = [...value.matchAll(/((?:19|20)\d{2})/g)].map((match) => Number(match[1]));
  const decades = [...value.matchAll(/((?:19|20)\d0)年代/g)].map((match) => Number(match[1]));
  const all = [...new Set([...years, ...decades])];
  if (all.length === 0) return null;
  const year = all[0];
  const era = year >= 2026 ? '2026' : year < 1980 ? '1980s' : `${Math.floor(year / 10) * 10}s`;
  return { year, era, compound: all.length > 1 || /[（(]/.test(value) };
}

function estimateAdmission(words) {
  const zokugoPath = resolve(CORPUS, 'raw/zokugo/all-words.json');
  const haraPath = resolve(CORPUS, 'raw/haradaeigo/hara-list.json');
  if (!existsSync(zokugoPath) || !existsSync(haraPath)) return null;
  const current = new Set(words.map((word) => canonicalKey(word.word)));
  const zokugo = readJson(zokugoPath);
  const hara = readJson(haraPath);
  const isKana = (value) => /^[\u3041-\u3096\u30a1-\u30f6ーｰ・･\s]+$/u.test(String(value ?? ''));

  let zokugoModern = 0;
  for (const entry of zokugo) {
    const key = canonicalKey(entry.word);
    if (!key || current.has(key)) continue;
    const def = String(entry.def ?? '').trim();
    if (def.length < 3) continue;
    const reading = String(entry.reading ?? '').trim();
    if (!reading && !isKana(entry.word)) continue;
    const year = Number((String(entry.era ?? '').match(/((?:19|20)\d{2})/) ?? [])[1] ?? 0);
    const oldEra = /昭和|平成/u.test(String(entry.era ?? ''));
    if ((year && year >= 1980) || oldEra) zokugoModern += 1;
  }

  let haraRemaining = 0;
  for (const entry of hara) {
    const key = canonicalKey(entry.word);
    if (key && !current.has(key)) haraRemaining += 1;
  }

  return {
    zokugoModern,
    haraRemaining,
    filteredTotal: zokugoModern + haraRemaining,
    note: 'hara 需要先补抓词页正文（目前 wave1+wave2 共 490 页）；此为按现有词表+读音/释义可读性的粗估',
  };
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
  const words = readJson(options.data);
  const baseline = options.baseline ? readJson(options.baseline) : null;

  const eraOrder = ERAS.map((era) => era.slug);
  const statusOrder = STATUSES.map((status) => status.slug);
  const categoryOrder = CATEGORIES.map((category) => category.slug);

  const eraCounts = countBy(words, (word) => word.era);
  const statusCounts = countBy(words, (word) => word.status);
  const posCounts = countBy(words, (word) => word.pos);
  const posSubCounts = countBy(words.filter((word) => word.pos_sub), (word) => word.pos_sub);
  const categoryCounts = countBy(words.flatMap((word) => word.categories ?? []), (slug) => slug);
  const sourceCounts = countBy(words, (word) => hostOf(word.sourceUrl));
  const confidenceCounts = countBy(words, (word) => word.eraConfidence ?? '(未設定)');

  const singleSource = words.filter((word) => (word.sources ?? []).length < 2);
  const singleSourceNew = singleSource.filter((word) => word.added_in && word.added_in !== 'legacy');
  const singleSourceOld = singleSource.filter((word) => !word.added_in || word.added_in === 'legacy');
  const longExamples = words.flatMap((word) =>
    (word.examples ?? []).filter((example) => Array.from(String(example.ja ?? '')).length > 30)
  );
  const mixedPos = words.filter((word) => /[词叹动惯缀语专]/u.test(String(word.pos ?? '')));
  const eraMismatch = words.filter((word) => {
    const parsed = parseFirstSeenEra(word.first_seen);
    if (!parsed) return false;
    if (word.era === parsed.era) return false;
    return !(word.era_basis && (parsed.compound || parsed.year < 1980));
  });
  const pre2024Hot = words.filter((word) => {
    const parsed = parseFirstSeenEra(word.first_seen);
    return parsed && parsed.year < 2024 && word.status === '旬' && !word.status_basis;
  });
  const inferredShifts = words
    .filter((word) => {
      const parsed = parseFirstSeenEra(word.first_seen);
      return word.eraConfidence === 'inferred' && parsed && parsed.era !== word.era;
    })
    .map((word) => ({
      slug: word.slug,
      word: word.word,
      era: word.era,
      firstSeenEra: parseFirstSeenEra(word.first_seen).era,
    }));
  const scopeCounts = countBy(words.filter((word) => word.scope), (word) => word.scope);
  const admission = estimateAdmission(words);
  const scopeReview = existsSync(SCOPE_REVIEW_PATH) ? readJson(SCOPE_REVIEW_PATH) : null;
  const quality = {
    singleSource: {
      total: singleSource.length,
      new: singleSourceNew.length,
      historical: singleSourceOld.length,
    },
    newWithTwoSources: words.filter((word) => word.added_in && word.added_in !== 'legacy' && (word.sources ?? []).length >= 2).length,
    newWithEntryLevelSource: words.filter(
      (word) =>
        word.added_in &&
        word.added_in !== 'legacy' &&
        (word.sources ?? []).some((source) => source.kind === 'entry' || /zokugo-dict\.com\/.+\/|haradaeigo\.com\/.+\/slang\/ja\/.+/.test(source.url ?? ''))
    ).length,
    longExamples: longExamples.length,
    mixedPos: mixedPos.length,
    eraMismatch: eraMismatch.length,
    pre2024Hot: pre2024Hot.length,
    inferredShifts,
    scope: Object.fromEntries(sortedCounts(scopeCounts)),
    admission,
    scopeReview: scopeReview
      ? {
          counts: scopeReview.counts,
          removed: scopeReview.removed?.length ?? 0,
          filteredAfterScope: admission ? admission.filteredTotal - (scopeReview.removed?.length ?? 0) : null,
        }
      : null,
  };

  const missing = new Map();
  for (const field of FIELD_CHECKS) {
    const count = words.filter((word) => !isFilled(word[field])).length;
    if (count > 0) missing.set(field, count);
  }

  const canonical = new Map();
  const duplicates = [];
  for (const word of words) {
    const key = canonicalKey(word.word);
    if (!key) continue;
    if (canonical.has(key)) {
      duplicates.push([canonical.get(key), word.slug, key]);
    } else {
      canonical.set(key, word.slug);
    }
  }

  const meaningLengths = words
    .map((word) => Array.from(String(word.meaning_zh ?? '').trim()).length)
    .filter((length) => length > 0)
    .sort((a, b) => a - b);
  const median = meaningLengths.length
    ? meaningLengths[Math.floor(meaningLengths.length / 2)]
    : 0;

  let added = null;
  if (baseline) {
    const before = new Map(baseline.map((word) => [canonicalKey(word.word), word]));
    const fresh = words.filter((word) => !before.has(canonicalKey(word.word)));
    added = {
      baselineTotal: baseline.length,
      total: words.length,
      added: fresh.length,
      byEra: Object.fromEntries(sortedCounts(countBy(fresh, (word) => word.era), eraOrder)),
      byStatus: Object.fromEntries(
        sortedCounts(countBy(fresh, (word) => word.status), statusOrder)
      ),
      exact: fresh.filter((word) => word.eraConfidence === 'exact').length,
      inferred: fresh.filter((word) => word.eraConfidence === 'inferred').length,
    };
  }

  const report = {
    total: words.length,
    era: Object.fromEntries(sortedCounts(eraCounts, eraOrder)),
    status: Object.fromEntries(sortedCounts(statusCounts, statusOrder)),
    pos: Object.fromEntries(sortedCounts(posCounts)),
    posSub: Object.fromEntries(sortedCounts(posSubCounts)),
    categories: Object.fromEntries(sortedCounts(categoryCounts, categoryOrder)),
    sources: Object.fromEntries(sortedCounts(sourceCounts)),
    eraConfidence: Object.fromEntries(sortedCounts(confidenceCounts)),
    missing: Object.fromEntries(missing),
    duplicateCanonicalKeys: duplicates,
    quality,
    meaningZhLength: {
      min: meaningLengths[0] ?? 0,
      median,
      max: meaningLengths[meaningLengths.length - 1] ?? 0,
    },
    added,
  };

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const percent = (count) => `${((count / words.length) * 100).toFixed(1)}%`;
  console.log(`語彙数: ${words.length}`);
  if (added) {
    console.log(
      `  baseline ${added.baselineTotal} → +${added.added}（exact ${added.exact} / inferred ${added.inferred}）`
    );
  }
  console.log('年代:');
  for (const [era, count] of sortedCounts(eraCounts, eraOrder)) {
    console.log(`  ${era.padEnd(6)} ${String(count).padStart(4)}  ${percent(count)}`);
  }
  console.log('status:');
  for (const [status, count] of sortedCounts(statusCounts, statusOrder)) {
    console.log(`  ${status.padEnd(6)} ${String(count).padStart(4)}  ${percent(count)}`);
  }
  console.log('词性:');
  for (const [pos, count] of sortedCounts(posCounts)) {
    console.log(`  ${pos.padEnd(8)} ${String(count).padStart(4)}`);
  }
  console.log('分類:');
  for (const [category, count] of sortedCounts(categoryCounts, categoryOrder)) {
    console.log(`  ${category.padEnd(10)} ${String(count).padStart(4)}`);
  }
  console.log('来源:');
  for (const [source, count] of sortedCounts(sourceCounts)) {
    console.log(`  ${source.padEnd(28)} ${String(count).padStart(4)}`);
  }
  console.log('eraConfidence:');
  for (const [confidence, count] of sortedCounts(confidenceCounts)) {
    console.log(`  ${confidence.padEnd(10)} ${String(count).padStart(4)}`);
  }
  console.log('缺字段:');
  if (missing.size === 0) console.log('  （なし）');
  else for (const [field, count] of sortedCounts(missing)) console.log(`  ${field}: ${count}`);
  console.log(`meaning_zh 长度: min ${report.meaningZhLength.min} / median ${median} / max ${report.meaningZhLength.max}`);
  console.log('质量检查:');
  console.log(`  单一来源: ${quality.singleSource.total}（历史 ${quality.singleSource.historical} / 新规 ${quality.singleSource.new}）`);
  console.log(`  新规两条来源: ${quality.newWithTwoSources} / 新规词条级来源: ${quality.newWithEntryLevelSource}`);
  console.log(`  例句 >30 字: ${quality.longExamples} / pos 混用简体: ${quality.mixedPos}`);
  console.log(`  era 矛盾: ${quality.eraMismatch} / first_seen 早于 2024 却标旬: ${quality.pre2024Hot}`);
  if (inferredShifts.length > 0) {
    console.log(`  inferred 年代偏移: ${inferredShifts.length}`);
    for (const shift of inferredShifts.slice(0, 10)) {
      console.log(`    - ${shift.slug}: era ${shift.era} / first_seen ${shift.firstSeenEra}`);
    }
  }
  if (Object.keys(quality.scope).length > 0) {
    console.log(`  scope: ${Object.entries(quality.scope).map(([key, count]) => `${key}:${count}`).join(', ')}`);
  }
  if (quality.scopeReview) {
    const review = quality.scopeReview;
    console.log(
      `  scope-review: slang ${review.counts.slang} / work ${review.counts.work} / person ${review.counts.person} / general ${review.counts.general}（removed ${review.removed}）`
    );
  }
  if (admission) {
    console.log(
      `  可收池粗估: zokugo 现代 ${admission.zokugoModern} + 原田剩余 ${admission.haraRemaining} = ${admission.filteredTotal}（需按准入规则再过滤）`
    );
    if (quality.scopeReview) {
      console.log(`  减去已删 general: ${quality.scopeReview.filteredAfterScope}（粗估）`);
    }
  }
  if (duplicates.length > 0) {
    console.log(`canonical key 重複: ${duplicates.length} 組`);
    for (const [a, b, key] of duplicates.slice(0, 10)) console.log(`  ${a} <-> ${b} (${key})`);
  } else {
    console.log('canonical key 重複: 0');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
