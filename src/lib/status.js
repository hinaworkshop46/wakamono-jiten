/**
 * 語の現在の位置づけ（status）。ページ URL は持たない（バッジ表示のみ）。
 * 色は brief のステータス徽标仕様：旬=珊瑚粉底 / 定番=薄荷底 / 死語=灰底。
 */
export const STATUSES = [
  {
    slug: '旬',
    alias: 'shun',
    label: '旬',
    name: '旬',
    description: '现在还在用',
    color: '#d93b5b',
    bg: '#ffe1e7',
  },
  {
    slug: '定番',
    alias: 'teiban',
    label: '定番',
    name: '定番',
    description: '长期稳定使用',
    color: '#1f8a79',
    bg: '#d8f4ed',
  },
  {
    slug: '死語',
    alias: 'shigo',
    label: '死語',
    name: '死語',
    description: '已经过时',
    color: '#6f6567',
    bg: '#efeae8',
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

const STATUS_BY_ALIAS = new Map(STATUSES.map((status) => [status.alias, status]));

export function statusPath(alias) {
  return `/status/${alias}/`;
}

export function getStatusByAlias(alias) {
  return STATUS_BY_ALIAS.get(alias) ?? null;
}
