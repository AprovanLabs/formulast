import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { boot } from './boot';
import { mcpFactory } from './mcp';

const { config, store, pool } = boot();
serveStdio(mcpFactory(store, pool, config.origin));
process.stdin.on('end', () => {
  pool.close();
  process.exit(0);
});
