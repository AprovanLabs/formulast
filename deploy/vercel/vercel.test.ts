import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { expect, it } from 'vitest';
import { BUDGET, readConfig } from '../../apps/server/src/config';

it('serves both origins on one port behind the proxy', () => {
  const image = { HOST: '0.0.0.0', PORT: '3800', FRAME_PORT: '3801' };
  const settings = parseEnv(readFileSync('deploy/vercel/settings.env', 'utf8'));
  const origins = {
    PUBLIC_ORIGIN: 'https://www.example.com',
    FRAME_ORIGIN: 'https://frames.example.net',
  };
  expect(readConfig({ ...image, ...settings, ...origins })).toMatchObject({
    port: 3800,
    framePort: 3800,
    trustProxy: true,
  });
});

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

it('runs the shared image and deploys only main', () => {
  const v = json('vercel.json');
  expect(v.git.deploymentEnabled).toEqual({ '**': false, main: true });
  expect(v.services.app.entrypoint).toBe('deploy/Dockerfile');
  // Vercel starts the image's own command.
  expect(v.services.app.command).toBeUndefined();
  expect(v.rewrites).toEqual([{ source: '/(.*)', destination: { service: 'app' } }]);
});

it('limits MCP at the edge to the rate one server allows', () => {
  const rule = json('deploy/vercel/firewall.json').value;
  expect(rule.active).toBe(true);
  expect(rule.conditionGroup[0].conditions).toContainEqual({
    type: 'path',
    op: 'eq',
    value: '/mcp',
  });
  expect(rule.action.mitigate.rateLimit).toEqual({
    algo: 'fixed_window',
    window: 60,
    limit: BUDGET.perMinute,
    keys: ['ip'],
    action: 'rate_limit',
  });
});
