#!/usr/bin/env node
/**
 * 全库准入判定：slang / work / person / general。
 *
 * 规则（协调者 2026-12）:
 *  - slang: 若者言葉・俗語・ネット用語・SNS語・JK語・年度流行語・ミーム
 *  - work / person: 作品名・角色名・艺人名，收但标 scope，且不放入感情/关系分类
 *  - general: 一般名詞・一般動詞・慣用句・社会用語（団塊の世代、赤点、学祭、顰蹙、猫を被る 等）
 *  - 边界：1980s ギャル語源、制服/学校語、業界隠語即使字面普通也属 slang
 *
 * 输出 scripts/scope-review.json：
 *   word / slug / currentCategories / verdict / basis / recommendation / present
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA = resolve(ROOT, 'src/data/words.json');
const OUT = resolve(__dirname, 'scope-review.json');

// 已判定 general、并从 words.json 删除的条目。保留在这里作为审计记录。
const GENERAL = new Map([
  ['nekowokaburu', ['猫を被る', '一般慣用句（first_seen 1900年頃），不是流行语']],
  ['komike', ['コミケ', '一般同人展会简称（1975 年起），不是年度流行语']],
  ['kanshasai', ['感謝祭', '美国/加拿大普通节日词，不是日本流行语']],
  ['dankainosedai', ['団塊の世代', '普通人口世代称呼（社会用語）']],
  ['aikata', ['相方', '普通名词（搭档/另一半），非若者語']],
  ['akaten', ['赤点', '普通学校用语（不及格分）']],
  ['gakusai', ['学祭', '普通校园简称（学园祭）']],
  ['hinshuku', ['顰蹙', '普通书面词（皱眉/招人反感）']],
  ['mukatsuku', ['むかつく', '普通口语动词（生气/不爽）']],
  ['jukujo', ['熟女', '普通成人词（成熟女性）']],
  ['ameyoko', ['アメ横', '地名/商店街名，不是流行语']],
  ['kanpe', ['カンペ', '普通业界简称（提词板/小抄）']],
  ['kateinaibekkyo', ['家庭内別居', '社会/婚姻用语，不是若者語']],
  ['jijitsukon', ['事実婚', '法律/社会用语，不是流行语']],
  ['shikon', ['試婚', '社会/婚恋用语，不是流行语']],
  ['kaikon', ['開婚', '社会/婚恋用语，不是流行语']],
  ['soccer', ['サッカー', '普通名词，不是流行语']],
]);

const REMOVED_CATEGORIES = {
  nekowokaburu: ['relation', 'emotion'],
  komike: ['sns'],
  kanshasai: ['relation'],
  dankainosedai: ['relation'],
  aikata: ['relation'],
  akaten: ['relation'],
  gakusai: ['relation'],
  hinshuku: ['emotion'],
  mukatsuku: ['emotion'],
  jukujo: ['relation'],
  ameyoko: ['relation'],
  kanpe: ['relation'],
  kateinaibekkyo: ['relation'],
  jijitsukon: ['relation'],
  shikon: ['relation'],
  kaikon: ['relation'],
};

const SLANG_MARKERS = /(若者|俗語|ネット|SNS|JK|JC|ギャル|コギャル|ミーム|TikTok|インスタ|Twitter|X|ブログ|掲示板|動画|推し|アイドル|オタク|不良|ヤンキー|新語|流行語|流行|死語|定番|バズ|年度|業界|隠語|略語|造語|合成語|和製英語|カタカナ語|顔文字|擬音|方言|学校|学生|制服|恋愛|婚活|キャバ|ホスト|ゲーム|アニメ|漫画|曲|歌詞|ダンス)/i;

function hostOf(url) {
  try { return new URL(url).host.replace(/^www\./, ''); } catch { return '(invalid)'; }
}

const words = readJson(DATA);
const entries = [];
const counts = { slang: 0, work: 0, person: 0, general: 0 };

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }

for (const [slug, [word, reason]] of GENERAL) {
  const current = words.find((entry) => entry.slug === slug);
  entries.push({
    word: current?.word ?? word,
    slug,
    currentCategories: current?.categories ?? REMOVED_CATEGORIES[slug] ?? null,
    verdict: 'general',
    basis: reason,
    recommendation: 'delete',
    present: Boolean(current),
  });
  counts.general += 1;
}

for (const word of words) {
  if (GENERAL.has(word.slug)) continue;
  const tags = (word.tags ?? []).join(' ');
  const source = hostOf(word.sourceUrl);
  const basis = `source: ${source}; first_seen: ${word.first_seen}; tags: ${tags || '(none)'}`;

  let verdict = 'slang';
  let recommendation = 'keep';
  let reason = basis;
  if (word.scope === 'work') {
    verdict = 'work';
    recommendation = 'mark';
    reason = `scope=work; ${basis}`;
  } else if (word.scope === 'person') {
    verdict = 'person';
    recommendation = 'mark';
    reason = `scope=person; ${basis}`;
  } else if (word.scope === 'general') {
    verdict = 'general';
    recommendation = 'delete';
    reason = `scope=general; ${basis}`;
  } else if (!SLANG_MARKERS.test(`${word.word} ${word.meaning_ja} ${word.nuance} ${tags}`)) {
    reason = `弱い slang 信号（无显式标记，但来源为俗语词典/原田英语）; ${basis}`;
  }
  entries.push({
    word: word.word,
    slug: word.slug,
    currentCategories: word.categories ?? [],
    verdict,
    basis: reason,
    recommendation,
    present: true,
  });
  counts[verdict] += 1;
}

const payload = {
  generatedAt: new Date().toISOString(),
  criteria: 'slang=若者/俗語/ネット/SNS/JK/年度流行語/ミーム；work/person=作品/人物并标 scope；general=普通词/惯用句/社会用语，不收',
  total: entries.length,
  currentTotal: words.length,
  counts,
  removed: entries.filter((entry) => !entry.present).map((entry) => entry.slug),
  entries: entries.sort((a, b) => a.verdict.localeCompare(b.verdict) || a.slug.localeCompare(b.slug)),
};
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`scope-review: ${entries.length} rows (current ${words.length}) → ${OUT}`);
console.log(`  slang ${counts.slang} / work ${counts.work} / person ${counts.person} / general ${counts.general} (removed ${payload.removed.length})`);
