import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

/**
 * Single-file build for publishing a playable page.
 *
 * The owner cannot reach GitHub from their phone, so `npm run artifact`
 * produces one self-contained HTML file that can be hosted anywhere - no
 * toolchain, no server, no code splitting.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@kit': fileURLToPath(new URL('../arcade-kit', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    outDir: 'dist-artifact',
    // One chunk, everything inlined: the output is inlined into HTML afterwards.
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      output: { inlineDynamicImports: true, entryFileNames: 'bundle.js' },
    },
  },
});
