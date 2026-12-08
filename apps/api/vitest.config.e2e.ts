import { defineConfig } from 'vitest/config';

/**
 * End-to-end tests: the whole API (real guards, validation, Prisma) against a throwaway local
 * MongoDB that test/global-setup.ts starts, seeds and deletes. Never your .env database.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/env.ts'],
    // One shared database: run files one after another so their bookings never collide.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
