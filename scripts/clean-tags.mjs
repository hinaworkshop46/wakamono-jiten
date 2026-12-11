#!/usr/bin/env node
/**
 * tags 只保留语义标签：分类、场景、语域。
 * 移除来源/年代/status/buzz/词形等字段值，输出去重词表。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA = resolve(ROOT, 'src/data/words.json');
const OUT = resolve(__dirname, 'tags-vocabulary.json');

const JUNK = [
  /^(19|20)\d{2}(s|年代)?$/i,
  /^\d{2}年代$/,
  /^\d{4}流行语$/,
  /^\d{4}回热$/,
  /^(定番|旬|死語|死语|毎日見る|今バズり中|ちょい古|死語・懐かし|バズ|流行|流行语|流行語|流行语大奖|流行語大賞|年度流行语|旧流行|广告流行|网络流行|中国也流行|泡沫|泡沫期|泡沫经济|年代語)$/,
  /CM|ミーム|業界用語|略語|略语|造語|造词|合成語|和製英語|和制英语|動詞化|动词化|省略|缩略|TV|テレビ|-er|固有名詞|バズ/,
];

function isJunk(tag) {
  return JUNK.some((pattern) => pattern.test(tag));
}

const words = JSON.parse(readFileSync(DATA, 'utf8'));
let removed = 0;
for (const word of words) {
  const before = Array.isArray(word.tags) ? word.tags : [];
  const after = [...new Set(before.filter((tag) => typeof tag === 'string' && tag.trim() && !isJunk(tag)))];
  removed += before.length - after.length;
  word.tags = after;
}
writeFileSync(DATA, `${JSON.stringify(words, null, 2)}\n`);

const counts = {};
for (const word of words) for (const tag of word.tags) counts[tag] = (counts[tag] ?? 0) + 1;
const vocabulary = Object.entries(counts)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
  .map(([tag, count]) => ({ tag, count }));
writeFileSync(
  OUT,
  `${JSON.stringify({ generatedAt: new Date().toISOString(), totalUnique: vocabulary.length, removed, vocabulary }, null, 2)}\n`
);
console.log(`tags: ${Object.keys(counts).length} unique / removed ${removed} → ${OUT}`);
