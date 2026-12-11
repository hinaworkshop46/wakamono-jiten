/**
 * 固定 20 タグ。words.json の tags は日本語表記、URL は ASCII slug。
 * URL は /tag/<slug>/。
 */
export const TAGS = [
  { slug: 'sns', name: 'SNS' },
  { slug: 'ningen-kankei', name: '人間関係' },
  { slug: 'kanjou', name: '感情' },
  { slug: 'aizuchi', name: '相づち' },
  { slug: 'net-yougo', name: 'ネット用語' },
  { slug: 'ryakugo', name: '略語' },
  { slug: 'gaiken', name: '外見' },
  { slug: 'gyaru-go', name: 'ギャル語' },
  { slug: 'jk-go', name: 'JK語' },
  { slug: 'renai', name: '恋愛' },
  { slug: 'shigoto', name: '仕事' },
  { slug: 'fashion', name: 'ファッション' },
  { slug: 'oshi-katsu', name: '推し活' },
  { slug: 'hyouka', name: '評価' },
  { slug: 'meme', name: 'ミーム' },
  { slug: 'gakkou', name: '学校' },
  { slug: 'aori', name: '煽り' },
  { slug: 'kimari-monku', name: '決まり文句' },
  { slug: 'jichou', name: '自嘲' },
  { slug: 'hougen', name: '方言' },
];

const TAG_BY_SLUG = new Map(TAGS.map((tag) => [tag.slug, tag]));
const TAG_BY_NAME = new Map(TAGS.map((tag) => [tag.name, tag]));

export function getTag(slug) {
  return TAG_BY_SLUG.get(slug) ?? null;
}

export function tagByName(name) {
  return TAG_BY_NAME.get(name) ?? null;
}

export function isTag(slug) {
  return TAG_BY_SLUG.has(slug);
}

export function tagPath(slug) {
  return `/tag/${slug}/`;
}
