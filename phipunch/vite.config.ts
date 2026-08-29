import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'ผีพันช์',
        short_name: 'ผีพันช์',
        start_url: '.',
        display: 'fullscreen',
        orientation: 'portrait',
        background_color: '#0b0b16',
        theme_color: '#0b0b16',
      },
    }),
  ],
});
