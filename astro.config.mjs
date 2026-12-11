import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { ERAS } from './src/lib/eras.js';

const SITE_URL = (process.env.SITE_URL || 'https://hinaworkshop46.github.io').replace(/\/+$/, '');
const rawBase = process.env.BASE_PATH ?? '/wakamono-jiten';
const BASE_PATH = rawBase.trim() === '' ? '' : '/' + rawBase.replace(/^\/+|\/+$/g, '');

// 語彙データが 0 件の年代ページは noindex にし、sitemap からも外す。
const words = JSON.parse(
  readFileSync(new URL('./src/data/words.json', import.meta.url), 'utf8')
);
const emptyEraPaths = ERAS
  .filter((era) => !words.some((word) => word.era === era.slug))
  .map((era) => `/era/${era.slug}/`);

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH || undefined,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      filter: (page) => !emptyEraPaths.some((path) => page.endsWith(path)),
    }),
  ],
});
