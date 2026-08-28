import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './', // relative paths so the build also works inside a Capacitor webview
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // The shared meta-systems kit. Wired now so it costs nothing later, but
      // NOT used yet — whether Shardfall's save/ads/IAP/leaderboard come from
      // here or are written fresh under `src/systems/` is an open question in
      // STATUS.md, and M0 does not build any of them either way.
      '@kit': fileURLToPath(new URL('../arcade-kit', import.meta.url)),
    },
  },
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Shardfall',
        short_name: 'Shardfall',
        lang: 'th',
        display: 'fullscreen',
        orientation: 'portrait',
        background_color: '#08060c',
        theme_color: '#08060c',
      },
    }),
  ],
});
