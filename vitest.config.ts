import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 30_000,
    hookTimeout: 30_000,
    include: [
      'apps/**/*.test.{ts,tsx}',
      'packages/**/*.test.{ts,tsx}',
      'formulas/**/*.test.{ts,tsx}',
      'scripts/**/*.test.ts',
      'vendor/**/*.test.ts',
    ],
  },
});
