import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = process.env.API ?? 'http://127.0.0.1:3800';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../../dist/web',
    emptyOutDir: true,
    target: 'es2022',
    // The site's policy allows fonts only from its own origin.
    assetsInlineLimit: (f) => (f.endsWith('.woff2') ? false : undefined),
  },
  worker: { format: 'es' },
  // Prebundling breaks the path the sandbox loads its engine from.
  optimizeDeps: {
    exclude: ['@aprovan/rules-sandbox'],
    include: ['@aprovan/rules-sandbox > quickjs-wasi'],
  },
  server: { proxy: { '/api': api, '/mcp': api, '/health': api } },
});
