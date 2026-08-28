import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: './', // relative paths so the build works inside a Capacitor webview
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // The shared meta-systems kit, consumed as source rather than a package:
      // no install step, no version skew, and every game sees the same code.
      '@kit': fileURLToPath(new URL('../arcade-kit', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    // Phaser is large; split it so game code caches separately from the engine.
    rollupOptions: {
      output: {
        manualChunks: { phaser: ['phaser'] },
      },
    },
  },
});
