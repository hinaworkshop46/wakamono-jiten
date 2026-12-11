#!/usr/bin/env node
/**
 * 生成バッチの QA ゲート。
 *
 * 目的は「中文解释是否被日文原释义支撑」を人の目で確認する前の、
 * 機械的に落とせる不備の除外 + 抜き取りレビュー用の一覧出力。
 *
 * 1. 必須フィールド・長さ・プレースホルダ・日本語混入率をチェック
 * 2. 日本語释义の固有名詞（カタカナ/漢字語）が中文に残っているかを「支持信号」として記録
 * 3. --sample で無作為抽出した (meaning_ja, meaning_zh) を出力（人が読む）
 * 4. --verdicts があれば slug ごとの supported 判定を必須にし、false / 未判定を失敗にする
 *
 * 使い方:
 *   node scripts/qa-check.mjs scripts/batches/wave3-zokugo.json
 *   node scripts/qa-check.mjs scripts/batches/wave3-zokugo.json --sample 0.1 --seed 2026
 *   node scripts/qa-check.mjs scripts/batches/*.json --verdicts scripts/qa-verdicts.json
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_FAILS = resolve(__dirname, 'qa-fails.json');

function parseArgs(argv) {
  const options = { batches: [], fails: DEFAULT_FAILS, sample: 0, seed: 2026, verdicts: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--fails') options.fails = resolve(argv[++i]);
    else if (arg === '--sample') options.sample = Number(argv[++i]);
    else if (arg === '--seed') options.seed = Number(argv[++i]);
    else if (arg === '--verdicts') options.verdicts = resolve(argv[++i]);
    else if (arg === '--json') options.json = true;
    else if (arg.startsWith('--')) throw new Error(`未知のオプション: ${arg}`);
    else options.batches.push(resolve(arg));
  }
  if (options.batches.length === 0) throw new Error('バッチ JSON を 1 つ以上指定してください');
  return options;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function charLength(value) {
  return Array.from(String(value ?? '').trim()).length;
}

/** ひらがな/カタカナの割合。中文释义里引用日语词是正常的，整段日语则异常。 */
function kanaRatio(value) {
  const chars = Array.from(String(value ?? ''));
  if (chars.length === 0) return 0;
  const kana = chars.filter((char) => /[\u3041-\u3096\u30a1-\u30f6ー]/.test(char)).length;
  return kana / chars.length;
}

const PLACEHOLDERS = [/TODO/i, /TBD/i, /待补/, /未定/, /仮/, /^[—\-–\s]+$/, /^\.+$/];

/** 支持信号: 日文释义里的片假名/汉字词有多少出现在中文里（仅作提示）。 */
function supportSignal(meaningJa, meaningZh) {
  const tokens = new Set();
  for (const match of String(meaningJa ?? '').matchAll(/[\u30a1-\u30f6]{2,}|[\u4e00-\u9fff]{2,}/gu)) {
    tokens.add(match[0]);
  }
  if (tokens.size === 0) return null;
  let hits = 0;
  for (const token of tokens) {
    if (String(meaningZh ?? '').includes(token)) hits += 1;
  }
  return { tokens: tokens.size, hits, ratio: hits / tokens.size };
}

