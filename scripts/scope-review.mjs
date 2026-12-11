#!/usr/bin/env node
/**
 * 全库准入判定：slang / work / person / general。
 * basis 必须引用具体信号（zokugo 的 kind/era、原田的 buzz、scope、tags），不能写同一句盖章。
 *
 * 输出 scripts/scope-review.json：
 *   word / slug / currentCategories / verdict / basis / recommendation / present
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalKey } from './normalize.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA = resolve(ROOT, 'src/data/words.json');
const CORPUS = process.env.WAKAMONO_CORPUS || '/Users/licht/orca/projects/wakamono-corpus';
const OUT = resolve(__dirname, 'scope-review.json');

// general：普通名词/动词/惯用句/社会用语，已从 words.json 删除。
const GENERAL = new Map([
  ['nekowokaburu', ['猫を被る', '一般惯用句：kind=－ / era=1900年頃，长期存在，非流行语']],
  ['komike', ['コミケ', '一般同人展会简称：kind=－ / era=1975年頃，非年度流行语']],
  ['kanshasai', ['感謝祭', '普通节日词：kind=－ / era=1990年頃，非日本流行语']],
  ['dankainosedai', ['団塊の世代', '普通人口世代称呼：kind=－ / era=昭和時代～']],
  ['aikata', ['相方', '普通名词（搭档/另一半）：kind=－ / era=昭和時代～']],
  ['akaten', ['赤点', '普通学校用语（不及格分）：kind=－ / era=昭和時代～']],
  ['gakusai', ['学祭', '普通校园缩写：kind=略語 / era=昭和時代～']],
  ['hinshuku', ['顰蹙', '普通书面词：kind=－ / era=昭和時代～，非若者語']],
  ['jukujo', ['熟女', '普通成人词：kind=－ / era=昭和時代～']],
  ['ameyoko', ['アメ横', '地名/商店街名：kind=固有名詞の俗称、地名 / era=昭和時代']],
  ['kanpe', ['カンペ', '普通业界简称：kind=TV・ラジオ・出版関連の用語 / era=昭和時代']],
  ['kateinaibekkyo', ['家庭内別居', '社会/婚姻用语：kind=－ / era=昭和時代']],
  ['jijitsukon', ['事実婚', '法律/社会用语：kind=－ / era=1990年代']],
  ['shikon', ['試婚', '社会/婚恋用语：kind=－ / era=1990年代']],
  ['kaikon', ['開婚', '社会/婚恋用语：kind=－ / era=1990年代']],
  ['soccer', ['サッカー', '普通名词：kind=－ / era=2002年（明治時代～）']],
  ['ippatsuya', ['一発屋', '普通名词（一曲成名）：kind=－ / era=昭和時代～']],
  ['ojamamushi', ['お邪魔虫', '普通名词/惯用：kind=－ / era=昭和時代～']],
  ['uguisujou', ['うぐいす嬢', '普通职业称呼：kind=比喩語 / era=昭和時代～']],
  ['inkare', ['インカレ', '普通校园缩写：kind=略語・和製英語 / era=昭和時代～']],
  ['ajito', ['アジト', '普通名词（藏身处）：kind=略語 / era=不明（昭和時代～？）']],
  ['oora', ['オーラ', '普通外来词（气场）：kind=カタカナ英語 / era=昭和時代末～']],
  ['akogi', ['アコギ', '普通乐器缩写：kind=略語 / era=昭和時代～']],
  ['akachin', ['赤チン', '旧家庭药品名：kind=略語 / era=昭和時代～']],
  ['inugui', ['犬食い', '普通吃相词：kind=－ / era=昭和時代～']],
  ['poisute', ['ポイ捨て', '普通社会词（乱扔）：kind=略語 / era=2002年（昭和時代）']],
  ['gizajuu', ['ギザ十', '硬币通称/杂学：kind=－ / era=2003年（昭和時代～）']],
]);

// 协调者点名的 33 条里，保留/逐条判定的条目。
const JUDGMENTS = new Map([
  ['ageman', ['slang', 'keep', 'keep：kind=－ / era=1990年（江戸時代～），作为性俗语保留']],
  ['geroo', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，圈层贬称']],
  ['dachikou', ['slang', 'keep', 'keep：kind=略語 / era=1981年（明治時代～），不良/朋友 slang']],
  ['mukatsuku', ['slang', 'keep', 'keep：kind=－ / era=1982年（江戸時代～），协调者指示保留']],
  ['hokoten', ['slang', 'keep', 'keep：kind=略語 / era=昭和時代～（1983年），1980s 街头文化']],
  ['mendoi', ['slang', 'keep', 'keep：kind=－ / era=1983年（江戸時代～），1980s 若者语']],
  ['kanizoku', ['slang', 'keep', 'keep：kind=－ / era=昭和時代，旅行/学生 slang']],
  ['kamoru', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，俗语动词']],
  ['gariben', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，学生 slang']],
  ['kantetsu', ['slang', 'keep', 'keep：kind=－ / era=昭和時代，学生 slang']],
  ['urabanchou', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，不良文化']],
  ['unchan', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，职业昵称']],
  ['ukeru', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，艺能/若者 slang']],
  ['osenchi', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，昭和若者语']],
  ['aapaa', ['slang', 'keep', 'keep：kind=－ / era=昭和時代，骂人 slang']],
  ['akadensha', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，末班车 slang']],
  ['anchoko', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，学生 slang']],
  ['otankonasu', ['slang', 'keep', 'keep：kind=－ / era=昭和時代～，骂人 slang']],
]);

const REMOVED_CATEGORIES = {
  nekowokaburu: ['relation', 'emotion'], komike: ['sns'], kanshasai: ['relation'],
  dankainosedai: ['relation'], aikata: ['relation'], akaten: ['relation'], gakusai: ['relation'],
  hinshuku: ['emotion'], mukatsuku: ['emotion'], jukujo: ['relation'], ameyoko: ['relation'],
  kanpe: ['relation'], kateinaibekkyo: ['relation'], jijitsukon: ['relation'], shikon: ['relation'],
  kaikon: ['relation'], ippatsuya: ['relation'], ojamamushi: ['relation'], uguisujou: ['relation'],
  inkare: ['relation'], ajito: ['relation'], oora: ['relation'], akogi: ['relation'],
  akachin: ['relation'], inugui: ['relation'], poisute: ['relation'], gizajuu: ['relation'],
};

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
function hostOf(url) { try { return new URL(url).host.replace(/^www\./, ''); } catch { return '(invalid)'; } }

const words = readJson(DATA);
let corpus = [];
try { corpus = readJson(resolve(CORPUS, 'raw/zokugo/all-words.json')); } catch { corpus = []; }
const byUrl = new Map(corpus.map((entry) => [entry.url, entry]));
const byWord = new Map(corpus.map((entry) => [canonicalKey(entry.word), entry]));

function zokugoSignal(word) {
  const source = byUrl.get(word.sourceUrl) ?? byWord.get(canonicalKey(word.word));
  if (!source) return null;
  return {
    kind: String(source.kind ?? '－').trim() || '－',
    era: String(source.era ?? '－').trim() || '－',
  };
}

function basisOf(word) {
  const source = hostOf(word.sourceUrl);
  if (source === 'zokugo-dict.com') {
    const signal = zokugoSignal(word);
    if (signal) return `kind=${signal.kind} / era=${signal.era} / source=zokugo-dict.com`;
  }
  if (source === 'haradaeigo.com') {
    return `buzz=${word.buzz || 'n/a'} / status=${word.status || 'n/a'} / first_seen=${word.first_seen} / pos=${word.pos} / source=haradaeigo.com`;
  }
  return `source=${source} / first_seen=${word.first_seen} / pos=${word.pos} / tags=${(word.tags ?? []).join(',') || '(none)'}`;
}

const entries = [];
const counts = { slang: 0, work: 0, person: 0, general: 0 };

for (const [slug, [word, reason]] of GENERAL) {
  const current = words.find((entry) => entry.slug === slug);
  if (current) {
    // 理论上 general 不应还在 words.json；保留时按 general 记，建议删除。
    entries.push({
      word: current.word, slug, currentCategories: current.categories ?? [],
      verdict: 'general', basis: reason, recommendation: 'delete', present: true,
    });
    counts.general += 1;
    continue;
  }
  entries.push({
    word, slug, currentCategories: REMOVED_CATEGORIES[slug] ?? null,
    verdict: 'general', basis: reason, recommendation: 'delete', present: false,
  });
  counts.general += 1;
}

for (const word of words) {
  if (GENERAL.has(word.slug)) continue;
  const judgment = JUDGMENTS.get(word.slug);
  let verdict = 'slang';
  let recommendation = 'keep';
  let basis = basisOf(word);

  if (word.scope === 'work') {
    verdict = 'work'; recommendation = 'mark'; basis = `scope=work / ${basis}`;
  } else if (word.scope === 'person') {
    verdict = 'person'; recommendation = 'mark'; basis = `scope=person / ${basis}`;
  } else if (word.scope === 'general') {
    verdict = 'general'; recommendation = 'delete'; basis = `scope=general / ${basis}`;
  } else if (judgment) {
    [verdict, recommendation, basis] = judgment;
  }
  entries.push({
    word: word.word, slug: word.slug, currentCategories: word.categories ?? [],
    verdict, basis, recommendation, present: true,
  });
  counts[verdict] += 1;
}

const removed = entries.filter((entry) => !entry.present).map((entry) => entry.slug);
const payload = {
  generatedAt: new Date().toISOString(),
  criteria: 'slang=若者/俗語/ネット/SNS/JK/年度流行語/ミーム；work/person=作品/人物并标 scope；general=普通词/惯用句/社会用语，不收',
  total: entries.length,
  currentTotal: words.length,
  counts,
  removed,
  entries: entries.sort((a, b) => a.verdict.localeCompare(b.verdict) || a.slug.localeCompare(b.slug)),
};
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`scope-review: ${entries.length} rows (current ${words.length}) → ${OUT}`);
console.log(`  slang ${counts.slang} / work ${counts.work} / person ${counts.person} / general ${counts.general} (removed ${removed.length})`);
