/**
 * 一覧ページのページ分割ユーティリティ。
 * 4,000 語規模でも 1 ページが肥大化しないよう、全一覧ページで同じ規則を使う。
 * URL は「1 ページ目 = ディレクトリそのもの」「2 ページ目以降 = /page/<n>/」。
 */
export const PAGE_SIZE = 100;

/** 配列を pageSize 件ずつに分割する。0 件なら空配列（空ページは作らない）。 */
export function paginate(items, pageSize = PAGE_SIZE) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const pages = [];
  for (let index = 0; index < items.length; index += pageSize) {
    pages.push(items.slice(index, index + pageSize));
  }
  return pages;
}

export function pageCount(total, pageSize = PAGE_SIZE) {
  return total > 0 ? Math.ceil(total / pageSize) : 0;
}

/** basePath（末尾 / 付き）とページ番号から URL パスを作る。 */
export function pagerPath(basePath, page) {
  const normalized = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return page <= 1 ? normalized : `${normalized}page/${page}/`;
}

/** ページ内の通し番号（1 始まり）。 */
export function pageRange(page, total, pageSize = PAGE_SIZE) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return { from, to };
}

/** ページ番号リスト（1, 2, …, 現在±1, …, 最終）。省略記号は null で表す。 */
export function pagerItems(current, total) {
  if (total <= 1) return [];
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const numbers = [...wanted]
    .filter((value) => Number.isInteger(value) && value >= 1 && value <= total)
    .sort((a, b) => a - b);
  const items = [];
  let previous = 0;
  for (const number of numbers) {
    if (previous && number - previous > 1) items.push(null);
    items.push(number);
    previous = number;
  }
  return items;
}
