import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { expect, it } from 'vitest';
import { BUDGET, readConfig } from '../../apps/server/src/config';
import { createBudget, type Ticket } from '../../apps/server/src/limit';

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

it('lets the CDN keep pages and data', () => {
  const settings = parseEnv(readFileSync('deploy/vercel/settings.env', 'utf8'));
  const { cdnMaxAge } = readConfig(settings);
  expect(cdnMaxAge).toBeGreaterThan(0);
  // Vercel's longest.
  expect(cdnMaxAge).toBeLessThanOrEqual(31_536_000);
});

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const budget = readConfig(parseEnv(readFileSync('deploy/vercel/settings.env', 'utf8')));

it('runs the shared image and deploys only main', () => {
  const v = json('vercel.json');
  expect(v.git.deploymentEnabled).toEqual({ '**': false, main: true });
  expect(v.services.app.entrypoint).toBe('deploy/Dockerfile');
  // Vercel starts the image's own command.
  expect(v.services.app.command).toBeUndefined();
  expect(v.rewrites).toEqual([{ source: '/(.*)', destination: { service: 'app' } }]);
});

it('keeps MCP within a small share of a metered host', () => {
  expect(budget.totalPerMinute).toBeLessThan(BUDGET.totalPerMinute);
  // One client alone can't use up the shared budget.
  expect(budget.perMinute).toBeLessThanOrEqual(budget.totalPerMinute / 2);
  // At most 3 seconds of work a minute.
  expect(budget.totalPerMinute * BUDGET.unitMs).toBeLessThanOrEqual(3000);
});

it('limits each MCP client at the edge below the rate one server allows', () => {
  const rule = json('deploy/vercel/firewall.json').value;
  expect(rule.active).toBe(true);
  expect(rule.conditionGroup[0].conditions).toContainEqual({
    type: 'path',
    op: 'eq',
    value: '/mcp',
  });
  const { window, limit, ...rest } = rule.action.mitigate.rateLimit;
  expect(rest).toEqual({ algo: 'fixed_window', keys: ['ip'], action: 'rate_limit' });
  // The longest window every plan offers.
  expect(window).toBe(600);
  expect(limit).toBeGreaterThanOrEqual(BUDGET.burst);
  expect(limit / (window / 60)).toBeLessThanOrEqual(budget.perMinute);
});

it('leaves room for others after one client spends all it can at once', () => {
  const admit = createBudget(budget.perMinute, budget.totalPerMinute, () => 0);
  const burst = Array.from({ length: BUDGET.inFlight }, () => admit('a') as Ticket);
  for (const t of burst) t.settle(BUDGET.timeoutMs, BUDGET.bodyBytes);
  expect(admit('a')).toMatchObject({ shared: false });
  // A second client still has its whole burst.
  for (let i = 0; i < Math.min(BUDGET.burst, budget.perMinute); i++)
    expect(admit('b')).not.toHaveProperty('wait');
});
