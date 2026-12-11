import { sitemapSections } from '../lib/sitemaps.js';
import { urlsetXml, xmlResponse } from '../lib/sitemap.js';

// /sitemap-pages.xml / sitemap-categories.xml / sitemap-eras.xml / sitemap-words-<n>.xml
export function getStaticPaths() {
  return sitemapSections().map((section) => ({
    params: { section: section.id },
    props: { urls: section.urls },
  }));
}

export const GET = ({ props }) => xmlResponse(urlsetXml(props.urls));
