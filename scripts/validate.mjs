#!/usr/bin/env node
/**
 * src/data/words.json のスキーマ検証。
 * 失敗したら非ゼロで終了し、ビルドを止める。
 *
 * 第三波で追加した必須ルール:
 *  - sourceUrl が http(s) URL
 *  - meaning_zh が非空かつ 4 文字以上
 *  - era が ERAS の slug のいずれか（1980s を含む）
 *  - status が STATUSES の slug のいずれか
 *  - slug が一意
 *  - kana（読み）が非空
 *  - eraConfidence を書く場合は exact / inferred のいずれか
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { ERAS } from '../src/lib/eras.js';
import { STATUSES } from '../src/lib/status.js';
import { canonicalKey } from './normalize.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = resolve(__dirname, '../src/data/words.json');
const HEAT_PATH = resolve(__dirname, '../src/data/heat.json');

const SLUG_RE = /^[a-z0-9-]+$/;
const URL_RE = /^https?:\/\/\S+$/i;
const REQUIRED_STRING_FIELDS = [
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
  'sourceUrl',
];
const OPTIONAL_STRING_FIELDS = ['eraConfidence'];
const ERA_CONFIDENCE = new Set(['exact', 'inferred']);

// slug → 中文表記。データ側は slug / 表示名のどちらでも受け付ける。
const CATEGORY_NAMES = {
  emotion: '感情・評価',
  aizuchi: 'あいづち・返し',
  sns: 'SNS・ネット',
  relation: '関係・属性',
};
const ALLOWED_CATEGORIES = new Set([
  ...Object.keys(CATEGORY_NAMES),
  ...Object.values(CATEGORY_NAMES),
]);

const ALLOWED_ERAS = new Set(ERAS.map((era) => era.slug));
const ALLOWED_STATUSES = new Set(STATUSES.map((status) => status.slug));

const errors = [];
const warnings = [];
const fail = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

function readData() {
  let text;
  try {
    text = readFileSync(DATA_PATH, 'utf8');
  } catch (err) {
    console.error(`× データファイルを読めません: ${DATA_PATH}`);
    console.error(`  ${err.message}`);
    process.exit(1);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    console.error('× src/data/words.json が JSON として不正です');
    console.error(`  ${err.message}`);
    process.exit(1);
  }
}

const data = readData();

if (!Array.isArray(data)) {
  console.error('× src/data/words.json のルートは配列である必要があります');
  process.exit(1);
}
if (data.length === 0) {
  console.error('× 語彙データが 0 件です');
  process.exit(1);
}

const slugs = new Set();
const canonicalSeen = new Map();

data.forEach((entry, index) => {
  const at = `[${index}] ${entry?.slug ?? '(slug なし)'}`;
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    fail(`${at}: 各要素はオブジェクトである必要があります`);
    return;
  }

  for (const field of REQUIRED_STRING_FIELDS) {
    if (typeof entry[field] !== 'string' || entry[field].trim() === '') {
      fail(`${at}: 必須フィールド "${field}" が空か存在しません`);
    }
  }

  if (typeof entry.sourceUrl === 'string' && entry.sourceUrl.trim() !== '' && !URL_RE.test(entry.sourceUrl)) {
    fail(`${at}: sourceUrl は http(s) URL である必要があります（実際: "${entry.sourceUrl}"）`);
  }

  // 中文释义: 非空 + 4 文字以上（記号だけ・コピペ 1 文字を弾く）
  if (typeof entry.meaning_zh === 'string') {
    const length = Array.from(entry.meaning_zh.trim()).length;
    if (length < 4) {
      fail(`${at}: meaning_zh は 4 文字以上必要です（実際: ${length} 文字）`);
    }
  }

  if (typeof entry.slug === 'string') {
    if (!SLUG_RE.test(entry.slug)) {
      fail(`${at}: slug は [a-z0-9-] のみ使用できます（実際: "${entry.slug}"）`);
    }
    if (slugs.has(entry.slug)) {
      fail(`${at}: slug が重複しています`);
    }
    slugs.add(entry.slug);
  }

  if (entry.romaji !== undefined && (typeof entry.romaji !== 'string' || !/^[a-z0-9 _-]+$/.test(entry.romaji))) {
    fail(`${at}: romaji は小文字英数字・空白・ハイフン・アンダースコアのみ使用できます（実際: "${entry.romaji}"）`);
  }

  // 読み（kana）は必須。空欄・記号だけは不可。
  if (typeof entry.kana === 'string' && Array.from(entry.kana.trim()).length === 0) {
    fail(`${at}: kana（読み）が空です`);
  }

  // era / status: 全件必須・固定列挙
  if (typeof entry.era !== 'string' || !ALLOWED_ERAS.has(entry.era)) {
    fail(`${at}: era は ${[...ALLOWED_ERAS].join(' / ')} のいずれか（実際: "${entry.era}"）`);
  }
  if (typeof entry.status !== 'string' || !ALLOWED_STATUSES.has(entry.status)) {
    fail(`${at}: status は ${[...ALLOWED_STATUSES].join(' / ')} のいずれか（実際: "${entry.status}"）`);
  }

  for (const field of OPTIONAL_STRING_FIELDS) {
    if (entry[field] !== undefined) {
      if (typeof entry[field] !== 'string' || !ERA_CONFIDENCE.has(entry[field])) {
        fail(`${at}: ${field} は exact / inferred のいずれか（実際: "${entry[field]}"）`);
      }
    }
  }

  // canonical key の重複は警告（merge が防ぐが、手編集の取りこぼしを可視化）
  const key = canonicalKey(entry.word);
  if (key) {
    const previous = canonicalSeen.get(key);
    if (previous) {
      warn(`${at}: canonical key "${key}" が ${previous} と重複しています`);
    } else {
      canonicalSeen.set(key, entry.slug);
    }
  }

  // categories: 1 件以上、固定 4 分類のみ
  if (!Array.isArray(entry.categories) || entry.categories.length === 0) {
    fail(`${at}: categories は 1 件以上の配列である必要があります`);
  } else {
    for (const category of entry.categories) {
      if (typeof category !== 'string' || !ALLOWED_CATEGORIES.has(category)) {
        fail(
          `${at}: categories に不正な値 "${category}"。使用可能: ${[...ALLOWED_CATEGORIES].join(' / ')}`
        );
      }
    }
  }

  // examples: 1 組以上、ja / zh 非空
  if (!Array.isArray(entry.examples) || entry.examples.length === 0) {
    fail(`${at}: examples は 1 組以上必要です`);
  } else {
    entry.examples.forEach((example, i) => {
      if (example === null || typeof example !== 'object' || Array.isArray(example)) {
        fail(`${at}: examples[${i}] はオブジェクトである必要があります`);
        return;
      }
      for (const key of ['ja', 'zh']) {
        if (typeof example[key] !== 'string' || example[key].trim() === '') {
          fail(`${at}: examples[${i}].${key} が空です`);
        }
      }
    });
  }

  // sources: 1 件以上、http(s) URL
  if (!Array.isArray(entry.sources) || entry.sources.length === 0) {
    fail(`${at}: sources は 1 件以上必要です`);
  } else {
    entry.sources.forEach((source, i) => {
      if (source === null || typeof source !== 'object' || Array.isArray(source)) {
        fail(`${at}: sources[${i}] はオブジェクトである必要があります`);
        return;
      }
      if (typeof source.title !== 'string' || source.title.trim() === '') {
        fail(`${at}: sources[${i}].title が空です`);
      }
      if (typeof source.url !== 'string' || !URL_RE.test(source.url)) {
        fail(`${at}: sources[${i}].url は http(s) URL である必要があります（実際: "${source.url}"）`);
      }
    });
  }

  // related: 配列（空でも可）。実在 slug を後段で照合。
  if (!Array.isArray(entry.related)) {
    fail(`${at}: related は配列である必要があります`);
  } else {
    entry.related.forEach((slug, i) => {
      if (typeof slug !== 'string' || slug.trim() === '') {
        fail(`${at}: related[${i}] が空です`);
      }
    });
  }

  // tags: 自由だが配列の文字列
  if (!Array.isArray(entry.tags)) {
    fail(`${at}: tags は配列である必要があります`);
  } else {
    entry.tags.forEach((tag, i) => {
      if (typeof tag !== 'string' || tag.trim() === '') {
        fail(`${at}: tags[${i}] が空です`);
      }
    });
  }
});

// related の参照先チェック（全 slug 収集後）
data.forEach((entry, index) => {
  if (!entry || !Array.isArray(entry.related)) return;
  const at = `[${index}] ${entry.slug ?? '(slug なし)'}`;
  for (const related of entry.related) {
    if (typeof related !== 'string') continue;
    if (related === entry.slug) {
      fail(`${at}: related に自分自身が含まれています`);
    } else if (!slugs.has(related)) {
      fail(`${at}: related "${related}" は存在しない slug です`);
    }
  }
});

// heat.json: 存在する場合のみ検証する（無ければ heat.js が fallback でビルド）。
if (existsSync(HEAT_PATH)) {
  let heat;
  try {
    heat = JSON.parse(readFileSync(HEAT_PATH, 'utf8'));
  } catch (err) {
    fail(`heat.json が JSON として不正です: ${err.message}`);
  }

  if (heat !== undefined) {
    if (heat === null || typeof heat !== 'object' || Array.isArray(heat)) {
      fail('heat.json のルートはオブジェクトである必要があります');
    } else {
      if (typeof heat.updated !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(heat.updated)) {
        warn('heat.json の "updated" が YYYY-MM-DD 形式ではありません。');
      }
      if (typeof heat.method !== 'string' || heat.method.trim() === '') {
        warn('heat.json の "method" が空です。');
      }

      for (const key of ['latest', 'popular']) {
        const list = heat[key];
        if (!Array.isArray(list)) {
          fail(`heat.json の "${key}" は配列である必要があります`);
          continue;
        }
        if (list.length === 0) {
          warn(`heat.json の "${key}" が空です。fallback でビルドします。`);
        }
        const seen = new Set();
        list.forEach((slug, index) => {
          const at = `heat.json ${key}[${index}]`;
          if (typeof slug !== 'string' || !SLUG_RE.test(slug)) {
            fail(`${at}: slug は [a-z0-9-] のみ使用できます（実際: "${slug}"）`);
            return;
          }
          if (!slugs.has(slug)) {
            fail(`${at}: "${slug}" は words.json に存在しない slug です`);
            return;
          }
          if (seen.has(slug)) {
            fail(`${at}: slug "${slug}" が "${key}" 内で重複しています`);
            return;
          }
          seen.add(slug);
        });
      }
    }
  }
}

if (warnings.length > 0) {
  console.warn(`! 警告 ${warnings.length} 件（ビルドは続行）`);
  for (const warning of warnings) console.warn(`  - ${warning}`);
}

if (errors.length > 0) {
  console.error(`× データの検証に失敗しました（${errors.length} 件）`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const categoryCount = new Map();
for (const entry of data) {
  for (const category of entry.categories) {
    const key = Object.keys(CATEGORY_NAMES).find(
      (slug) => slug === category || CATEGORY_NAMES[slug] === category
    );
    if (key) categoryCount.set(key, (categoryCount.get(key) ?? 0) + 1);
  }
}

console.log(
  `✓ words.json OK: ${data.length} 語 / 分類 ${[...categoryCount.entries()]
    .map(([slug, count]) => `${slug}:${count}`)
    .join(', ')}`
);

const eraCount = new Map();
const statusCount = new Map();
for (const entry of data) {
  eraCount.set(entry.era, (eraCount.get(entry.era) ?? 0) + 1);
  statusCount.set(entry.status, (statusCount.get(entry.status) ?? 0) + 1);
}
console.log(
  `  年代 ${[...eraCount.entries()].map(([slug, count]) => `${slug}:${count}`).join(', ')}`
);
console.log(
  `  status ${[...statusCount.entries()].map(([slug, count]) => `${slug}:${count}`).join(', ')}`
);

if (existsSync(HEAT_PATH)) {
  try {
    const heat = JSON.parse(readFileSync(HEAT_PATH, 'utf8'));
    const count = (list) => (Array.isArray(list) ? list.length : 0);
    console.log(
      `✓ heat.json OK: latest ${count(heat.latest)} / popular ${count(heat.popular)}`
    );
  } catch {
    // JSON エラーは上の検証で報告済み
  }
}
