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
 *
 * 2026-12 审计追加:
 *  - era 与 first_seen 主年代一致（复合值/1980s 前需 era_basis）
 *  - status 与来源 buzz 映射一致；first_seen 早于 2024 不标旬（除非 status_basis）
 *  - romaji 由 kana 生成；缩写/英文/符号写 romaji_kind
 *  - pos 统一为日文词性
 *  - examples.ja ≤ 30 字、日语占比正常
 *  - 新规词条至少 2 个来源、至少 1 个词条级页面
 *  - 历史单一来源只计数，不一次性失败
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { ERAS } from '../src/lib/eras.js';
import { STATUSES } from '../src/lib/status.js';
import { canonicalKey } from './normalize.mjs';
import { kanaToRomaji } from './lib/romaji.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = resolve(__dirname, '../src/data/words.json');
const HEAT_PATH = resolve(__dirname, '../src/data/heat.json');
const RELEVANCE_PATH = resolve(__dirname, 'dialogue-relevance.json');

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
  'eraConfidence',
];
const OPTIONAL_STRING_FIELDS = ['eraConfidence'];
const ERA_CONFIDENCE = new Set(['exact', 'inferred']);
const ROMAJI_KINDS = new Set(['acronym', 'english', 'symbol', 'legacy']);
const ALLOWED_POS = new Set([
  '名詞', '動詞', '形容詞', '形容動詞', '副詞', '感動詞',
  '接尾辞', '慣用句', 'フレーズ', '擬音語', '方言', '顔文字',
]);
const ALLOWED_TAGS = new Set([
  '人間関係', '感情', '評価', '煽り', '自嘲', '相づち', '恋愛', '仕事', '学校', '外見',
  'ファッション', 'SNS', 'ネット用語', 'ミーム', '推し活', 'ギャル語', 'JK語', '略語', '方言', '決まり文句',
]);

const CHINESE_WORD_RE = /(大叔|姑娘|老板|朋友|帅哥|小姐姐|厉害|可爱|好看|加油|无语|咋|啥|蛮|贼)/;

const ALLOWED_SCOPES = new Set(['slang', 'work', 'person', 'general', 'net', 'sns']);
const ERA_ORDER = ['1980s', '1990s', '2000s', '2010s', '2020s', '2026'];
const inferredShifts = [];
const BUZZ_STATUS = {
  '今バズり中': '旬',
  '毎日見る': '定番',
  '定番': '定番',
  '死語・懐かし': '死語',
  'ちょい古': '定番',
};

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
const historicalSingleSource = [];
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


/**
 * first_seen から最初の年代を取る。複合値（括弧・複数年代）は compound=true。
 * 1980 年より前は本站の年代下限 1980s に寄せる（era_basis 必須）。
 * 解析できない値（「20世紀」等）は null。
 */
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

function japaneseRatio(value) {
  const chars = Array.from(String(value ?? ''));
  if (chars.length === 0) return 0;
  const japanese = chars.filter((char) => /[\u3041-\u3096\u30a1-\u30f6\u4e00-\u9fff]/u.test(char)).length;
  return japanese / chars.length;
}

function eraDistance(a, b) {
  const left = ERA_ORDER.indexOf(a);
  const right = ERA_ORDER.indexOf(b);
  if (left === -1 || right === -1) return 99;
  return Math.abs(left - right);
}

