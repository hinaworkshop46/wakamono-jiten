/**
 * 語の現在の位置づけ（status）。ページ URL は持たない（バッジ表示のみ）。
 */
export const STATUSES = [
  {
    slug: '旬',
    label: '旬',
    name: '旬',
    description: '现在还在用',
    color: '#b23a2f',
    bg: '#f8ece9',
  },
  {
    slug: '定番',
    label: '定番',
    name: '定番',
    description: '长期稳定使用',
    color: '#1d4ed8',
    bg: '#dbeafe',
  },
  {
    slug: '死語',
    label: '死語',
    name: '死語',
    description: '已经过时',
    color: '#57534e',
    bg: '#e7e5e4',
  },
];

const STATUS_BY_SLUG = new Map(STATUSES.map((status) => [status.slug, status]));

export const STATUS_SLUGS = STATUSES.map((status) => status.slug);

export function getStatus(slug) {
  return STATUS_BY_SLUG.get(slug) ?? STATUS_BY_SLUG.get('旬');
}

export function isStatus(value) {
  return STATUS_BY_SLUG.has(value);
}
