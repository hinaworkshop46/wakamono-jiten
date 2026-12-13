import { absoluteUrl } from './site.js';
import { KANA_ROWS } from './kana.js';
import { STATUSES, statusPath } from './status.js';
import { CATEGORIES } from './categories.js';
import { ERAS } from './eras.js';
import { TAGS, tagPath } from './tags.js';
import { wordPath, words, wordsByCategory, wordsByEra, wordsByKanaRow, wordsByStatus, wordsByTag } from './words.js';
import { paginate, pagerPath } from './pagination.js';

/**
 * sitemap はセクション別の複数ファイル + sitemap-index で配る。
 * 1 ファイル 50,000 URL 以下（ここでは余裕を見て 45,000）に分割する。
 */
export const SITEMAP_MAX_URLS = 45000;

function lastPageUrl(basePath, totalPages) {
  return Array.from({ length: totalPages }, (_, index) => absoluteUrl(pagerPath(basePath, index + 1)));
}

function wordDetailChunks(size = SITEMAP_MAX_URLS) {
  const chunks = [];
  for (let index = 0; index < words.length; index += size) {
    chunks.push(words.slice(index, index + size));
  }
  return chunks.length > 0 ? chunks : [[]];
}

/** 索引ページ（ホーム・全語一覧の各ページ・五十音行・年代入口・特集）。 */
function pageUrls() {
  const urls = [absoluteUrl('/')];
  urls.push(...lastPageUrl('/words/', paginate(words).length));
  for (const row of KANA_ROWS) {
    const entries = wordsByKanaRow(row.slug);
    if (entries.length === 0) continue; // 空行は noindex なので sitemap にも載せない
    urls.push(...lastPageUrl(`/kana/${row.slug}/`, paginate(entries).length));
  }
  urls.push(absoluteUrl('/era/'));
  urls.push(absoluteUrl('/hot/'));
  urls.push(absoluteUrl('/cn/'));
  urls.push(absoluteUrl('/about/'));
  return urls;
}

function categoryUrls() {
  const urls = [];
  for (const category of CATEGORIES) {
    const entries = wordsByCategory(category.slug);
    urls.push(...lastPageUrl(`/c/${category.slug}/`, paginate(entries).length));
  }
  return urls;
}

function eraUrls() {
  const urls = [];
  for (const era of ERAS) {
    const entries = wordsByEra(era.slug);
    if (entries.length === 0) continue; // noindex の空年代は除外
    urls.push(...lastPageUrl(`/era/${era.slug}/`, paginate(entries).length));
  }
  return urls;
}

function statusUrls() {
  const urls = [];
  for (const status of STATUSES) {
    const entries = wordsByStatus(status.slug);
    if (entries.length === 0) continue;
    urls.push(...lastPageUrl(statusPath(status.alias), paginate(entries).length));
  }
  return urls;
}

function tagUrls() {
  const urls = [];
  for (const tag of TAGS) {
    const entries = wordsByTag(tag.slug);
    if (entries.length === 0) continue;
    urls.push(...lastPageUrl(tagPath(tag.slug), paginate(entries).length));
  }
  return urls;
}

/** sitemap-index に並べるセクション定義（URL は絶対 URL）。 */
export function sitemapSections() {
  const sections = [
    { id: 'pages', urls: pageUrls() },
    { id: 'categories', urls: categoryUrls() },
    { id: 'eras', urls: eraUrls() },
    { id: 'tags', urls: tagUrls() },
    { id: 'status', urls: statusUrls() },
  ];

  wordDetailChunks().forEach((chunk, index) => {
    sections.push({
      id: `words-${index + 1}`,
      urls: chunk.map((word) => absoluteUrl(wordPath(word.slug))),
    });
  });

  return sections;
}

/** sitemap-index が参照するファイル URL。 */
export function sitemapIndexUrls() {
  return sitemapSections().map((section) => absoluteUrl(`/sitemap-${section.id}.xml`));
}
