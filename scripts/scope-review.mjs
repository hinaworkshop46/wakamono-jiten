#!/usr/bin/env node
/**
 * 全库准入筛查：按「只收若者言葉/ネット用語/SNS語/JK語/年度流行語；作品/人物可收但标 scope」
 * 的规则，给每条词一个 verdict（slang / work / person / general）和理由。
 *
 * 输出 scripts/scope-review.json。general 条目应在数据里删除，或标 scope=general 且不生成词条页。
 * 本脚本只读，不修改 words.json；删除/标注由人工或修复脚本完成。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA = resolve(ROOT, 'src/data/words.json');
const OUT = resolve(__dirname, 'scope-review.json');

// 已确认的普通词/一般惯用句：不是若者語、ネット語、年度流行語，也不是作品/人物。
const GENERAL = new Map([
  ['nekowokaburu', '「猫を被る」是普通惯用句，不是流行语。'],
  ['komike', 'コミケ是 1975 年起的一般同人展会简称，不是年度流行语。'],
  ['soccer', 'サッカー是普通名词，不是流行语。'],
  ['kanshasai', '感謝祭是美国/加拿大的普通节日词，不是日本流行语。'],
]);

const WORK = new Set([
  'chiikawa','choukaguyahime','hiroaka','kuresin','rocket-dan','doramakuin','bakuretsu',
  'bakuretsu-aishiteru','shanhaiganidansu','chikinbanana','mosi-mosi','earopikurusu','yes-tokyo','nantokanare',
]);
const PERSON = new Set(['darvish','murakamisama','shootaimu','futiififutii']);

const SLANG_MARKERS = /(2026|流行語|流行语|SNS|ネット|ネットスラング|若者|JK|JC|ギャル|コギャル|俗語|略語|造語|ミーム|TikTok|インスタ|Twitter|X|ブログ|掲示板|動画|推し活|アイドル|オタク|不良|ヤンキー|新語|時事|流行|死語|定番|年度|バズ|SNS語|ネット語)/i;

const words = JSON.parse(readFileSync(DATA, 'utf8'));
const entries = [];
const counts = { slang: 0, work: 0, person: 0, general: 0 };
const removed = [];

for (const [slug, reason] of GENERAL) {
  const word = words.find((entry) => entry.slug === slug);
  if (!word) {
    removed.push({ slug, word: null, verdict: 'general', reason, present: false });
    continue;
  }
  entries.push({
    word: word.word,
    slug,
    currentCategories: word.categories ?? [],
    verdict: 'general',
    reason,
    present: true,
  });
  counts.general += 1;
}

for (const word of words) {
  if (GENERAL.has(word.slug)) continue;
  let verdict = 'slang';
  let reason = 'zokugo/原田英语流行语来源，含若者語/ネット語/年度流行語/圈层语标记';
  if (word.scope === 'work' || WORK.has(word.slug)) {
    verdict = 'work';
    reason = '作品名/角色名/曲名，按 scope=work 收录';
  } else if (word.scope === 'person' || PERSON.has(word.slug)) {
    verdict = 'person';
    reason = '艺人/选手等特定人物，按 scope=person 收录';
  } else if (word.scope === 'general') {
    verdict = 'general';
    reason = '数据里标了 scope=general';
  } else if (!SLANG_MARKERS.test(`${word.word} ${word.meaning_ja} ${word.nuance} ${(word.tags ?? []).join(' ')}`)) {
    // 没有 slang 标记也不直接判 general，避免误删 1990s 流行语；默认 slang，理由写弱信号。
    reason = '缺少显式 slang 标记，但来源为俗语辞典/原田英语；保守判 slang，建议人工复核';
  }
  entries.push({
    word: word.word,
    slug: word.slug,
    currentCategories: word.categories ?? [],
    verdict,
    reason,
    present: true,
  });
  counts[verdict] += 1;
}

const payload = {
  generatedAt: new Date().toISOString(),
  criteria: '只收若者言葉/ネット用語/SNS語/JK語/年度流行語；作品/人物可收但标 scope；普通词/一般惯用句判 general',
  total: entries.length,
  counts,
  removed,
  entries: entries.sort((a, b) => a.verdict.localeCompare(b.verdict) || a.slug.localeCompare(b.slug)),
};
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`scope-review: ${payload.total} 条 → ${OUT}`);
console.log(`  slang ${counts.slang} / work ${counts.work} / person ${counts.person} / general ${counts.general}`);
