#!/usr/bin/env node
/**
 * コーパスから「まだ語彙集に入っていない」候補を選ぶ。
 *
 * 使い方:
 *   node scripts/select-candidates.mjs --source zokugo --era 1980s --limit 50
 *   node scripts/select-candidates.mjs --source zokugo --era inferred --limit 100
 *   node scripts/select-candidates.mjs --source hara --limit 230 --out /tmp/hara.json
 *
 * --era:
 *   zokugo: 1980s / 1990s / 2000s / 2010s / 2020s / inferred
 *   hara:   2020s / 2026（年で絞る場合は --year 2025）
 *
 * 出力は batch の「素材」。このままでは語彙集に入らない。
 * 中文解释を書いた overrides TSV と組み合わせて build-wave3.mjs に渡す。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalKey, toHiragana } from './normalize.mjs';
import { kanaToRomaji, toSlug } from './lib/romaji.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CORPUS = process.env.WAKAMONO_CORPUS || '/Users/licht/orca/projects/wakamono-corpus';
const KANA_RE = /^[\u3041-\u3096\u30a1-\u30f6ーｰ・･\s]+$/u;

function parseArgs(argv) {
  const options = {
    source: 'zokugo',
    era: null,
    year: null,
    limit: 200,
    out: null,
    includeExisting: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--source') options.source = argv[++i];
    else if (arg === '--era') options.era = argv[++i];
    else if (arg === '--year') options.year = Number(argv[++i]);
    else if (arg === '--limit') options.limit = Number(argv[++i]);
    else if (arg === '--out') options.out = resolve(argv[++i]);
    else if (arg === '--include-existing') options.includeExisting = true;
    else throw new Error(`未知のオプション: ${arg}`);
  }
  return options;
}

function readJson(path) {
  if (!existsSync(path)) {
    console.error(`× ファイルがありません: ${path}`);
    console.error('  WAKAMONO_CORPUS 環境変数でコーパスの場所を指定できます。');
    process.exit(1);
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

function isKana(value) {
  return KANA_RE.test(String(value ?? ''));
}

function cleanWord(raw) {
  let text = String(raw ?? '').normalize('NFKC').trim();
  text = text.split(/[⇒→]|=>|->/)[0].trim();
  text = text.replace(/[（(][^）)]*[）)]\s*$/u, '').trim();
  text = text.replace(/^[「『]|[」』]$/gu, '').trim();
  return text;
}

function extractReading(entry) {
  let reading = String(entry.reading ?? '').trim();
  if (!reading) {
    const match = String(entry.title ?? '').match(/[（(]([^）)]+)[）)]/);
    if (match && isKana(match[1])) reading = match[1];
  }
  if (!reading && isKana(entry.word)) reading = entry.word;
  reading = toHiragana(reading).replace(/[\s・･]/g, '').replace(/^[「『]|[」』]$/gu, '');
  return reading && isKana(reading) ? reading : '';
}

function yearOf(era) {
  const match = String(era ?? '').match(/((?:19|20)\d{2})/);
  return match ? Number(match[1]) : null;
}

function inferEra(era) {
  const text = String(era ?? '');
  if (/昭和/u.test(text)) return '1980s';
  if (/平成/u.test(text)) return '2000s';
  return null;
}

function existingIndex() {
  const words = readJson(resolve(ROOT, 'src/data/words.json'));
  return {
    words: new Set(words.map((word) => canonicalKey(word.word))),
    readings: new Set(words.map((word) => canonicalKey(word.kana))),
  };
}

function zokugo(options, existing) {
  const all = readJson(resolve(CORPUS, 'raw/zokugo/all-words.json'));
  const seen = new Set();
  const rows = [];
  for (const entry of all) {
    const word = cleanWord(entry.word);
    if (!word || Array.from(word).length > 24) continue;
    const kana = extractReading(entry);
    if (!kana) continue;
    if (!options.includeExisting && (existing.words.has(canonicalKey(word)) || existing.readings.has(canonicalKey(kana)))) {
      continue;
    }
    if (seen.has(canonicalKey(kana))) continue;
    const def = String(entry.def ?? '').replace(/\s+/g, ' ').trim();
    if (def.length < 3) continue;

    const year = yearOf(entry.era);
    let bucket = null;
    if (year) bucket = `${Math.floor(year / 10) * 10}s`;
    else bucket = inferEra(entry.era);
    if (!bucket) continue;
    if (options.era && options.era !== bucket) continue;
    if (options.year && year !== options.year) continue;

    seen.add(canonicalKey(kana));
    rows.push({
      word,
      kana,
      romaji: kanaToRomaji(kana),
      slug: toSlug(kana),
      kind: entry.kind ?? '',
      eraRaw: entry.era ?? '',
      year,
      inferEra: year ? null : bucket,
      def,
      expl: String(entry.expl ?? '').slice(0, 400),
      url: entry.url,
      title: entry.title ?? '',
    });
  }
  rows.sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.kana.localeCompare(b.kana, 'ja'));
  return rows.slice(0, options.limit);
}

function hara(options, existing) {
  const pageFiles = ['hara-words-wave1.json', 'hara-words-wave2.json', 'hara-words-wave3.json']
    .map((name) => resolve(CORPUS, 'raw/haradaeigo', name))
    .filter((path) => existsSync(path));
  const pages = pageFiles.flatMap((path) => readJson(path));
  const seen = new Set();
  const rows = [];
  for (const page of pages) {
    if (!page.word || Array.from(page.word).length <= 1) continue;
    if (/^[\p{Emoji}\p{So}\s]+$/u.test(page.word)) continue;
    if (!options.includeExisting && existing.words.has(canonicalKey(page.word))) continue;
    const lines = String(page.text ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const wordIndex = lines.findIndex((line) => line === page.word);
    if (wordIndex < 0) continue;
    const reading = lines[wordIndex + 1] ?? '';
    const gloss = lines[wordIndex + 2] ?? '';
    if (!reading || !isKana(reading)) continue;
    if (!options.includeExisting && existing.readings.has(canonicalKey(reading))) continue;

    let buzz = '';
    let allowed = '';
    let period = '';
    let iMeaning = -1;
    let iUsage = -1;
    let iNote = -1;
    let iRelated = -1;
    for (let i = wordIndex + 3; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.startsWith('バズ度')) buzz = line.slice(3).trim();
      else if (line.startsWith('使っていい相手')) allowed = line.replace(/^使っていい相手\s*/u, '').trim();
      else if (line.startsWith('広まった時期')) period = line.replace(/^広まった時期\s*/u, '').trim();
      else if (iMeaning < 0 && line.endsWith('の意味')) iMeaning = i;
      else if (iUsage < 0 && line.includes('の使い方')) iUsage = i;
      else if (iNote < 0 && line === '使うときの注意') iNote = i;
      else if (iRelated < 0 && line.endsWith('の関連語')) iRelated = i;
    }
    if (iMeaning < 0) continue;

    const year = Number((period.match(/(20\d{2})/) ?? [])[1] ?? 0) || null;
    if (options.year && year !== options.year) continue;
    const era = year === 2026 ? '2026' : '2020s';
    if (options.era && options.era !== era) continue;

    const meaningEnd = [iUsage, iNote, iRelated].filter((index) => index > iMeaning).sort((a, b) => a - b)[0] ?? lines.length;
    const meaning = lines.slice(iMeaning + 1, meaningEnd).join(' ').trim();
    if (meaning.length < 12) continue;

    const examples = [];
    if (iUsage >= 0) {
      const end = [iNote, iRelated].filter((index) => index > iUsage).sort((a, b) => a - b)[0] ?? lines.length;
      const chunk = lines.slice(iUsage + 1, end);
      for (let i = 0; i < chunk.length; i += 1) {
        const ja = chunk[i];
        if (!ja || /^[A-Za-z]/.test(ja) || ja.length < 2) continue;
        const en = chunk[i + 1] ?? '';
        if (/^[A-Za-z]/.test(en)) {
          examples.push({ ja, en });
          i += 1;
        } else {
          examples.push({ ja, en: '' });
        }
        if (examples.length >= 2) break;
      }
    }
    const note = iNote >= 0 ? lines.slice(iNote + 1, iRelated > iNote ? iRelated : lines.length).join(' ').trim() : '';

    const key = canonicalKey(reading);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      word: page.word,
      kana: toHiragana(reading),
      romaji: kanaToRomaji(reading),
      slug: toSlug(reading),
      gloss,
      buzz,
      allowed,
      period,
      year,
      era,
      meaning,
      examples,
      note,
      url: page.url,
    });
  }
  rows.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.word.localeCompare(b.word, 'ja'));
  return rows.slice(0, options.limit);
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`× ${error.message}`);
    process.exit(1);
  }
  if (!['zokugo', 'hara'].includes(options.source)) {
    console.error('× --source は zokugo / hara のいずれか');
    process.exit(1);
  }

  const existing = existingIndex();
  const rows = options.source === 'zokugo' ? zokugo(options, existing) : hara(options, existing);
  const payload = `${JSON.stringify(rows, null, 2)}\n`;
  if (options.out) {
    writeFileSync(options.out, payload, 'utf8');
    console.log(`${options.source}: ${rows.length} 件 → ${options.out}`);
  } else {
    process.stdout.write(payload);
  }
}

main();
