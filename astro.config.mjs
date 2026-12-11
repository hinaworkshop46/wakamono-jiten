import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

const SITE_URL = (process.env.SITE_URL || 'https://hinaworkshop46.github.io').replace(/\/+$/, '');
const rawBase = process.env.BASE_PATH ?? '/wakamono-jiten';
const BASE_PATH = rawBase.trim() === '' ? '' : '/' + rawBase.replace(/^\/+|\/+$/g, '');

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH || undefined,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [sitemap()],
});
