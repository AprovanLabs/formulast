import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      // Formulas import `.txt` data as text, as the build reads it.
      name: 'text-data',
      enforce: 'pre',
      load: (id) =>
        id.endsWith('.txt') ? `export default ${JSON.stringify(readFileSync(id, 'utf8'))};` : null,
    },
  ],
  test: {
    testTimeout: 30_000,
    hookTimeout: 30_000,
    include: [
      'apps/**/*.test.{ts,tsx}',
      'packages/**/*.test.{ts,tsx}',
      'formulas/**/*.test.{ts,tsx}',
      'deploy/**/*.test.ts',
      'scripts/**/*.test.ts',
      'vendor/**/*.test.ts',
    ],
  },
});
