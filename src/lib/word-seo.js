/**
 * 词条页的 title / description 生成。
 *
 * 中文赛道：标题以中文疑问句开头，先给「是什么意思」，再给一句中文白话，
 * 最后才是站点信息。描述沿用现有短释，补上读音和 LINE 例句。
 *
 * 这里只处理展示文案，不读写 words.json，不改变任何词条内容。
 */

const HAN = /\p{Unified_Ideograph}/u;

/** 分类 → meta description 里自然带出的中文查询词。 */
const CATEGORY_QUERY = {
  sns: '日本网络用语',
  emotion: '日本流行语',
  relation: '日本年轻人用语',
  aizuchi: '日本年轻人用语',
  'SNS・ネット': '日本网络用语',
  'SNS·网络': '日本网络用语',
  '感情・評価': '日本流行语',
  '情感·评价': '日本流行语',
  '関係・属性': '日本年轻人用语',
  '人际关系': '日本年轻人用语',
  'あいづち・返し': '日本年轻人用语',
  '附和·反应': '日本年轻人用语',
};

/**
 * 没有人工短释时的短释：与 words.js 的 shortDefinition 保持一致。
 * 单独放一份，避免 word-seo.js 依赖 words.js 造成循环引用。
 */
function shortGloss(entry) {
  if (entry.short_definition_zh) return String(entry.short_definition_zh).trim();
  const equivalent = String(entry.zh_equivalent ?? '').trim();
  if (equivalent && equivalent !== entry.word && HAN.test(equivalent) && !/^[…~〜]/.test(equivalent)) {
    return equivalent;
  }
  return String(entry.meaning_zh ?? '').split(/(?<=。)/)[0].trim();
}

