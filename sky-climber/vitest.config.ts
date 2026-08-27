import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // The shared meta-systems kit, consumed as source rather than a package:
      // no install step, no version skew, and every game sees the same code.
      '@kit': fileURLToPath(new URL('../arcade-kit', import.meta.url)),
    },
  },
  test: {
    setupFiles: ['./tests/setup.ts'],
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
