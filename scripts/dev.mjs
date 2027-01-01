// Serves the web app with hot reload and rebuilds formulas when they change.
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { run } from './run.mjs';

const { buildAll } = await run('scripts/build.ts');
await buildAll({ web: false, check: false });

const port = process.env.PORT ?? '3800';
const webPort = process.env.WEB_PORT ?? '5173';
process.env.API = `http://127.0.0.1:${port}`;
let api;
const start = () => {
  api = spawn(process.execPath, ['dist/server.mjs'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      PORT: port,
      EXTRA_ORIGINS: `http://localhost:${webPort},http://127.0.0.1:${webPort}`,
    },
  });
};
start();
process.on('exit', () => api.kill());
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());

let timer;
let busy = Promise.resolve();
for (const dir of ['formulas', 'packages/kit/src'])
  watch(dir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      busy = busy.then(
        () =>
          new Promise((done) => {
            const b = spawn(process.execPath, ['scripts/rebuild.mjs'], { stdio: 'inherit' });
            b.on('exit', (code) => {
              if (code === 0) {
                api.once('exit', start);
                api.kill();
              }
              done();
            });
          }),
      );
    }, 200);
  });

const web = await createServer({
  root: resolve('apps/web'),
  server: { port: Number(webPort), strictPort: true },
});
await web.listen();
web.printUrls();
