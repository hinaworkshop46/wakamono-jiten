/**
 * サイト全体の URL / base path ヘルパー。
 * サブパス配信（GitHub Pages の project site）でも壊れないよう、
 * 内部リンクは必ず withBase() を通す。
 */
const rawSiteUrl = process.env.SITE_URL || 'https://hinaworkshop46.github.io';
export const SITE_URL = rawSiteUrl.replace(/\/+$/, '');

const rawBasePath = process.env.BASE_PATH ?? '/wakamono-jiten';
export const BASE_PATH =
  rawBasePath.trim() === '' ? '' : '/' + rawBasePath.replace(/^\/+|\/+$/g, '');

/** サイト内パス（先頭 / 付き、base 無し）を受け取り、base を前置したパスを返す。 */
export function withBase(path = '/') {
  let normalized = String(path);
  if (!normalized.startsWith('/')) normalized = '/' + normalized;
  if (BASE_PATH === '') return normalized;
  if (normalized === BASE_PATH || normalized.startsWith(BASE_PATH + '/')) return normalized;
  return BASE_PATH + normalized;
}

/** base を前置した絶対 URL。canonical / OGP / JSON-LD 用。 */
export function absoluteUrl(path = '/') {
  return SITE_URL + withBase(path);
}

/** ビルド日（YYYY-MM-DD）。ページ下部の「最后更新」に使う。 */
export const BUILD_DATE = new Date().toISOString().slice(0, 10);

export const SITE_NAME = '日本流行語ミニ辞典';
export const SITE_NAME_ZH = '日本流行语小辞典';
export const SITE_TAGLINE =
  '为中文读者编写的日本流行语辞典——每个词都有日文原词、读音、中文意思、中文网络语对照、真实语感和出处。';
