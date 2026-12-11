/**
 * 初出年代（era）。URL は /era/<slug>/。
 * feature は一覧ページ用の一行説明（編集メモ）。
 */
export const ERAS = [
  {
    slug: '1980s',
    label: '1980s',
    name: '1980 年代',
    feature: '泡沫经济前后，不良文化、ギャル語与电视造词最活跃的十年。',
    color: '#c2452d',
    bg: '#ffe9e2',
  },
  {
    slug: '1990s',
    label: '1990s',
    name: '1990 年代',
    feature: '泡沫经济末期，ギャル語与夸张说法在年轻人中流行。',
    color: '#b07a12',
    bg: '#fff1cc',
  },
  {
    slug: '2000s',
    label: '2000s',
    name: '2000 年代',
    feature: '手机与网络留言板把新词从小圈子带到全国。',
    color: '#2f9e8f',
    bg: '#dcf5ef',
  },
  {
    slug: '2010s',
    label: '2010s',
    name: '2010 年代',
    feature: 'SNS 与智能手机普及，缩略语和相槌在时间线上扩散。',
    color: '#e64765',
    bg: '#ffe4ea',
  },
  {
    slug: '2020s',
    label: '2020s',
    name: '2020 年代',
    feature: '短视频与梗文化加速造词，语气比词义更重要。',
    color: '#8a63b8',
    bg: '#f0e8fa',
  },
  {
    slug: '2026',
    label: '2026',
    name: '2026 年',
    feature: '2026 年新出现或重新进入视野的说法，仍在观察中。',
    color: '#d93b5b',
    bg: '#ffe1e7',
  },
];

const ERA_BY_SLUG = new Map(ERAS.map((era) => [era.slug, era]));
const ERA_ORDER = new Map(ERAS.map((era, index) => [era.slug, index]));

export const ERA_SLUGS = ERAS.map((era) => era.slug);

export function getEra(slug) {
  return ERA_BY_SLUG.get(slug) ?? null;
}

export function isEra(value) {
  return ERA_BY_SLUG.has(value);
}

/** 年代の新旧比較用。未知は -1（最古扱い）。 */
export function eraRank(slug) {
  return ERA_ORDER.get(slug) ?? -1;
}

export function eraPath(slug) {
  return `/era/${slug}/`;
}
