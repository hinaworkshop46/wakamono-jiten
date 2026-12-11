/**
 * 固定 4 分類。URL は /c/<slug>/。
 * color / bg は分類色標（CSS 変数 --cat-color / --cat-bg として使用）。
 * nameZh / vibe / emoji は画面表示用（中文ラベル・口语说明・アイコン）。
 */
export const CATEGORIES = [
  {
    slug: 'emotion',
    name: '感情・評価',
    nameZh: '情感·评价',
    shortName: '感情・評価',
    description: '喜怒哀楽や物事の評価を表す言葉。',
    vibe: '夸人、吐槽、表达情绪',
    emoji: '💗',
    color: '#e64765',
    bg: '#ffe4ea',
  },
  {
    slug: 'aizuchi',
    name: 'あいづち・返し',
    nameZh: '附和·反应',
    shortName: 'あいづち',
    description: '会話の相槌や、返しの一言。',
    vibe: '接话、刷屏、回消息',
    emoji: '🫧',
    color: '#2f9e8f',
    bg: '#dcf5ef',
  },
  {
    slug: 'sns',
    name: 'SNS・ネット',
    nameZh: 'SNS·网络',
    shortName: 'SNS・ネット',
    description: 'SNS やネット発の言葉、ネット上のノリ。',
    vibe: '网上冲浪专用',
    emoji: '📱',
    color: '#b07a12',
    bg: '#fff1cc',
  },
  {
    slug: 'relation',
    name: '関係・属性',
    nameZh: '人际关系',
    shortName: '関係・属性',
    description: '人との関係や、人の属性を表す言葉。',
    vibe: '朋友、同事、恋爱里的那些词',
    emoji: '🎀',
    color: '#8a63b8',
    bg: '#f0e8fa',
  },
];

const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((category) => [category.slug, category]));
const ALIASES = new Map();
for (const category of CATEGORIES) {
  ALIASES.set(category.slug, category.slug);
  ALIASES.set(category.name, category.slug);
  ALIASES.set(category.shortName, category.slug);
}

/** データ側の表記（slug でも中文表記でも可）を slug に正規化する。 */
export function toCategorySlug(value) {
  return ALIASES.get(String(value).trim()) ?? null;
}

export function getCategory(slug) {
  return CATEGORY_BY_SLUG.get(slug) ?? null;
}
