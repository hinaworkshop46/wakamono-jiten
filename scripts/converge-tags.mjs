#!/usr/bin/env node
/**
 * tags 收敛为固定 20 个日文短标签。
 * 输出 scripts/tags-mapping.json：旧 tag → 新 tag / dropped，及映射后每个新 tag 的词条数。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA = process.env.WAKAMONO_DATA || resolve(ROOT, 'src/data/words.json');
const OUT = process.env.WAKAMONO_TAG_OUT || resolve(__dirname, 'tags-mapping.json');

const ALLOWED = [
  '人間関係', '感情', '評価', '煽り', '自嘲', '相づち', '恋愛', '仕事', '学校', '外見',
  'ファッション', 'SNS', 'ネット用語', 'ミーム', '推し活', 'ギャル語', 'JK語', '略語', '方言', '決まり文句',
];

const EXPLICIT = new Map([
  ['relation', '人間関係'], ['人間関係', '人間関係'], ['sns', 'SNS'], ['SNS', 'SNS'],
  ['emotion', '感情'], ['aizuchi', '相づち'], ['相づち', '相づち'],
  ['职场', '仕事'], ['仕事', '仕事'], ['工作', '仕事'], ['上班族', '仕事'], ['职业', '仕事'],
  ['时尚', 'ファッション'], ['ファッション', 'ファッション'], ['穿搭', 'ファッション'], ['服装', 'ファッション'],
  ['恋爱', '恋愛'], ['恋愛', '恋愛'], ['婚恋', '恋愛'], ['婚姻', '恋愛'], ['结婚', '恋愛'], ['离婚', '恋愛'],
  ['辣妹语', 'ギャル語'], ['ギャル語', 'ギャル語'], ['辣妹', 'ギャル語'], ['コギャル語・ギャル関連', 'ギャル語'],
  ['JK語', 'JK語'], ['JK语', 'JK語'], ['JK', 'JK語'], ['JC', 'JK語'], ['女高中生', 'JK語'], ['女子高生', 'JK語'],
  ['略語', '略語'], ['略语', '略語'], ['缩写', '略語'], ['省略', '略語'], ['缩略', '略語'], ['縮略', '略語'],
  ['方言', '方言'], ['关西腔', '方言'], ['関西弁', '方言'],
  ['口头禅', '決まり文句'], ['決まり文句', '決まり文句'], ['问候', '決まり文句'], ['挨拶', '決まり文句'],
  ['家庭', '人間関係'], ['朋友', '人間関係'], ['恋爱?', '恋愛'],
  ['情绪', '感情'], ['感情', '感情'], ['感情語', '感情'], ['心理', '感情'],
  ['贬称', '評価'], ['贬义', '評価'], ['評価', '評価'], ['评价', '評価'], ['批评', '評価'], ['称赞', '評価'],
  ['外貌', '外見'], ['外見', '外見'], ['容姿', '外見'], ['体型', '外見'], ['美容', '外見'], ['美甲', '外見'],
  ['推し活', '推し活'], ['追星', '推し活'], ['偶像', '推し活'], ['アイドル', '推し活'], ['粉丝', '推し活'],
  ['游戏', null], ['动漫', null], ['漫画', null], ['动画', null], ['影视', null], ['电视剧', null], ['综艺', null],
  ['美食', null], ['饮食', null], ['料理', null], ['甜点', null], ['酒', null], ['便利店', null],
  ['AI', null], ['IT', null], ['手机', null], ['携帯', null], ['メール', null], ['电话', null],
  ['社会', null], ['社会现象', null], ['社会问题', null], ['社会新闻', null], ['经济', null], ['政治', null],
  ['健康', null], ['医疗', null], ['育儿', null], ['教育', null], ['儿童', null], ['中年男性', null], ['中年女性', null],
  ['游戏', null], ['舞蹈', null], ['音乐', null], ['电影', null], ['电视', null], ['媒体', null], ['メディア', null],
  ['商品', null], ['品牌', null], ['企业', null], ['服务', null], ['应用', null], ['科技', null],
  ['若者言葉', null], ['若者語', null], ['若者', null], ['年轻人', null], ['Z世代', null], ['世代', null],
]);

const RULES = [
  ['恋愛', /恋|婚活|相亲|约会|告白|失恋|情侣|男女关系|结婚|离婚|婚礼/i],
  ['仕事', /职场|仕事|工作|上班|职业|打工|副业|创业|公司|上司|同事|客户|会议|加班|工资|跳槽|辞职|面试|简历|远程办公|业界|行业|OL|就业|无业|兼职/i],
  ['学校', /学校|学生|校园|大学|高中|初中|小学|老师|社团|文化祭|运动会|修学旅行|毕业|入学|考试|学习|教育|学校言葉/i],
  ['外見', /外貌|外見|容姿|脸|身材|体型|美容|化妆|美甲|发型|减肥|上镜|表情/i],
  ['ファッション', /时尚|ファッション|穿搭|服装|发型|美妆/i],
  ['推し活', /推し|追星|偶像|アイドル|粉丝|演唱会|周边|应援|オタク|御宅|宅/i],
  ['ギャル語', /ギャル|辣妹|コギャル/i],
  ['JK語', /JK|JC|女高中生|女子高生|女子中学生/i],
  ['略語', /略語|略语|缩写|省略|缩略/i],
  ['方言', /方言|関西弁|关西腔/i],
  ['決まり文句', /決まり文句|口头禅|口头语|问候|挨拶|打招呼|寒暄/i],
  ['ミーム', /ミーム|网络梗|梗|迷因|meme|ネタ|玩梗|表情包|颜文字/i],
  ['ネット用語', /网络|ネット|2ちゃんねる|ニコ生|隐语|若者言葉|若者語|ネットスラング/i],
  ['SNS', /SNS|Twitter|TikTok|Instagram|インスタ|LINE|YouTube|直播|短视频|弹幕/i],
  ['煽り', /煽り|挑衅|嘲讽|炎上|攻击|骂|阴阳怪气|挖苦|调侃|吐槽/i],
  ['自嘲', /自嘲|自虐|自黑/i],
  ['評価', /評価|评价|称赞|褒め|贬义|贬称|批评|歧视|偏见|刻板印象/i],
  ['感情', /感情|情绪|心情|喜悦|愤怒|恐惧|惊讶|感动|心理|焦虑|共鸣/i],
  ['人間関係', /人间|人际|家庭|朋友|友達|恋人|情侣|夫妻|亲子|育儿|邻居|社交|人群|称呼|人物|性别|世代/i],
  ['相づち', /相づち|あいづち|附和|返事|感叹词|感叹/i],
];

function mapTag(tag) {
  if (EXPLICIT.has(tag)) return EXPLICIT.get(tag);
  for (const [newTag, pattern] of RULES) if (pattern.test(tag)) return newTag;
  return null;
}

const words = JSON.parse(readFileSync(DATA, 'utf8'));
const oldCounts = {};
for (const word of words) for (const tag of word.tags ?? []) oldCounts[tag] = (oldCounts[tag] ?? 0) + 1;

const mapping = new Map();
for (const tag of Object.keys(oldCounts)) mapping.set(tag, mapTag(tag));

const PRIORITY = [
  'ギャル語', 'JK語', '略語', '方言', '決まり文句',
  '恋愛', '仕事', '学校', '外見', 'ファッション', '推し活',
  '煽り', '自嘲', '評価',
  'ミーム', 'SNS', 'ネット用語',
  '人間関係', '感情', '相づち',
];
const CATEGORY_BASE = { relation: '人間関係', emotion: '感情', aizuchi: '相づち', sns: 'SNS' };
const newCounts = Object.fromEntries(ALLOWED.map((tag) => [tag, 0]));
const dropped = new Set();

for (const word of words) {
  const mapped = new Set();
  for (const tag of word.tags ?? []) {
    const next = mapping.get(tag);
    if (next) mapped.add(next);
    else dropped.add(tag);
  }
  const base = CATEGORY_BASE[word.categories?.[0]] ?? '人間関係';
  const output = [];
  for (const tag of PRIORITY) {
    if (output.length >= 3) break;
    if (mapped.has(tag) && !output.includes(tag)) output.push(tag);
  }
  if (output.length === 0) output.push(base);
  word.tags = output.slice(0, 3);
  for (const tag of word.tags) newCounts[tag] += 1;
}
writeFileSync(DATA, `${JSON.stringify(words, null, 2)}\n`);

const oldTags = Object.entries(oldCounts)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
  .map(([tag, count]) => ({ tag, count, newTag: mapping.get(tag) ?? null }));
writeFileSync(
  OUT,
  `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    allowedTags: ALLOWED,
    oldTagCount: oldTags.length,
    droppedTagCount: oldTags.filter((entry) => !entry.newTag).length,
    newTagCounts: newCounts,
    oldTags,
  }, null, 2)}\n`
);
console.log(`tags: ${oldTags.length} old → ${ALLOWED.length} allowed / dropped ${oldTags.filter((e) => !e.newTag).length}`);
console.log(newCounts);
