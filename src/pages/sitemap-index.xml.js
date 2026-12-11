import { sitemapIndexUrls } from '../lib/sitemaps.js';
import { sitemapIndexXml, xmlResponse } from '../lib/sitemap.js';

// /sitemap-index.xml — セクション別 sitemap の索引。
export const GET = () => xmlResponse(sitemapIndexXml(sitemapIndexUrls()));
