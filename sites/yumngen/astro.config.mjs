// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// ยืมเงิน.com — IDN domain; canonical host is the punycode form so every
// URL (canonical/sitemap/OG) is byte-stable everywhere. Browsers display
// it as ยืมเงิน.com in Thai locales.
export default defineConfig({
  site: 'https://xn--72c0bwad6gpa8d.com',
  output: 'static',
  trailingSlash: 'always',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
});
