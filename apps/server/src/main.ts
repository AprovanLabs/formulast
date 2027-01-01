import { boot, here } from './boot';
import { createServers } from './http';

const { config, store, pool } = boot();
const s = createServers(config, store, pool, here('./web'));
s.frames.listen(config.framePort, config.host);
s.site.listen(config.port, config.host, () => {
  console.log(
    `Formulast: ${config.origin}  (MCP at ${config.origin}/mcp, frames at ${config.frameOrigin})`,
  );
});
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    pool.close();
    s.close();
    process.exit(0);
  });
