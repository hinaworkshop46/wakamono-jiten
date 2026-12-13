/**
 * サイト全体の URL / base path ヘルパー。
 * サブパス配信（GitHub Pages の project site）でも壊れないよう、
 * 内部リンクは必ず withBase() を通す。
 */
const rawSiteUrl = process.env.SITE_URL || 'https://hinaworkshop46.github.io';
export const SITE_URL = rawSiteUrl.replace(/\/+$/, '');

const cleanedBasePath = (process.env.BASE_PATH ?? '/wakamono-jiten')
  .trim()
  .replace(/^\/+|\/+$/g, '');
export const BASE_PATH = cleanedBasePath === '' ? '' : '/' + cleanedBasePath;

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

// 词库有实质编辑时随数据维护，不能使用构建时间。
export const DICTIONARY_UPDATED = '2026-12-13';

export const SITE_NAME = '若者言葉ミニ辞典';
export const SITE_NAME_ZH = '日本流行语词典';
