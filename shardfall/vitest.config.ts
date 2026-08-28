import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@kit': fileURLToPath(new URL('../arcade-kit', import.meta.url)),
    },
  },
  test: {
    // `node`, not `jsdom`, on purpose. CLAUDE.md section 4 makes `src/core/`
    // runnable without a DOM, and the surest way to keep that true is for the
    // test runner to have no DOM to accidentally lean on.
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