/** 去掉引号，两侧是英文/数字时补一个空格，避免 App「Discord」粘成 AppDiscord。 */
function stripQuotes(text) {
  return String(text ?? '')
    .replace(/(?<=[A-Za-z0-9])[「」『』“”"]/g, ' ')
    .replace(/[「」『』“”"](?=[A-Za-z0-9])/g, ' ')
    .replace(/[「」『』“”"]/g, '');
}

/** 去掉引号、句末标点与多余空格。 */
function tidy(text) {
  return stripQuotes(text)
    .replace(/\s+/g, ' ')
    .replace(/[。、，,；;：:！!？?…～~—\-·]+$/u, '')
    .trim();
}

/**
 * 把 zh_equivalent 拆成可用于标题的中文短句。
 * 「cosplay（角色扮演）」这类外文＋中文括注取括注；
 * 「离谱（褒贬两用）」这类中文＋语气括注只取外层。
 */
function equivalentCandidates(entry) {
  const word = String(entry.word ?? '').trim();
  const list = [];
  const push = (value) => {
    const text = tidy(value);
    if (!text || !HAN.test(text)) return;
    if (text === word) return;
    if (Array.from(text).length > 28) return;
    if (list.includes(text)) return;
    list.push(text);
  };

  for (const raw of String(entry.zh_equivalent ?? '').split(/\s*[\/／|｜]\s*/)) {
    const part = raw.trim();
    if (!part) continue;
    const wrapped = part.match(/^(.*?)[（(]([^）)]*)[）)]\s*$/);
    const outer = tidy(wrapped ? wrapped[1] : part);
    const inner = wrapped ? tidy(wrapped[2]) : '';
    if (outer && HAN.test(outer) && outer !== word) push(outer);
    else push(inner);
  }

  return list;
}

/** 按句读切分，但不切断「」『』（）这些括号里的内容。 */
function splitClauses(text) {
  const out = [];
  let buffer = '';
  let depth = 0;
  const opens = '「『（(“';
  const closes = '」』）)”';
  for (const char of String(text ?? '')) {
    if (opens.includes(char)) depth += 1;
    if (closes.includes(char)) depth = Math.max(0, depth - 1);
    if (depth === 0 && /[。！？；;，,、]/.test(char)) {
      if (buffer.trim()) out.push(buffer.trim());
      buffer = '';
      continue;
    }
    buffer += char;
  }
  if (buffer.trim()) out.push(buffer.trim());
  return out;
}

const META_LEAD = /^(是指|表示|形容|用来|用于|来自|原意是|原意|意思是|意思为|指|即|所谓|是)/u;

/** 没有中文对照可用时，从现有释义里取第一个完整分句。 */
function fallbackGloss(entry) {
  const clauses = splitClauses(shortGloss(entry))
    .map((value) => tidy(value).replace(META_LEAD, '').trim())
    .map((value) => tidy(value))
    .filter((value) => value && HAN.test(value) && value !== entry.word);

  const usable = clauses.filter((value) => Array.from(value).length >= 3 && Array.from(value).length <= 40);
  if (usable.length > 0) return usable[0];
  if (clauses.length > 0) {
    return clauses.slice().sort((a, b) => Array.from(a).length - Array.from(b).length)[0];
  }
  return '日本流行语里的说法';
}

/**
 * 没有合适中文对照、或自动取句读起来别扭的少数词条，给一句人工标题白话。
 * 只影响 title，不影响词条正文和 description。
 */
const TITLE_GLOSS_OVERRIDES = {
  'u-hi': '乌龙茶兑烧酒的简称',
  aiueongaku: '把五十音开头凑成字数限制的网络迷因',
  chikinbanana: '只唱 chicken 和 banana 的洗脑舞曲',
  majikami: '真的神、太感谢了',
  sankou: '择偶时要求高收入、高学历、高身高',
  'sannai-zoku': '用三个「不会」讽刺婴儿潮一代',
  'sagyou-otoko': '用五个「さ」行词开头概括理想男性外表',
  chattojiipiitii: '能用自然语言对话的 AI 工具',
  kyodaijishinkeikai: '南海海槽地震中更严重的一档警戒',
  epe: '《Apex Legends》的日本简称',
  eeesuemuaaru: '耳朵和大脑发麻的放松音视频',
  piipiieepii: '既是洗脑神曲也是一种不安全密码习惯',
  himonoonna: '懒得谈恋爱、生活怎么方便怎么来的女生',
  karyoku: '对某件事投入的热情和战斗力',
  reishoukei: '对别人的认真冷眼旁观的人',
  jiraikei: '黑粉配色、病娇可爱的风格',
  tanshokujoshi: '只穿米白浅灰等淡色的女生',
  kesshokukan: '妆容透出的健康血色',
  zense: 'VTuber 换角色前用的旧身份',
  suikouhada: '水润发亮的韩式皮肤',
  'suchiiru-karaa': '用「钢领」指产业机器人',
  aitaan: '离开家乡去别处工作',
  'jimo-gi': '在家附近活动时穿的便服',
  'shaka-pan': '走路会沙沙响的尼龙运动裤',
  arigirisu: '工作和玩都全力投入的人',
  honmei: '最支持的那一个',
  kyodaijishinchuui: '南海海槽地震后的提醒档',
  'pele-hantei': '模拟考被打上 D、E 这类低档',
  rt: '转发，或日语首字母缩写',
  atm: '也指日语首字母暗号',
  yakiu: '故意把「野球」写成「やきう」的玩梗',
  jakee: '广岛一带「因为……」的方言',
  'tai-ari': '对战时说的「谢谢指教」',
  zaurusu: '接在小失误后面的搞笑语尾',
  kaiwai: '某个圈子还是同好圈',
  ganguro: '晒黑或涂黑底妆的辣妹',
  tanukihamouoshimaidesu: '本狸已经废了、我完蛋了的卖萌版',
};

/** 标题里的中文白话一句（以问号收尾）。 */
export function titleGloss(entry) {
  const override = TITLE_GLOSS_OVERRIDES[entry.slug];
  if (override) return `${override}？`;
  const candidates = equivalentCandidates(entry);
  const usable = candidates.filter((value) => Array.from(value).length <= 24);

  if (usable.length >= 2) {
    const [first, second] = usable;
    if (Array.from(first + second).length <= 30) return `${first}还是${second}？`;
    return `${first}？`;
  }
  if (usable.length === 1) {
    const only = usable[0];
    return Array.from(only).length <= 3 ? `中文里就是「${only}」？` : `${only}？`;
  }
  if (candidates.length > 0) {
    return `${candidates.slice().sort((a, b) => Array.from(a).length - Array.from(b).length)[0]}？`;
  }
  return `${fallbackGloss(entry)}？`;
}

/** 词条页 <title>。原词在前，中文疑问句紧跟其后。 */
export function wordTitle(entry) {
  return `「${entry.word}」是什么意思？${titleGloss(entry)}｜日本年轻人用语·读音·LINE例句`;
}

/** 极少数短释带占位符或过长时，给 description 首句一个可读版本。 */
const DESCRIPTION_HEAD_OVERRIDES = {
  kaiwai: '某个圈子或同好圈。',
  'sannai-zoku': '用三个「不会」讽刺婴儿潮一代。',
};

/** description 的首句：沿用短释，停在完整分句上。 */
function descriptionSentence(text, max = 40) {
  const source = String(text ?? '').trim();
  if (!source) return '';
  if (Array.from(source).length <= max) {
    return /[。！？]$/.test(source) ? source : `${source}。`;
  }

  let summary = '';
  for (const clause of splitClauses(source)) {
    const next = summary ? `${summary}，${clause}` : clause;
    if (Array.from(next).length > max) break;
    summary = next;
  }
  if (summary) return `${summary.trim()}。`;

  // 首个分句本身就太长：按字截断，保留完整语义开头。
  return `${Array.from(source).slice(0, max - 1).join('')}…`;
}

/** 词条页 <meta name="description">，不超过 80 个汉字。 */
export function metaDescription(entry) {
  const categoryKey = entry.categorySlugs?.[0] ?? entry.categories?.[0] ?? '';
  const query = CATEGORY_QUERY[categoryKey] ?? '日本流行语';
  const kana = String(entry.kana ?? '').trim();
  const head = DESCRIPTION_HEAD_OVERRIDES[entry.slug] ?? descriptionSentence(shortGloss(entry));
  return `「${entry.word}」${head}${query}，读音 ${kana}，附 LINE 聊天例句。`;
}