function seededShuffle(items, seed) {
  let state = seed >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`× ${error.message}`);
    process.exit(1);
  }

  const verdicts = options.verdicts && existsSync(options.verdicts)
    ? readJson(options.verdicts)
    : null;

  const entries = [];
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
    for (const entry of batch) entries.push({ ...entry, _batch: batchPath });
  }

  const failures = [];
  const signals = [];

  for (const entry of entries) {
    const reasons = [];
    if (!entry.slug || !/^[a-z0-9-]+$/.test(entry.slug)) reasons.push('slug 不正');
    if (charLength(entry.word) === 0) reasons.push('word 空');
    if (charLength(entry.kana) === 0) reasons.push('kana 空');
    if (charLength(entry.meaning_ja) < 6) reasons.push('meaning_ja が短すぎる');
    if (charLength(entry.meaning_zh) < 20) reasons.push('meaning_zh が短すぎる（20 文字未満）');
    if (entry.meaning_zh === entry.meaning_ja) reasons.push('meaning_zh が日本語释义のコピー');
    if (PLACEHOLDERS.some((pattern) => pattern.test(String(entry.meaning_zh ?? '')))) {
      reasons.push('meaning_zh にプレースホルダ');
    }
    if (kanaRatio(entry.meaning_zh) > 0.55) reasons.push('meaning_zh の半分以上がかな（日本語混入）');
    if (!Array.isArray(entry.examples) || entry.examples.length === 0) reasons.push('examples 空');
    if (Array.isArray(entry.examples)) {
      for (const [index, example] of entry.examples.entries()) {
        const ja = String(example?.ja ?? '');
        const length = Array.from(ja).length;
        if (length > 30) reasons.push(`examples[${index}].ja > 30 字`);
        const chars = Array.from(ja);
        const jp = chars.filter((char) => /[\u3041-\u3096\u30a1-\u30f6\u4e00-\u9fff]/u.test(char)).length;
        if (chars.length === 0 || jp / chars.length < 0.35) reasons.push(`examples[${index}].ja 日本語率が低い`);
      }
    }
    if (!entry.sourceUrl || !/^https?:\/\//.test(entry.sourceUrl)) reasons.push('sourceUrl 不正');
    if (entry.added_in && entry.added_in !== 'legacy' && (entry.sources?.length ?? 0) < 2) reasons.push('新規词条来源不足 2 条');
    if (/[词叹动惯缀语专]/u.test(String(entry.pos ?? ''))) reasons.push('pos 混用简体');

    const signal = supportSignal(entry.meaning_ja, entry.meaning_zh);
    if (signal) signals.push({ slug: entry.slug, ...signal });

    if (verdicts) {
      const verdict = verdicts[entry.slug];
      if (verdict === undefined) reasons.push('QA 判定なし');
      else if (verdict === false || (typeof verdict === 'object' && verdict.supported === false)) {
        reasons.push(`QA 不通過${typeof verdict === 'object' && verdict.note ? `: ${verdict.note}` : ''}`);
      }
    }

    if (reasons.length > 0) failures.push({ slug: entry.slug, word: entry.word, reasons });
  }

  const lowSignal = signals
    .filter((signal) => signal.tokens >= 3 && signal.ratio < 0.15)
    .map((signal) => signal.slug);

  if (options.sample > 0) {
    const sampleSize = Math.max(1, Math.ceil(entries.length * options.sample));
    const sample = seededShuffle(entries, options.seed).slice(0, sampleSize);
    console.log(`\n=== 抜き取りレビュー ${sample.length}/${entries.length}（seed ${options.seed}）===`);
    for (const entry of sample) {
      console.log(`\n[${entry.slug}] ${entry.word}`);
      console.log(`  JA: ${entry.meaning_ja}`);
      console.log(`  ZH: ${entry.meaning_zh}`);
      console.log(`  veredict 候補: supported / unsupported（scripts/qa-verdicts.json に追記）`);
    }
  }

  const summary = {
    checked: entries.length,
    failed: failures.length,
    passRate: entries.length === 0 ? 0 : (entries.length - failures.length) / entries.length,
    lowSupportSignal: lowSignal.length,
    verdictsProvided: Boolean(verdicts),
  };

  if (options.json) {
    console.log(JSON.stringify({ summary, failures, lowSupportSignal: lowSignal }, null, 2));
  } else {
    console.log(
      `QA: ${summary.checked} 件 / 不備 ${summary.failed} 件 / 通過率 ${(summary.passRate * 100).toFixed(1)}%`
    );
    if (failures.length > 0) {
      for (const failure of failures.slice(0, 20)) {
        console.log(`  - ${failure.slug} (${failure.word}): ${failure.reasons.join('; ')}`);
      }
      if (failures.length > 20) console.log(`  ... 他 ${failures.length - 20} 件`);
    }
    if (lowSignal.length > 0) {
      console.log(`  支持信号が弱い候補: ${lowSignal.length} 件（目視確認推奨）`);
      for (const slug of lowSignal.slice(0, 10)) console.log(`    - ${slug}`);
    }
  }

  writeFileSync(
    options.fails,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        summary,
        failures,
        lowSupportSignal: lowSignal,
      },
      null,
      2
    )}\n`,
    'utf8'
  );
  if (!options.json) console.log(`  書き込み: ${options.fails}`);

  if (failures.length > 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
