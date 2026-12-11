#!/usr/bin/env node
/**
 * 第三波バッチ生成。
 *
 * 入力:
 *  - scripts/batches/wave3-selection.json  … 候補（語形・読み・释义・URL など）
 *  - scripts/batches/wave3-overrides.tsv   … 人手で書いた中文解释・短縮語・任意上書き
 *
 * 出力:
 *  - scripts/batches/wave3-zokugo.json
 *  - scripts/batches/wave3-hara.json
 *  - scripts/batches/wave3-reused.json
 *
 * 語彙の意味（meaning_ja）はコーパスの def / 释义段落から作り、中文解释だけを
 * overrides で与える。中文解释は必ず日本語释义を読んで書く（語形から推測しない）。
 *
 * TSV の列:
 *   word <TAB> meaning_zh <TAB> zh_equivalent <TAB> status <TAB> categories
 *        <TAB> nuance <TAB> example1_zh <TAB> example2_zh
 * 空欄可。categories はカンマ区切り（emotion,aizuchi,sns,relation）。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalKey, toHiragana } from '../normalize.mjs';
import { toSlug } from '../lib/romaji.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const CORPUS = process.env.WAKAMONO_CORPUS || '/Users/licht/orca/projects/wakamono-corpus';
function parseArgs(argv) {
  const options = {
    selection: resolve(__dirname, 'wave3-selection.json'),
    overrides: resolve(__dirname, 'wave3-overrides.tsv'),
    prefix: 'wave3',
    data: resolve(ROOT, 'src/data/words.json'),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--selection') options.selection = resolve(argv[++i]);
    else if (arg === '--overrides') options.overrides = resolve(argv[++i]);
    else if (arg === '--prefix') options.prefix = argv[++i];
    else if (arg === '--data') options.data = resolve(argv[++i]);
    else throw new Error(`未知のオプション: ${arg}`);
  }
  return options;
}
const REUSED_PATH = resolve(CORPUS, 'waves/zk80-out-1.json');
const REUSED_PATH_2 = resolve(CORPUS, 'waves/zk80-out-3.json');

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function charLength(value) {
  return Array.from(String(value ?? '').trim()).length;
}

function firstSentence(text, max = 180) {
  const cleaned = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (charLength(cleaned) <= max) return cleaned;
  const cut = cleaned.slice(0, max);
  const punctuation = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('．'), cut.lastIndexOf('.'));
  return (punctuation > 40 ? cut.slice(0, punctuation + 1) : `${cut}…`).trim();
}

function parseOverrides(path) {
  if (!existsSync(path)) {
    console.error(`× overrides が見つかりません: ${path}`);
    process.exit(1);
  }
  const rows = new Map();
  const rowsByVariant = new Map();
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const columns = line.split('\t');
    if (columns.length < 2) {
      console.error(`× overrides ${index + 1} 行目: 列が足りません`);
      process.exit(1);
    }
    const [word, meaningZh, zhEquivalent, status, categories, nuance, ex1, ex2] = columns;
    const value = {
      meaningZh: meaningZh?.trim() ?? '',
      zhEquivalent: zhEquivalent?.trim() ?? '',
      status: status?.trim() ?? '',
      categories: categories?.trim() ?? '',
      nuance: nuance?.trim() ?? '',
      examplesZh: [ex1?.trim() ?? '', ex2?.trim() ?? ''],
    };
    rows.set(word.trim(), value);
    for (const part of word.split(/[・/]/)) {
      const key = canonicalKey(part);
      if (key && !rowsByVariant.has(key)) rowsByVariant.set(key, value);
    }
  }
  rows.byVariant = rowsByVariant;
  return rows;
}

function lookupOverride(overrides, word) {
  if (overrides.has(word)) return overrides.get(word);
  const key = canonicalKey(String(word).split(/[・/]/)[0]);
  return overrides.byVariant?.get(key) ?? null;
}

function inferPos(entry) {
  const word = String(entry.word ?? '');
  const kind = String(entry.kind ?? '');
  const chars = Array.from(word);

  if (/フレーズ|決まり文句|構文|慣用句|挨拶|掛け声/.test(kind)) return 'フレーズ';
  if (/[〇〜]/.test(word) || (chars.length >= 10 && /[はがをにでと]/.test(word))) return 'フレーズ';
  if (/動詞|サ変/.test(kind)) return '動詞';
  if (/形容詞|形容動詞/.test(kind)) return '形容詞';
  if (/略語|略称/.test(kind)) return '名詞（略語）';

  // 漢字を含む語・カタカナ語は、kind に動詞/形容詞と書かれていない限り名詞扱い。
  if (/[\u4e00-\u9fff]/u.test(word) || /^[\u30a1-\u30f6ー]+$/u.test(word)) return '名詞';
  // ひらがなだけの語は語尾で動詞/形容詞を推定。
  if (/[うくすつぬぶむぐずる]$/u.test(word)) return '動詞';
  if (/い$/u.test(word)) return '形容詞';
  return '名詞';
}

const CATEGORY_RULES = [
  ['sns', /(ネット|SNS|Twitter|X |インスタ|TikTok|動画|アプリ|ゲーム|オンライン|掲示板|ブログ|メール|LINE|配信|ミーム|バズ|サイト|AI|スマホ|携帯|カメラ|写真|プリクラ)/i],
  ['emotion', /(かわいい|可愛い|好き|嫌い|キモ|うざ|ムカ|感動|エモ|笑|面白|悲し|嬉し|恥ずかし|怖|怒|評価|褒|貶|感情|気持ち|癒や|つら|しんど|不安|幸せ)/],
  ['aizuchi', /(あいづち|相槌|返し|返事|呼びかけ|掛け声|挨拶|決まり文句|フレーズ|構文|ツッコミ|ボケ)/],
  ['relation', /(人|者|世代|友達|仲間|彼氏|彼女|夫|妻|女性|男性|女子|男子|上司|部下|ファン|オタク|族|カップル|恋人|親|子|家族|友)/],
];

function inferCategories(entry) {
  const text = `${entry.word} ${entry.kind ?? ''} ${entry.meaning_ja ?? ''} ${entry.gloss ?? ''}`;
  const categories = new Set();
  for (const [slug, pattern] of CATEGORY_RULES) {
    if (pattern.test(text)) categories.add(slug);
  }
  if (categories.size === 0) categories.add('relation');
  return [...categories];
}

function inferStatusZokugo(entry) {
  const text = `${entry.meaning_ja} ${entry.expl ?? ''}`;
  if (/(死語|使われなくな|現在では使わ|今では使わ|廃れ|すたれ)/.test(text)) return '死語';
  if (/(現在も|今も|定番|広く使われ|一般に定着|普通に使)/.test(text)) return '定番';
  if (entry.era === '1980s' || entry.era === '1990s') return '死語';
  if (entry.era === '2000s') return '死語';
  if (entry.era === '2010s') return '定番';
  if (entry.era === '2020s') return '定番';
  return '旬';
}

const RISK_RULES = [
  [/放送禁止|差別|卑蔑|下ネタ|性行為|暴力|ヤクザ|不良|罵|嘲|見下/, '原词带贬义或冒犯性，正式场合和对不熟的人避免使用。'],
  [/若者言葉|JK語|JC語|コギャル|ギャル/, '年轻人/学生用语，语感轻，正式场合不宜。'],
  [/ネット|SNS|掲示板|ブログ/, '网络用语，线下或正式场合少用。'],
];

function autoNuance(entry) {
  const text = `${entry.kind ?? ''} ${entry.meaning_ja ?? ''}`;
  const risk = RISK_RULES.find(([pattern]) => pattern.test(text))?.[1] ?? '无明显冒犯性，按普通口语使用即可。';
  const status = {
    死語: '已基本不用，属于死语，只在怀旧或解释旧词时出现。',
    定番: '长期稳定使用，语感中性。',
    旬: '现在仍在使用，热度较高。',
  }[entry.status];
  return `${status}${risk}`;
}

const EXAMPLE_TEMPLATES = {
  emotion: [
    { ja: (word) => `「${word}」って、まさに今の気分だわ。`, zh: (word) => `“${word}”，正是我现在的心情。` },
    { ja: (word) => `そんなこと言われたら「${word}」ってなるよ。`, zh: (word) => `被这么说，当然会“${word}”啊。` },
  ],
  aizuchi: [
    { ja: (word) => `「${word}」って返せばいい？`, zh: (word) => `回一句“${word}”就行吗？` },
    { ja: (word) => `会話で「${word}」が出てきたけど、どういう意味？`, zh: (word) => `聊天里冒出“${word}”，是什么意思？` },
  ],
  sns: [
    { ja: (word) => `SNSで「${word}」って見かけたけど、何のこと？`, zh: (word) => `在 SNS 上看到“${word}”，那是什么？` },
    { ja: (word) => `「${word}」、最近タイムラインでよく流れてくる。`, zh: (word) => `最近时间线上常刷到“${word}”。` },
  ],
  relation: [
    { ja: (word) => `「${word}」って、今でも使う言葉なの？`, zh: (word) => `“${word}”现在还有人用吗？` },
    { ja: (word) => `彼のこと「${word}」って呼ぶの、ちょっと抵抗あるな。`, zh: (word) => `叫他“${word}”，有点别扭。` },
  ],
};

function zokugoExamples(entry, overrides) {
  const category = entry.categories[0] ?? 'relation';
  const templates = EXAMPLE_TEMPLATES[category] ?? EXAMPLE_TEMPLATES.relation;
  return templates.map((template, index) => ({
    ja: template.ja(entry.word),
    zh: overrides.examplesZh[index] || template.zh(entry.word),
  }));
}

function haraExamples(entry, overrides) {
  const source = entry.examples.slice(0, 2);
  const templates = EXAMPLE_TEMPLATES[entry.categories[0] ?? 'relation'] ?? EXAMPLE_TEMPLATES.relation;
  const examples = source.map((example, index) => ({
    ja: example.ja,
    zh: overrides.examplesZh[index] || templates[index % templates.length].zh(entry.word),
  }));
  if (examples.length === 0) {
    return templates.map((template) => ({ ja: template.ja(entry.word), zh: template.zh(entry.word) }));
  }
  return examples;
}

function buildZokugo(entry, group, overrides) {
  const era = entry.year
    ? `${Math.floor(entry.year / 10) * 10}s`
    : entry.inferEra;
  const confidence = entry.year ? 'exact' : 'inferred';
  let meaningJa = firstSentence(entry.def);
  if (charLength(meaningJa) < 12) {
    meaningJa = `「${entry.word}」は${meaningJa.replace(/。$/, '')}を指す俗語。`;
  }
  const result = {
    slug: entry.slug,
    word: entry.word,
    kana: entry.kana,
    romaji: entry.romaji,
    pos: inferPos(entry),
    categories: [],
    meaning_zh: overrides.meaningZh,
    meaning_ja: meaningJa,
    zh_equivalent: overrides.zhEquivalent,
    nuance: '',
    examples: [],
    first_seen: entry.year ? `${entry.year}年頃` : `${era.slice(0, 4)}年代頃`,
    era,
    eraConfidence: confidence,
    status: '',
    sourceUrl: entry.url,
    sources: [
      { title: `俗語辞典「${entry.word}」`, url: entry.url, kind: 'entry' },
      { title: '日本語俗語辞書（トップ）', url: 'http://zokugo-dict.com/', kind: 'index' },
    ],
    related: [],
    tags: [],
  };
  result.status = overrides.status || inferStatusZokugo(result);
  result.categories = overrides.categories
    ? overrides.categories.split(',').map((value) => value.trim()).filter(Boolean)
    : inferCategories(result);
  result.nuance = overrides.nuance || autoNuance(result);
  result.examples = zokugoExamples(result, overrides);
  result.tags = [
    era,
    ...String(entry.kind ?? '')
      .split(/[、,，/]/)
      .map((tag) => tag.trim())
      .filter((tag) => tag && tag !== '－'),
    result.status,
    ...result.categories,
  ];
  result.tags = [...new Set(result.tags)];
  return result;
}

function buildHara(entry, overrides) {
  const era = entry.year === '2026' ? '2026' : '2020s';
  const result = {
    slug: entry.slug,
    word: entry.word,
    kana: entry.kana,
    romaji: entry.romaji,
    pos: inferPos(entry),
    categories: [],
    meaning_zh: overrides.meaningZh,
    meaning_ja: firstSentence(entry.meaning),
    zh_equivalent: overrides.zhEquivalent,
    nuance: '',
    examples: [],
    first_seen: entry.year ? `${entry.year}年頃` : '2020年代頃',
    era,
    eraConfidence: 'exact',
    status: '',
    sourceUrl: entry.url,
    sources: [
      { title: `原田英語「${entry.word}」`, url: entry.url, kind: 'entry' },
      { title: '原田英語 日本語の新語・JK語（索引）', url: 'https://www.haradaeigo.com/slang/ja', kind: 'index' },
    ],
    related: [],
    tags: [],
  };
  result.status = overrides.status || (() => {
    const buzz = String(entry.buzz ?? '');
    if (buzz.includes('死語')) return '死語';
    if (buzz === '旬' || buzz.includes('バズ') || buzz.includes('毎日')) return '旬';
    return '定番';
  })();
  result.categories = overrides.categories
    ? overrides.categories.split(',').map((value) => value.trim()).filter(Boolean)
    : inferCategories({ ...result, meaning_ja: `${entry.meaning} ${entry.gloss ?? ''} ${entry.word}` });
  result.nuance = overrides.nuance || (() => {
    const allowed = entry.allowed || '';
    const risk = allowed.includes('下品') || allowed.includes('失礼')
      ? '带冒犯性，别对不熟的人或上级用。'
      : allowed.includes('友達')
        ? '朋友之间可用，对上级或正式场合避免。'
        : '谁都能用，语感轻松。';
    return `${risk}${result.status === '死語' ? '现在已基本不用，属于怀旧词。' : ''}`;
  })();
  result.examples = haraExamples(
    { ...entry, categories: result.categories },
    overrides
  );
  result.tags = [
    era,
    entry.buzz || '',
    ...(String(entry.meaning).includes('JK語') ? ['JK語'] : []),
    ...(String(entry.meaning).includes('JC語') ? ['JC語'] : []),
    result.status,
    ...result.categories,
  ].filter(Boolean);
  result.tags = [...new Set(result.tags)];
  return result;
}

function enrichReused(raw, sourceIndex, usedSlugs) {
  const source = sourceIndex.get(canonicalKey(raw.word)) ?? sourceIndex.get(canonicalKey(raw.kana));
  if (!source) return null;
  const entry = {
    slug: raw.slug,
    word: raw.word,
    kana: raw.kana,
    romaji: raw.romaji,
    pos: raw.pos,
    categories: raw.categories,
    meaning_zh: raw.meaning_zh,
    meaning_ja: raw.meaning_ja,
    zh_equivalent: raw.zh_equivalent || '—',
    nuance: raw.nuance,
    examples: raw.examples,
    first_seen: raw.first_seen || (source.era ? `${source.era}年頃` : '1980年代頃'),
    era: raw.era || '1980s',
    eraConfidence: 'exact',
    status: raw.status || '死語',
    sourceUrl: source.url,
    sources: [
      { title: `俗語辞典「${raw.word}」`, url: source.url, kind: 'entry' },
      { title: '日本語俗語辞書（トップ）', url: 'http://zokugo-dict.com/', kind: 'index' },
    ],
    related: raw.related ?? [],
    tags: [...new Set([...(raw.tags ?? []), raw.era || '1980s', raw.status || '死語'])],
  };
  entry.slug = uniqueSlug(entry.slug, usedSlugs);
  return entry;
}

function uniqueSlug(candidate, usedSlugs) {
  let slug = String(candidate || 'word').replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (!slug) slug = 'word';
  if (!usedSlugs.has(slug)) {
    usedSlugs.add(slug);
    return slug;
  }
  let index = 2;
  while (usedSlugs.has(`${slug}-${index}`)) index += 1;
  usedSlugs.add(`${slug}-${index}`);
  return `${slug}-${index}`;
}

/**
 * 新規エントリの related を、既存語彙の同分類から 2 件だけ自動で付ける。
 * 既存 slug しか指さないので、merge で 1 件スキップされても dangling にならない。
 * 手で差し替えたい場合は batch 生成後に related を編集すればよい。
 */
