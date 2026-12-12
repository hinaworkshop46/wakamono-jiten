import { defineConfig } from 'astro/config';

const SITE_URL = (process.env.SITE_URL || 'https://hinaworkshop46.github.io').replace(/\/+$/, '');
const cleanedBase = (process.env.BASE_PATH ?? '/wakamono-jiten')
  .trim()
  .replace(/^\/+|\/+$/g, '');
const BASE_PATH = cleanedBase === '' ? '' : '/' + cleanedBase;

// sitemap は src/pages/sitemap-*.xml.js でセクション別に生成する
// （語彙 4,000 件規模でも 50,000 URL/ファイルを超えないよう自前で分割）。
export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH || undefined,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
