import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';

// The reader's own tests. Shared code is imported in place as `@/…`, as in the app (wxt.config.ts).
export default defineConfig({
  resolve: { alias: { '@': resolve(import.meta.dirname, '..') } },
  test: {
    include: ['src/**/__tests__/**/*.test.ts'],
    environment: 'node',
    // The integration tests load the 39 MB dictionary into SQLite WebAssembly.
    testTimeout: 30_000,
  },
});