function assignRelated(outputs, existingWords) {
  const pool = existingWords.filter((entry) => entry && entry.slug && Array.isArray(entry.categories));
  for (const entries of Object.values(outputs)) {
    for (const entry of entries) {
      if (Array.isArray(entry.related) && entry.related.length > 0) continue;
      const category = (entry.categories ?? [])[0];
      const candidates = pool
        .filter((candidate) => candidate.slug !== entry.slug && (candidate.categories ?? []).includes(category))
        .sort((a, b) => String(a.kana ?? '').localeCompare(String(b.kana ?? ''), 'ja'));
      const picked = [];
      for (const candidate of candidates) {
        if (picked.includes(candidate.slug)) continue;
        picked.push(candidate.slug);
        if (picked.length >= 2) break;
      }
      entry.related = picked;
    }
  }
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`× ${error.message}`);
    process.exit(1);
  }
  const selection = readJson(options.selection);
  const overrides = parseOverrides(options.overrides);
  const existingWords = readJson(options.data);
  const usedSlugs = new Set(existingWords.map((entry) => entry.slug));

  const allWords = readJson(resolve(CORPUS, 'raw/zokugo/all-words.json'));
  const sourceIndex = new Map();
  for (const source of allWords) {
    sourceIndex.set(canonicalKey(source.word), source);
    const reading = source.reading || '';
    if (reading) sourceIndex.set(canonicalKey(reading), source);
  }

  const missing = [];
  const outputs = { zokugo: [], hara: [], reused: [] };

  const groups = [
    ['zokugo1980', 'zokugo'],
    ['zokugo1990', 'zokugo'],
    ['zokugo2000', 'zokugo'],
    ['zokugo2010', 'zokugo'],
    ['zokugoInferred', 'zokugo'],
  ];

  for (const [group, kind] of groups) {
    for (const entry of selection[group] ?? []) {
      const override = lookupOverride(overrides, entry.word);
      if (!override || !override.meaningZh) {
        missing.push(`${group}: ${entry.word}`);
        continue;
      }
      const built = kind === 'zokugo' ? buildZokugo(entry, group, override) : buildHara(entry, override);
      built.slug = uniqueSlug(built.slug, usedSlugs);
      built.added_in = options.prefix;
      outputs[kind].push(built);
    }
  }

  for (const entry of selection.hara ?? []) {
    const override = lookupOverride(overrides, entry.word);
    if (!override || !override.meaningZh) {
      missing.push(`hara: ${entry.word}`);
      continue;
    }
    const built = buildHara(entry, override);
    built.slug = uniqueSlug(built.slug, usedSlugs);
    built.added_in = options.prefix;
    outputs.hara.push(built);
  }

  for (const path of [REUSED_PATH, REUSED_PATH_2]) {
    if (!existsSync(path)) continue;
    for (const raw of readJson(path)) {
      if (existingWords.some((word) => canonicalKey(word.word) === canonicalKey(raw.word))) continue;
      const enriched = enrichReused(raw, sourceIndex, usedSlugs);
      if (enriched) {
        enriched.added_in = options.prefix;
        outputs.reused.push(enriched);
      }
    }
  }

  assignRelated(outputs, existingWords);

  if (missing.length > 0) {
    console.error(`× overrides が足りません（${missing.length} 件）`);
    for (const item of missing) console.error(`  - ${item}`);
    process.exit(1);
  }

  for (const [kind, entries] of Object.entries(outputs)) {
    const path = resolve(__dirname, `${options.prefix}-${kind}.json`);
    writeFileSync(path, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
    console.log(`${kind}: ${entries.length} 件 → ${path}`);
  }
  console.log(
    `合計 ${outputs.zokugo.length + outputs.hara.length + outputs.reused.length} 件（既存 ${existingWords.length} → ${
      existingWords.length + outputs.zokugo.length + outputs.hara.length + outputs.reused.length
    }）`
  );
}

main();
