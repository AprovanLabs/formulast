import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BUDGET } from '../../apps/server/src/config';

import { vercelConfig } from './adapter';

const env = {
  PORT: '3800',
  FRAME_PORT: '3801',
  PUBLIC_ORIGIN: 'https://www.example.com',
  FRAME_ORIGIN: 'https://frames.example.net',
  EXTRA_ORIGINS: 'https://app.example.net',
};

it('serves both origins on the one port Vercel routes to', () => {
  expect(vercelConfig(env)).toMatchObject({
    host: '0.0.0.0',
    port: 3800,
    framePort: 3800,
    origin: env.PUBLIC_ORIGIN,
    frameOrigin: env.FRAME_ORIGIN,
    ancestors: [env.EXTRA_ORIGINS],
    clientHeader: 'x-vercel-forwarded-for',
  });
  expect(vercelConfig({ ...env, PORT: undefined })).toMatchObject({ port: 3800, framePort: 3800 });
});

it('refuses to start without public origins', () => {
  expect(() => vercelConfig({ ...env, PUBLIC_ORIGIN: undefined })).toThrow(/PUBLIC_ORIGIN/);
  expect(() => vercelConfig({ ...env, FRAME_ORIGIN: 'http://localhost:3801' })).toThrow(
    /FRAME_ORIGIN/,
  );
});

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

it('runs the shared image and deploys only main', () => {
  const v = json('vercel.json');
  expect(v.git.deploymentEnabled).toEqual({ '**': false, main: true });
  expect(v.services.app.entrypoint).toBe('deploy/Dockerfile');
  expect(v.services.app.command).toContain('/app/vercel.mjs');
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
