/**
 * 固定 4 分類。URL は /c/<slug>/。
 * color は分類色標（CSS 変数 --cat-color として使用）。
 */
export const CATEGORIES = [
  {
    slug: 'emotion',
    name: '感情・評価',
    shortName: '感情・評価',
    description: '喜怒哀楽や物事の評価を表す言葉。',
    color: '#b45309',
    bg: '#fef3c7',
  },
  {
    slug: 'aizuchi',
    name: 'あいづち・返し',
    shortName: 'あいづち',
    description: '会話の相槌や、返しの一言。',
    color: '#0f766e',
    bg: '#ccfbf1',
  },
  {
    slug: 'sns',
    name: 'SNS・ネット',
    shortName: 'SNS・ネット',
    description: 'SNS やネット発の言葉、ネット上のノリ。',
    color: '#1d4ed8',
    bg: '#dbeafe',
  },
  {
    slug: 'relation',
    name: '関係・属性',
    shortName: '関係・属性',
    description: '人との関係や、人の属性を表す言葉。',
    color: '#7c3aed',
    bg: '#ede9fe',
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
