import { boot, here } from './boot';
import type { Config } from './config';
import { createServers } from './http';

/** Starts the server. Every host's entry point ends here. */
export function serve(settings?: Config) {
  const { config, store, pool } = boot(settings);
  const s = createServers(config, store, pool, here('./web'));
  if (s.frames !== s.site) s.frames.listen(config.framePort, config.host);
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
}