function sourceIsEntryUrl(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.host.replace(/^www\./, '');
    const path = parsed.pathname;
    if (host === 'zokugo-dict.com') return path.split('/').filter(Boolean).length >= 2;
    if (host === 'haradaeigo.com') return path.startsWith('/slang/ja/') && decodeURIComponent(path).length > '/slang/ja/'.length + 1;
    return true;
  } catch {
    return false;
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
    if (/。的意思，是日本年轻人用语|（日本年轻人用语）$/.test(entry.meaning_zh)) {
      fail(`${at}: meaning_zh 含机械拼接的尾句`);
    }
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
  if (typeof entry.meaning_ja === 'string' && /グルメ/.test(entry.meaning_ja)) {
    fail(`${at}: meaning_ja 不得包含「グルメ」（疑似误插入，应写「言葉」或具体类别）`);
  }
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

  if (entry.romaji_kind !== undefined && !ROMAJI_KINDS.has(entry.romaji_kind)) {
    fail(`${at}: romaji_kind は acronym / english / symbol / legacy のいずれか（実際: "${entry.romaji_kind}"）`);
  }

  // 年代一致性: era = first_seen の主年代。複合値は era_basis で明示する。
  const firstSeenEra = parseFirstSeenEra(entry.first_seen);
  if (firstSeenEra) {
    const allowedByBasis = Boolean(entry.era_basis) && (firstSeenEra.compound || firstSeenEra.year < 1980);
    if (entry.eraConfidence === 'exact') {
      if (entry.era !== firstSeenEra.era && !allowedByBasis) {
        fail(
          `${at}: era "${entry.era}" 与 first_seen "${entry.first_seen}" 的主年代 "${firstSeenEra.era}" 不一致；` +
            'exact 必须完全一致，复数值请写 era_basis'
        );
      }
    } else if (entry.eraConfidence === 'inferred') {
      const distance = eraDistance(entry.era, firstSeenEra.era);
      if (distance > 1 && !allowedByBasis) {
        fail(
          `${at}: inferred 的 era "${entry.era}" 与 first_seen 主年代 "${firstSeenEra.era}" 相差超过 1 个年代`
        );
      } else if (distance === 1) {
        inferredShifts.push({ slug: entry.slug, word: entry.word, era: entry.era, firstSeenEra: firstSeenEra.era });
        warn(`${at}: inferred era "${entry.era}" 与 first_seen 主年代 "${firstSeenEra.era}" 相差 1 个年代（已列入报告）`);
      }
    }
    if (firstSeenEra.compound && !entry.era_basis) {
      fail(`${at}: first_seen 是复合值，需要 era_basis 说明取哪个年代`);
    }
  } else if (!entry.era_basis) {
    warn(`${at}: first_seen "${entry.first_seen}" 无法解析年代，且没有 era_basis`);
  }

  // 状态一致性: 来源バズ度优先；first_seen 早于 2024 不得标「旬」。
  if (entry.buzz !== undefined && entry.buzz !== '') {
    const expected = BUZZ_STATUS[entry.buzz];
    if (expected && entry.status !== expected) {
      if (entry.status_basis) warn(`${at}: buzz "${entry.buzz}" 与 status "${entry.status}" 不同（status_basis 已说明）`);
      else fail(`${at}: buzz "${entry.buzz}" 应对应 status "${expected}"（実際: "${entry.status}"）`);
    }
    if (entry.buzz === 'ちょい古' && !entry.status_basis) {
      fail(`${at}: buzz 为ちょい古时必须写 status_basis（人工复核）`);
    }
  }
  if (firstSeenEra && firstSeenEra.year < 2024 && entry.status === '旬' && !entry.status_basis) {
    fail(`${at}: first_seen 早于 2024 不得标「旬」，除非 status_basis 说明回热`);
  }

  // 罗马字回推: kana → romaji。缩写/英文/符号走白名单。
  if (!entry.romaji_kind && typeof entry.kana === 'string') {
    const expectedRomaji = kanaToRomaji(entry.kana);
    if (entry.romaji !== expectedRomaji) {
      fail(`${at}: romaji "${entry.romaji}" 与 kana 生成值 "${expectedRomaji}" 不一致（缩写请写 romaji_kind）`);
    }
  }

  // pos 统一为日文词性枚举，禁止简体中文混写。
  if (typeof entry.pos === 'string') {
    if (/[词叹动惯缀语专]/u.test(entry.pos)) {
      fail(`${at}: pos 混用了简体中文「${entry.pos}」，请统一为日文词性`);
    } else if (!ALLOWED_POS.has(entry.pos)) {
      fail(`${at}: pos 「${entry.pos}」不在允许的日文词性枚举内`);
    }
    if (entry.pos_sub !== undefined) {
      if (typeof entry.pos_sub !== 'string' || entry.pos_sub.trim() === '') {
        fail(`${at}: pos_sub 必须是非空字符串`);
      } else if (/[词叹动惯缀语专]/u.test(entry.pos_sub)) {
        fail(`${at}: pos_sub 混用了简体中文「${entry.pos_sub}」`);
      }
    }
  }

  // 准入 scope: 作品/人物显式标注；general 普通词不允许入库。
  if (entry.scope !== undefined) {
    if (!ALLOWED_SCOPES.has(entry.scope)) {
      fail(`${at}: scope 必须是 ${[...ALLOWED_SCOPES].join(' / ')} 之一（実際: "${entry.scope}"）`);
    }
    if (entry.scope === 'general') {
      fail(`${at}: scope=general 的普通词不应进入流行语库`);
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
      if (typeof example.ja === 'string') {
        const length = Array.from(example.ja).length;
        if (length > 30) {
          fail(`${at}: examples[${i}].ja は 30 文字以内（実際: ${length} 文字）`);
        }
        if (CHINESE_WORD_RE.test(example.ja)) {
          fail(`${at}: examples[${i}].ja に中国語の混入「${example.ja.match(CHINESE_WORD_RE)[0]}」`);
        }
        if (japaneseRatio(example.ja) < 0.35) {
          fail(`${at}: examples[${i}].ja が日本語として不自然（英字/記号が多すぎる）`);
        }
        if (/^(私は|僕は|あなたは)/u.test(example.ja)) {
          warn(`${at}: examples[${i}].ja が教科書的（「私は…」）です`);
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

  // 来源冗余: 新規（eraConfidence あり）は 2 条以上、うち 1 条は詞条级。
  // 歴史 671 条の単一来源はここでは失敗にせず、最後に件数だけ報告する。
  if (entry.added_in && entry.added_in !== 'legacy') {
    if (!Array.isArray(entry.sources) || entry.sources.length < 2) {
      fail(`${at}: 新規词条至少需要 2 个来源（実際: ${entry.sources?.length ?? 0}）`);
    } else if (!entry.sources.some((source) => source.kind === 'entry' || sourceIsEntryUrl(source.url))) {
      fail(`${at}: 新規词条至少需要 1 个词条级页面来源（不是榜单/列表页）`);
    }
    if (Array.isArray(entry.sources) && entry.sources[0]?.url !== entry.sourceUrl) {
      warn(`${at}: sources[0].url 与 sourceUrl 不一致`);
    }
  } else if (Array.isArray(entry.sources) && entry.sources.length < 2) {
    historicalSingleSource.push(entry.slug);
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
    if (entry.tags.length > 3) {
      fail(`${at}: tags は 3 個以内です（実際: ${entry.tags.length}）`);
    }
    entry.tags.forEach((tag, i) => {
      if (typeof tag !== 'string' || tag.trim() === '') {
        fail(`${at}: tags[${i}] が空です`);
      } else if (!ALLOWED_TAGS.has(tag)) {
        fail(`${at}: tags[${i}] 「${tag}」は許可された 20 タグ外です`);
      }
    });
  }

  // dialogue: 任意。あれば 2–4 輪、from は other/me、ja/zh 必須、目標語が 1 回以上。
  if (entry.dialogue !== undefined) {
    if (!Array.isArray(entry.dialogue) || entry.dialogue.length < 2 || entry.dialogue.length > 4) {
      fail(`${at}: dialogue は 2–4 輪の配列が必要です`);
    } else {
      let mentioned = false;
      const placeholder = entry.word.includes('〇〇');
      const parts = placeholder ? entry.word.split('〇〇').filter((part) => part.length >= 2) : [];
      // 「・」で並列した表記（例: ブリッコ・ぶりっ子）は、会話文にどれか 1 つの
      // 変体（2 文字以上）が出ていれば目標語として認める。比較前に trim する。
      // 1 文字変体まで許すと「族」等が普通の会話に紛れて誤通過するため、〇〇 の
      // parts と同じく 2 文字以上に限定する。該当が無ければ完全一致に回落する。
      const variants =
        !placeholder && entry.word.includes('・')
          ? entry.word.split('・').map((part) => part.trim()).filter((part) => part.length >= 2)
          : [];
      const targets = placeholder ? parts : variants.length > 0 ? variants : [entry.word];
      entry.dialogue.forEach((turn, i) => {
        if (!turn || typeof turn !== 'object') {
          fail(`${at}: dialogue[${i}] がオブジェクトではありません`);
          return;
        }
        if (!['other', 'me'].includes(turn.from)) {
          fail(`${at}: dialogue[${i}].from は other/me のみ（実際: ${turn.from}）`);
        }
        if (typeof turn.ja !== 'string' || turn.ja.trim() === '') {
          fail(`${at}: dialogue[${i}].ja が空です`);
        } else if (turn.ja.length > 30) {
          fail(`${at}: dialogue[${i}].ja が 30 字超（${turn.ja.length}）`);
        }
        if (typeof turn.ja === 'string' && CHINESE_WORD_RE.test(turn.ja)) {
          fail(`${at}: dialogue[${i}].ja に中国語の混入「${turn.ja.match(CHINESE_WORD_RE)[0]}」`);
        }
        if (typeof turn.zh !== 'string' || turn.zh.trim() === '') {
          fail(`${at}: dialogue[${i}].zh が空です`);
        }
        if (typeof turn.ja === 'string' && placeholder && turn.ja.includes('〇〇')) {
          fail(`${at}: dialogue[${i}].ja に「〇〇」が残っています`);
        }
        if (typeof turn.ja === 'string' && targets.some((target) => target !== '' && turn.ja.includes(target))) {
          mentioned = true;
        }
      });
      if (!mentioned) {
        fail(`${at}: dialogue に目標語「${entry.word}」が 1 回も出ていません`);
      }
    }
  }

  // risk_level / risk_note: 任意。付けるなら両方。
  if (entry.risk_level !== undefined) {
    if (!['安全', '注意', '失礼'].includes(entry.risk_level)) {
      fail(`${at}: risk_level は 安全/注意/失礼 のいずれか（実際: ${entry.risk_level}）`);
    }
    if (entry.risk_note !== undefined && (typeof entry.risk_note !== 'string' || entry.risk_note.trim() === '')) {
      fail(`${at}: risk_note が空です`);
    }
  }
});

// dialogue の同一文チェック（同一词条内の重複 + 跨词条の重複）
const dialogueOwners = new Map();
data.forEach((entry, index) => {
  if (!entry || !Array.isArray(entry.dialogue)) return;
  const at = `[${index}] ${entry.slug ?? '(slug なし)'}`;
  const seen = new Set();
  for (const turn of entry.dialogue) {
    if (!turn || typeof turn.ja !== 'string') continue;
    const ja = turn.ja.trim();
    if (seen.has(ja)) {
      fail(`${at}: dialogue 内で同じ文が重複しています「${ja}」`);
    }
    seen.add(ja);
    const owner = dialogueOwners.get(ja);
    if (owner) {
      fail(`${at}: dialogue の文が他词条と重複しています「${ja}」← ${owner}`);
    } else {
      dialogueOwners.set(ja, at);
    }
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
if (existsSync(RELEVANCE_PATH)) {
  try {
    const rel = JSON.parse(readFileSync(RELEVANCE_PATH, 'utf8'));
    const rows = Array.isArray(rel) ? rel : rel.rows ?? [];
    const fails = rows.filter((r) => r.verdict === 'fail').length;
    console.log(`  対話 relevance: ${fails} fail / ${rows.length} audited（不阻断）`);
  } catch {
    // JSON エラーは上の検証で報告済み
  }
}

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

if (inferredShifts.length > 0) {
  console.warn(`! inferred 年代偏移 ${inferredShifts.length} 条（±1 个年代，已允许并列入报告）`);
  for (const shift of inferredShifts.slice(0, 10)) {
    console.warn(`  - ${shift.slug}: era ${shift.era} / first_seen ${shift.firstSeenEra}`);
  }
}

if (historicalSingleSource.length > 0) {
  console.warn(
    `! 历史单一来源: ${historicalSingleSource.length} 条（新规已要求 2 条；存量不一次性补齐）`
  );
  console.warn(`  例: ${historicalSingleSource.slice(0, 10).join(', ')}${historicalSingleSource.length > 10 ? ' …' : ''}`);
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
