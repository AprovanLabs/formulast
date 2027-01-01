import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { type IncomingHttpHeaders, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Client as OldClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport as OldTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { buildFormulas, openSandbox, writeCatalog } from 'formulast/build';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BUDGET, type Config, readConfig } from './config';
import { createServers } from './http';
import { costOf, createBudget, createLimiter, createTurns, type Ticket } from './limit';
import { createQueue, type Pool, timed } from './pool';
import { Lru, openStore, type Store } from './store';
import { validator } from './validate';
import { WHAT_IF_SCHEMA } from './whatif';

const tmp = mkdtempSync(join(tmpdir(), 'formulast-server-'));
const config = readConfig({
  PUBLIC_ORIGIN: 'https://f.example',
  FRAME_ORIGIN: 'https://frames.example',
  RATE_PER_MINUTE: '10000',
});
let store: Store;
let servers: ReturnType<typeof createServers>;
let site: string;
let frames: string;

const listen = (s: Server) =>
  new Promise<string>((ok) =>
    s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)),
  );

beforeAll(async () => {
  writeCatalog(
    join(tmp, 'catalog'),
    await buildFormulas('packages/kit/fixtures/formulas', 'packages/kit/src', { check: false }),
  );
  mkdirSync(join(tmp, 'web/assets'), { recursive: true });
  writeFileSync(
    join(tmp, 'web/index.html'),
    '<head><title>Formulast</title><meta name="description" content="x" /></head>',
  );
  writeFileSync(join(tmp, 'web/assets/a.js'), 'x');
  store = openStore(join(tmp, 'catalog'));
  servers = createServers(config, store, await openSandbox(), join(tmp, 'web'));
  site = await listen(servers.site);
  frames = await listen(servers.frames);
});
afterAll(async () => {
  await servers.close();
  servers.site.close();
  servers.frames.close();
  rmSync(tmp, { recursive: true, force: true });
});

describe.each(['legacy', 'auto'] as const)('mcp (%s)', (mode) => {
  let client: Client;
  const call = async (name: string, args: object) => {
    const r: any = await client.callTool({ name, arguments: args as any });
    // Clients may join every block and parse the whole as one JSON value.
    let text: any = r.content.map((c: any) => c.text).join('\n');
    if (r.isError) {
      try {
        text = JSON.parse(text);
      } catch {}
      return { error: true, text, out: r.structuredContent };
    }
    expect(r.content).toHaveLength(1);
    text = JSON.parse(text);
    expect(text).toEqual(r.structuredContent);
    return { error: false, text: text.data, out: r.structuredContent };
  };
  beforeAll(async () => {
    client = new Client({ name: 't', version: '1' }, { versionNegotiation: { mode } });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${site}/mcp`)));
  });
  afterAll(() => client.close());

  it('offers four read-only tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'call_tool',
      'list_tools',
      'search_tools',
      'tool_info',
    ]);
    for (const t of tools) expect(t.annotations?.readOnlyHint).toBe(true);
  });
  it('promises no changes to its tools', async () => {
    expect(client.getServerCapabilities()?.tools?.listChanged).toBeFalsy();
  });
  it('lists and searches', async () => {
    expect((await call('list_tools', {})).text).toEqual([
      'finance.growth',
      'math.half',
      'physics.trip',
    ]);
    expect((await call('list_tools', { group_by: 'provider' })).text).toEqual({
      finance: ['finance.growth'],
      math: ['math.half'],
      physics: ['physics.trip'],
    });
    expect((await call('list_tools', { limit: 1 })).out.meta).toMatchObject({
      total: 3,
      nextOffset: 1,
    });
    const r = await call('search_tools', { query: 'savings' });
    expect(r.text[0]).toMatchObject({ name: 'finance.growth', effect: 'observation' });
  });
  it('describes and runs', async () => {
    const info = (await call('tool_info', { tool_name: 'finance.growth' })).text;
    expect(info).toMatchObject({
      name: 'finance.growth',
      namespace: 'finance',
      operation: 'growth',
      effect: 'observation',
    });
    expect(info.inputSchema.required).toEqual(['balance']);
    const r = await call('call_tool', { tool_name: 'finance.growth', arguments: { balance: 100 } });
    expect(r.text.total).toBeCloseTo(121);
    expect(r.out.data).toEqual(r.text);
    expect(r.out.meta.url).toBe('https://f.example/formulas/growth?balance=100');
    expect(r.out.meta.caution).toBeTruthy();
  });
  it('describes dependent fields and the units of each run', async () => {
    const info = (await call('tool_info', { tool_name: 'physics.trip' })).text;
    expect(info.inputSchema.description).toBe('Give exactly 2 of: speed, distance, hours.');
    expect(info.inputSchema.properties.rest.description).toContain('Used only when stops is true');
    const r = await call('call_tool', {
      tool_name: 'physics.trip',
      arguments: { units: 'us', distance: 100, hours: 2 },
    });
    expect(r.out.meta).toMatchObject({
      headline: 'outSpeed',
      units: { outSpeed: 'mph', 'path.gone': 'mi' },
    });
  });
  it('reports errors', async () => {
    const run = (args: object, tool_name = 'math.half') =>
      call('call_tool', { tool_name, arguments: args });
    expect((await run({ value: 13 })).text.error).toMatchObject({
      code: 'invalid_argument',
      field: 'value',
      status: 400,
    });
    expect((await run({ value: 1, extra: 2 })).text.error.code).toBe('invalid_argument');
    expect((await run({}, 'math.halves')).text.error.code).toBe('not_found');
    expect((await call('list_tools', { bogus: 1 })).error).toBe(true);
    expect((await call('search_tools', { query: 'x', limit: 1000 })).error).toBe(true);
  });
});

it('serves older clients', async () => {
  const c = new OldClient({ name: 'old', version: '1' });
  await c.connect(new OldTransport(new URL(`${site}/mcp`)));
  await c.listTools();
  const r: any = await c.callTool({
    name: 'call_tool',
    arguments: { tool_name: 'math.half', arguments: { value: 8 } },
  });
  expect(r.structuredContent.data).toEqual({ result: 4 });
  expect(JSON.parse(r.content[0].text)).toEqual(r.structuredContent);
  const l: any = await c.callTool({ name: 'list_tools', arguments: {} });
  expect(l.structuredContent.data).toHaveLength(3);
  const bad: any = await c.callTool({ name: 'tool_info', arguments: { tool_name: 'nope' } });
  expect(bad.isError).toBe(true);
  await c.close();
});

describe('http', () => {
  it('serves the catalog and formulas', async () => {
    const c = await fetch(`${site}/api/catalog`);
    expect((await c.json()).frames).toBe('https://frames.example');
    expect(
      (await fetch(`${site}/api/catalog`, { headers: { 'if-none-match': c.headers.get('etag')! } }))
        .status,
    ).toBe(304);
    expect((await (await fetch(`${site}/api/formulas/half`)).json()).tool).toBe('math.half');
    expect(await (await fetch(`${site}/api/formulas/half/widget`)).text()).toContain(
      'export const widget',
    );
    expect((await fetch(`${site}/api/formulas/nope`)).status).toBe(404);
  });
  it('keeps frames on their own origin', async () => {
    const { frame } = store.get('half')!.loaded;
    expect(store.get('growth')!.loaded.frame).toBe(frame);
    expect((await fetch(`${site}/f/${frame}`)).status).toBe(404);
    expect((await fetch(`${frames}/api/catalog`)).status).toBe(404);
    const r = await fetch(`${frames}/f/${frame}`);
    expect(r.headers.get('content-security-policy')).toContain('frame-ancestors https://f.example');
    const e = await fetch(`${frames}/f/${frame}?embed=1`);
    expect(e.headers.get('content-security-policy')).toContain('frame-ancestors *');
  });
  it('lets only embed pages be framed', async () => {
    const p = await fetch(`${site}/formulas/half`);
    expect(p.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(await p.text()).toContain('<title>Half · Formulast</title>');
    expect((await fetch(`${site}/embed/half`)).headers.get('content-security-policy')).toContain(
      'frame-ancestors *',
    );
    expect((await fetch(`${site}/formulas/nope`)).status).toBe(404);
    expect((await fetch(`${site}/assets/a.js`)).headers.get('cache-control')).toContain(
      'immutable',
    );
    expect((await fetch(`${site}/..%2fcatalog/index.json`)).status).toBe(404);
  });
  it('bounds request size and rate', async () => {
    const big = await fetch(`${site}/mcp`, {
      method: 'POST',
      body: 'x'.repeat(BUDGET.bodyBytes + 1),
      headers: { 'content-type': 'application/json' },
    });
    expect(big.status).toBe(413);
    const small = createServers(
      { ...config, perMinute: 2 },
      store,
      await openSandbox(),
      join(tmp, 'web'),
    );
    const at = await listen(small.site);
    const codes = [];
    for (let i = 0; i < 3; i++)
      codes.push((await fetch(`${at}/mcp`, { method: 'POST', body: '{}' })).status);
    expect(codes[2]).toBe(429);
    await small.close();
    small.site.close();
  });
});

/** Sends a request as written, which fetch won't do for Host or odd paths. */
const raw = (at: string, path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>((ok, no) => {
    const r = request(at, { path, method, headers, agent: false }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => ok({ status: res.statusCode!, headers: res.headers, body }));
    });
    r.on('error', no);
    r.end(method === 'POST' ? '{}' : undefined);
  });

async function using<T>(
  c: Config,
  f: (s: typeof servers, at: string) => Promise<T>,
  from = store,
  exec?: Pool,
) {
  const s = createServers(c, from, exec ?? (await openSandbox()), join(tmp, 'web'));
  try {
    return await f(s, await listen(s.site));
  } finally {
    await s.close();
    s.site.close();
  }
}

describe('hosts', () => {
  it('keeps a port each by default', async () => {
    expect(servers.frames).not.toBe(servers.site);
    const { frame } = store.get('half')!.loaded;
    expect((await raw(site, `/f/${frame}`, { host: 'frames.example' })).status).toBe(404);
    expect((await raw(frames, `/f/${frame}`, { host: 'anything' })).status).toBe(200);
  });

  it('tells frames from the site by hostname on one port', async () => {
    const one = readConfig({
      PORT: '4000',
      FRAME_PORT: '4000',
      PUBLIC_ORIGIN: 'https://f.example',
      FRAME_ORIGIN: 'https://frames.example',
      EXTRA_ORIGINS: 'https://other.example',
    });
    const { frame } = store.get('half')!.loaded;
    await using(one, async (s, at) => {
      expect(s.frames).toBe(s.site);
      for (const host of [
        'frames.example',
        'FRAMES.example',
        'frames.example:443',
        'frames.example.',
      ]) {
        const r = await raw(at, `/f/${frame}`, { host });
        expect(r.status).toBe(200);
        expect(r.headers['content-security-policy']).toMatch(/^sandbox allow-scripts;/);
        expect(r.headers['content-security-policy']).toContain(
          'frame-ancestors https://f.example https://other.example',
        );
        for (const path of ['/', '/api/catalog', '/assets/a.js', '/embed/half'])
          expect((await raw(at, path, { host })).status).toBe(404);
        expect((await raw(at, '/mcp', { host }, 'POST')).status).toBe(405);
      }
      for (const host of ['f.example', 'other.example', 'unknown.example']) {
        expect((await raw(at, `/f/${frame}`, { host })).status).toBe(404);
        expect(
          (await raw(at, `/f/${frame}`, { host, 'x-forwarded-host': 'frames.example' })).status,
        ).toBe(404);
        const c = await raw(at, '/api/catalog', { host });
        expect(JSON.parse(c.body).frames).toBe('https://frames.example');
      }
    });
  });

  it('sends the catalog again when only the frame origin changes', async () => {
    const before = (await raw(site, '/api/catalog')).headers.etag!;
    await using({ ...config, frameOrigin: 'https://moved.example' }, async (_, at) => {
      const r = await raw(at, '/api/catalog', { 'if-none-match': before });
      expect(r.status).toBe(200);
      expect(JSON.parse(r.body).frames).toBe('https://moved.example');
    });
  });

  it('lets a CDN keep pages and data only when asked', async () => {
    const paths = [
      '/',
      '/formulas',
      '/c/math',
      '/agents',
      '/formulas/half',
      '/embed/half',
      '/api/catalog',
      '/api/formulas/half',
      '/api/formulas/half?v=old',
      '/api/formulas/half/widget',
    ];
    const cache = async (at: string, path: string, headers = {}) =>
      (await raw(at, path, headers)).headers['cache-control'] ?? '';
    for (const path of paths) expect(await cache(site, path), path).toBe('no-cache');
    const cdn = readConfig({
      PUBLIC_ORIGIN: 'https://f.example',
      FRAME_ORIGIN: 'https://frames.example',
      CDN_MAX_AGE: '600',
    });
    const shared = 'public, max-age=0, s-maxage=600';
    await using(cdn, async (_, at) => {
      for (const path of paths) expect(await cache(at, path), path).toBe(shared);
      const { etag } = (await raw(at, '/api/catalog')).headers;
      expect(await cache(at, '/api/catalog', { 'if-none-match': etag })).toBe(shared);
      expect(await cache(at, `/api/formulas/half?v=${store.catalog.version}`)).toContain(
        'immutable',
      );
      for (const path of ['/health', '/formulas/nope', '/nope', '/api/formulas/nope', '/mcp'])
        expect(await cache(at, path), path).not.toContain('s-maxage');
      // The same path answers alike on every hostname that reaches the site.
      const [a, b] = await Promise.all(
        ['f.example', 'other.example'].map((host) => raw(at, '/formulas/half', { host })),
      );
      expect(b.body).toBe(a.body);
      expect(b.headers['content-security-policy']).toBe(a.headers['content-security-policy']);
    });
    // Locally the answer depends on the hostname.
    await using({ ...cdn, origin: 'http://127.0.0.1:4000' }, async (_, at) => {
      expect(await cache(at, '/', { host: '127.0.0.1:4000' })).toBe('no-cache');
    });
  });

  it('sends former addresses to the formula that replaced them', async () => {
    const from = openStore(join(tmp, 'catalog'), {
      quarter: 'half',
      gone: 'nowhere',
      half: 'trip',
    });
    await using(
      config,
      async (_, at) => {
        for (const [path, to] of [
          ['/formulas/quarter', '/formulas/half'],
          ['/formulas/quarter/?value=4', '/formulas/half?value=4'],
          ['/embed/quarter', '/embed/half'],
        ]) {
          const r = await raw(at, path);
          expect([r.status, r.headers.location]).toEqual([308, to]);
        }
        expect((await raw(at, '/formulas/half')).status).toBe(200);
        expect((await raw(at, '/formulas/gone')).status).toBe(404);
        expect((await raw(at, '/formulas/constructor')).status).toBe(404);
      },
      from,
    );
  });

  it('refuses one port for origins that share a hostname', () => {
    const one = { PORT: '4000', FRAME_PORT: '4000' };
    expect(() =>
      readConfig({ ...one, PUBLIC_ORIGIN: 'http://a.example', FRAME_ORIGIN: 'https://a.example' }),
    ).toThrow(/hostname/);
    expect(() =>
      readConfig({
        ...one,
        PUBLIC_ORIGIN: 'https://a.example',
        FRAME_ORIGIN: 'https://b.example',
        EXTRA_ORIGINS: 'https://b.example',
      }),
    ).toThrow(/hostname/);
    expect(readConfig({ ...one, FRAME_ORIGIN: 'http://localhost:4000' }).frameOrigin).toBe(
      'http://localhost:4000',
    );
  });

  it('holds no subscription stream open', () =>
    using(config, async (_, at) => {
      const c = new Client({ name: 't', version: '1' }, { versionNegotiation: { mode: 'auto' } });
      await c.connect(new StreamableHTTPClientTransport(new URL(`${at}/mcp`)));
      const sub = await c.listen({ toolsListChanged: true });
      expect(sub.honoredFilter).toEqual({});
      expect(await sub.closed).toBe('graceful');
      await c.close();
    }));

  it('serves MCP only at its plain path', async () => {
    expect((await raw(site, '/mcp?x=1', {}, 'POST')).status).not.toBe(404);
    for (const path of ['/x/../mcp', '/%2e/mcp', 'http://f.example/mcp', '/mcp#x'])
      expect((await raw(site, path, {}, 'POST')).status, path).toBe(404);
  });

  it('counts each client by the address its proxy gives', async () => {
    const codes = async (c: Config, header: string) =>
      using({ ...c, perMinute: 1 }, async (_, at) => {
        const out = [];
        for (const ip of ['192.0.2.1', '192.0.2.1', '192.0.2.2'])
          out.push((await raw(at, '/mcp', { [header]: ip }, 'POST')).status === 429);
        return out;
      });
    expect(await codes({ ...config, trustProxy: true }, 'x-forwarded-for')).toEqual([
      false,
      true,
      false,
    ]);
    expect(await codes(config, 'x-forwarded-for')).toEqual([false, true, true]);
  });
});

it('limits and evicts', () => {
  let t = 0;
  const lim = createLimiter(60, 2, 10, () => t);
  const take = (k: string) => {
    const ms = lim.wait(k);
    if (!ms) lim.spend(k);
    return ms;
  };
  expect([take('a'), take('a'), take('a')]).toEqual([0, 0, 1000]);
  t = 1000;
  expect(take('a')).toBe(0);
  const l = new Lru<number>(2);
  l.get('a', () => 1);
  l.get('b', () => 2);
  l.get('a', () => 9);
  l.get('c', () => 3);
  expect(l.get('a', () => 9)).toBe(1);
  expect(l.get('b', () => 9)).toBe(9);
  expect(() => readConfig({ PUBLIC_ORIGIN: 'https://a.b', FRAME_ORIGIN: 'https://a.b' })).toThrow();
});

const rpc = (name: string, args: object = {}, id = 1) => ({
  jsonrpc: '2.0',
  id,
  method: 'tools/call',
  params: { name, arguments: args },
});
const post = (at: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${at}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const whatIf = rpc('call_tool', {
  tool_name: 'math.half',
  arguments: { value: 8 },
  what_if: { type: 'batch', rows: [{ value: 2 }, { value: 4 }] },
});

describe('mcp budget', () => {
  it('refuses batches however they are written', async () => {
    const batch = JSON.stringify([rpc('list_tools'), rpc('list_tools', {}, 2)]);
    for (const body of [batch, ` \n\t${batch}`, `\uFEFF${batch}`, '[]']) {
      const r = await post(site, body);
      expect(r.status).toBe(400);
      expect((await r.json()).error.code).toBe(-32600);
    }
    const old = await post(site, batch, { 'mcp-protocol-version': '2025-03-26' });
    expect(old.status).toBe(400);
    expect((await post(site, '[')).status).toBe(400);
    expect((await post(site, rpc('list_tools'))).status).toBe(200);
  });

  it('compresses answers for clients that accept it', async () => {
    const r = await post(site, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(r.headers.get('content-encoding')).toBe('gzip');
    expect(await r.text()).toContain('search_tools');
    const plain = await post(
      site,
      { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      { 'accept-encoding': 'identity' },
    );
    expect(plain.headers.get('content-encoding')).toBeNull();
    expect(await plain.text()).toContain('search_tools');
  });

  it('charges what-if requests more', () =>
    using({ ...config, perMinute: BUDGET.whatIfCost }, async (_, at) => {
      const r = await post(at, whatIf);
      expect(r.status).toBe(200);
      expect(await r.text()).toContain('structuredContent');
      expect((await post(at, rpc('list_tools'))).status).toBe(429);
    }));

  it('charges for size', () =>
    using({ ...config, perMinute: 3 }, async (_, at) => {
      const padded = `${' '.repeat(BUDGET.unitBytes * 4)}${JSON.stringify(rpc('list_tools'))}`;
      expect((await post(at, padded)).status).toBe(200);
      expect((await post(at, rpc('list_tools'))).status).toBe(429);
    }));

  it('bounds all clients together', () =>
    using({ ...config, trustProxy: true, perMinute: 1, totalPerMinute: 1 }, async (_, at) => {
      const from = (ip: string) => post(at, rpc('list_tools'), { 'x-forwarded-for': ip });
      for (let i = 0; i < BUDGET.totalBurstMinutes; i++) await from(`192.0.2.${i}`);
      const r = await from('198.51.100.1');
      expect(r.status).toBe(429);
      expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
      expect((await r.json()).error).toMatchObject({ code: 'rate_limited' });
      expect((await fetch(`${at}/health`)).status).toBe(200);
    }));

  it('counts time and size, and makes debt wait', () => {
    expect(costOf(1, 0, 0)).toBe(1);
    expect(costOf(1, BUDGET.unitMs * 10, 0)).toBe(10);
    expect(costOf(1, 0, BUDGET.unitBytes * 3)).toBe(3);
    expect(costOf(5, 0, 0)).toBe(5);

    let t = 0;
    const admit = createBudget(60, 60, () => t);
    const a = admit('a') as Ticket;
    expect(a.reserve(5)).toBeUndefined();
    a.settle(BUDGET.unitMs * 70, 0);
    expect(admit('a')).toEqual({ wait: 11_000, shared: false });
    // 60 of 120 are left for everyone else.
    (admit('b') as Ticket).settle(BUDGET.unitMs * 60, 0);
    expect(admit('c')).toEqual({ wait: 1000, shared: true });
    t = 1000;
    const c = admit('c') as Ticket;
    expect(c.reserve(5)).toEqual({ wait: 4000, shared: true });
  });

  const units = (n: number) => n * BUDGET.unitMs;
  /** How many units `client` can still spend. */
  const drain = (admit: ReturnType<typeof createBudget>, client: string) => {
    let n = 0;
    while (!('wait' in admit(client))) n++;
    return n;
  };
  let others = 0;
  const sharedLeft = (admit: ReturnType<typeof createBudget>) => {
    let n = 0;
    for (let got = drain(admit, `other-${others++}`); got; got = drain(admit, `other-${others++}`))
      n += got;
    return n;
  };

  it('caps what one request costs', () => {
    expect(costOf(1, units(10_000), 0)).toBe(BUDGET.maxCost);
    expect(costOf(1, 0, BUDGET.unitBytes * 10_000)).toBe(BUDGET.maxCost);
    const admit = createBudget(60, 120, () => 0);
    (admit('a') as Ticket).settle(0, 12_000_000);
    expect(admit('a')).toEqual({ wait: (BUDGET.maxCost - 60 + 1) * 1000, shared: false });
    // The shared budget pays one client's burst at most.
    expect(sharedLeft(admit)).toBe(240 - 60);
  });

  it('keeps the overruns of requests run together with their client', () => {
    let t = 0;
    const admit = createBudget(60, 120, () => t);
    const together = Array.from({ length: BUDGET.inFlight }, () => admit('a') as Ticket);
    for (const x of together) x.settle(units(BUDGET.maxCost), 0);
    expect(sharedLeft(admit)).toBe(240 - 60);

    // Over time the shared budget pays what the client repays.
    const steady = createBudget(60, 120, () => t);
    (steady('a') as Ticket).settle(units(100), 0);
    sharedLeft(steady);
    t += 100_000;
    (steady('a') as Ticket).settle(units(100), 0);
    expect(sharedLeft(steady)).toBe(200 - 60);
  });

  it('reads both rates', () => {
    expect(readConfig({})).toMatchObject({
      perMinute: BUDGET.perMinute,
      totalPerMinute: BUDGET.totalPerMinute,
    });
    expect(readConfig({ RATE_PER_MINUTE: '5000' }).totalPerMinute).toBe(5000);
    expect(readConfig({ TOTAL_PER_MINUTE: '30' }).totalPerMinute).toBe(30);
  });
});

describe('requests at once', () => {
  const half = rpc('call_tool', { tool_name: 'math.half', arguments: { value: 8 } });
  const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const from = (ip: string) => ({ 'x-forwarded-for': ip });
  const proxied = { ...config, trustProxy: true };

  /** An executor whose calls report `cost` units and wait for `open`. */
  async function held(cost: number) {
    const real = await openSandbox();
    let open = () => {};
    const gate = new Promise<void>((ok) => (open = ok));
    const seen = { now: 0, most: 0, calls: 0 };
    const over = (spent: (ms: number) => void = () => {}): Pool => ({
      fold: real.fold,
      run: async (p, a, l) => {
        seen.calls++;
        seen.most = Math.max(seen.most, ++seen.now);
        await gate;
        seen.now--;
        spent(cost * BUDGET.unitMs);
        return real.run(p, a, l);
      },
    });
    return { exec: { ...over(), timed: over } as Pool, open, seen };
  }

  it('gives each client a few turns and queues the rest', async () => {
    vi.useFakeTimers();
    try {
      const turn = createTurns();
      const mine = (await Promise.all(
        Array.from({ length: BUDGET.inFlight }, () => turn('a')),
      )) as (() => void)[];
      const order: number[] = [];
      const queued = [1, 2].map((i) =>
        turn('a').then((d) => {
          order.push(i);
          return d;
        }),
      );
      expect(typeof (await turn('b'))).toBe('function');
      expect(order).toEqual([]);
      mine[0]();
      mine[0]();
      await queued[0];
      expect(order).toEqual([1]);
      vi.advanceTimersByTime(BUDGET.turnMs);
      expect(await queued[1]).toMatchObject({ shared: false });

      const many = Array.from({ length: BUDGET.turns }, () => turn('a'));
      expect(await turn('a')).toMatchObject({ shared: false });
      vi.advanceTimersByTime(BUDGET.turnMs);
      await Promise.all(many);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports the time a call ran without the time it queued', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    try {
      const worker = { run: () => sleep(100), fold: () => sleep(100) };
      const q = createQueue([worker], 2);
      const spent: number[] = [];
      const took: number[] = [];
      const exec = timed(
        q,
        (t) => spent.push(t),
        (t) => took.push(t),
      );
      const calls = [exec.run('', []), exec.run('', []), exec.fold('', {} as any)];
      await expect(exec.run('', [])).rejects.toMatchObject({ kind: 'busy' });
      await vi.advanceTimersByTimeAsync(300);
      await Promise.all(calls);
      expect(spent).toEqual([100, 100, 100]);
      // The refused call first.
      expect(took).toEqual([0, 100, 200, 300]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('charges calls only for the time they ran', async () => {
    const real = await openSandbox();
    // Each call waits 300 ms, which is 12 units, and reports no work of its own.
    const queued: Pool = {
      fold: real.fold,
      run: async (p, a, l) => {
        await sleep(300);
        return real.run(p, a, l);
      },
      timed: () => queued,
    };
    await using(
      { ...config, perMinute: 10 },
      async (_, at) => {
        const all = await Promise.all(Array.from({ length: 8 }, () => post(at, half)));
        expect(all.map((r) => r.status)).toEqual(Array(8).fill(200));
        expect((await post(at, half)).status).toBe(200);
      },
      store,
      queued,
    );
  });

  it.each(['legacy', 'auto'] as const)('charges the time reported (%s)', async (mode) => {
    const h = await held(10);
    h.open();
    await using(
      { ...config, perMinute: 10 },
      async (_, at) => {
        const c = new Client({ name: 't', version: '1' }, { versionNegotiation: { mode } });
        await c.connect(new StreamableHTTPClientTransport(new URL(`${at}/mcp`)));
        await c.callTool({
          name: 'call_tool',
          arguments: { tool_name: 'math.half', arguments: { value: 8 } },
        });
        expect((await post(at, half)).status).toBe(429);
        await c.close();
      },
      store,
      h.exec,
    );
  });

  it('holds back the rest of a burst once the first calls spent the budget', async () => {
    const h = await held(BUDGET.maxCost);
    await using(
      { ...proxied, perMinute: 60, totalPerMinute: 120 },
      async (_, at) => {
        const burst = Array.from({ length: 20 }, () => post(at, half, from('192.0.2.1')));
        await vi.waitFor(() => expect(h.seen.now).toBe(BUDGET.inFlight));
        await sleep(50);
        expect(h.seen.calls).toBe(BUDGET.inFlight);
        h.open();
        const codes = (await Promise.all(burst)).map((r) => r.status);
        expect(codes.filter((c) => c === 200)).toHaveLength(BUDGET.inFlight);
        expect(codes.filter((c) => c === 429)).toHaveLength(20 - BUDGET.inFlight);
        expect(h.seen.most).toBe(BUDGET.inFlight);
        expect((await post(at, half, from('192.0.2.2'))).status).toBe(200);
      },
      store,
      h.exec,
    );
  });

  it('frees the turns of clients that left while waiting', async () => {
    const h = await held(0);
    await using(
      config,
      async (_, at) => {
        const first = Array.from({ length: BUDGET.inFlight }, () => post(at, half));
        await vi.waitFor(() => expect(h.seen.now).toBe(BUDGET.inFlight));
        const stop = new AbortController();
        const gone = Array.from({ length: BUDGET.inFlight }, () =>
          fetch(`${at}/mcp`, { method: 'POST', body: '{}', signal: stop.signal }).catch(() => 0),
        );
        await sleep(50);
        stop.abort();
        await Promise.all(gone);
        await sleep(50);
        h.open();
        await Promise.all(first);
        const next = await Promise.all(Array.from({ length: 8 }, () => post(at, half)));
        expect(next.map((r) => r.status)).toEqual(Array(8).fill(200));
      },
      store,
      h.exec,
    );
  });

  it('frees the turn however a request ends', () =>
    using(config, async (_, at) => {
      for (let i = 0; i <= BUDGET.inFlight; i++) {
        expect((await post(at, '[]')).status).toBe(400);
        expect((await post(at, 'x'.repeat(BUDGET.bodyBytes + 1))).status).toBe(413);
        expect((await post(at, '{')).status).toBe(400);
        expect((await fetch(`${at}/mcp`)).status).toBe(405);
      }
      expect((await post(at, half)).status).toBe(200);
    }));
});

describe('validation', () => {
  const many = (v: unknown, n = 100_000) => Array(n).fill(v);
  const call = (args: object, what_if?: object, tool_name = 'physics.trip') =>
    rpc('call_tool', { tool_name, arguments: args, ...(what_if ? { what_if } : {}) });
  let own: typeof servers;
  let at: string;
  let n = 0;
  beforeAll(async () => {
    own = createServers(
      { ...config, trustProxy: true },
      store,
      await openSandbox(),
      join(tmp, 'web'),
    );
    at = await listen(own.site);
  });
  afterAll(async () => {
    await own.close();
    own.site.close();
  });
  const answer = async (body: unknown, headers?: Record<string, string>) => {
    const r = await post(at, body, { 'x-forwarded-for': `client-${n++}`, ...headers });
    const text = await r.text();
    expect(text.length).toBeLessThan(BUDGET.errorChars * 2);
    return { status: r.status, text };
  };
  const modern = (method: string, params: object, capabilities: object = {}) =>
    answer(
      {
        jsonrpc: '2.0',
        id: 1,
        method,
        params: {
          ...params,
          _meta: {
            'io.modelcontextprotocol/protocolVersion': '2026-07-28',
            'io.modelcontextprotocol/clientInfo': { name: 't', version: '1' },
            'io.modelcontextprotocol/clientCapabilities': capabilities,
          },
        },
      },
      {
        'mcp-protocol-version': '2026-07-28',
        'mcp-method': method,
        ...('name' in params ? { 'mcp-name': String(params.name) } : {}),
      },
    );

  it('stops at the first problem', () => {
    const check = validator.getValidator(WHAT_IF_SCHEMA as any);
    const r = check({ type: 'batch', rows: [1, 2, 3], outputs: [1] });
    expect(r.valid).toBe(false);
    expect(r.errorMessage).toMatch(/^data\/rows\/0 must be object$/);
    const long = validator.getValidator({
      type: 'object',
      additionalProperties: { type: 'string' },
    } as any);
    expect(long({ ['k'.repeat(50_000)]: 1 }).errorMessage!.length).toBe(BUDGET.errorChars);
  });

  it('answers oversized lists in what_if briefly', async () => {
    const cases = [
      { type: 'compare', scenarios: many(1) },
      { type: 'compare', scenarios: [{ arguments: {} }, { arguments: {} }], outputs: many(1) },
      { type: 'sweep', vary: many(1) },
      { type: 'sweep', vary: [{ input: 'speed', values: many({}, 50_000) }] },
      { type: 'batch', rows: many(1) },
    ];
    for (const w of cases) {
      const r = await answer(call({}, w));
      expect(r.text).toContain('must NOT have more than');
    }
    const m = await modern('tools/call', call({}, cases[0]).params);
    expect(m.text).toContain('must NOT have more than');
  });

  it('answers many unknown arguments briefly', async () => {
    const extra = Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`k${i}`, 1]));
    for (const tool of ['list_tools', 'search_tools', 'tool_info', 'call_tool'])
      expect(
        (await answer(rpc(tool, { query: 'x', tool_name: 'x', arguments: {}, ...extra }))).text,
      ).toContain('Input validation error');
    expect((await answer(call(extra))).text).toContain('Unknown input');
    expect((await answer(call(extra, { type: 'batch', rows: [{}] }))).text).toContain(
      'Unknown input',
    );
  });

  it('answers unusable formula inputs briefly', async () => {
    const key = 'k'.repeat(100_000);
    const base = { speed: 10, hours: 1 };
    const rows = { type: 'batch', rows: [{}, { hours: 2 }] };
    const pair = (over: object) => ({
      type: 'compare',
      scenarios: [{ arguments: over }, { arguments: {} }],
    });
    expect((await answer(call({ ...base, legs: [{ [key]: 1 }] }))).text).toContain(
      'unknown column',
    );
    expect(
      (await answer(call({ ...base, legs: [{ [key]: 1 }] }, { type: 'batch', rows: [{}] }))).text,
    ).toContain('unknown column');
    for (const bad of [
      { legs: many({}, 50_000) },
      { units: { toString: 1 } },
      { units: many(1) },
    ]) {
      expect((await answer(call({ ...base, ...bad }))).text).toContain('invalid_argument');
      expect((await answer(call({ ...base, ...bad }, rows))).text).toContain('structuredContent');
      expect((await answer(call(base, pair(bad)))).text).toContain('structuredContent');
      expect(
        (await answer(call({ ...base, ...bad }, { type: 'sweep', vary: [{ input: 'speed' }] })))
          .text,
      ).toContain('invalid_argument');
    }
    // `rest` doesn't apply without stops, so the run succeeds whatever it holds.
    const ignored = { ...base, rest: { toString: 1 } };
    expect((await answer(call(ignored))).text).toContain('structuredContent');
    expect((await answer(call(ignored, rows))).text).toContain('structuredContent');
  });

  it('bounds the rest of a message', async () => {
    const long = 'x'.repeat(BUDGET.envelopeChars);
    const capabilities = { experimental: { a: { b: many([], 20_000) } } };
    let deep: unknown = 0;
    for (let i = 0; i < 100; i++) deep = { a: deep };
    const init = (c: object) => ({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: c,
        clientInfo: { name: 't', version: '1' },
      },
    });
    for (const body of [
      rpc(long),
      { jsonrpc: '2.0', id: long, method: 'ping' },
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'x', arguments: many(1) } },
      init(capabilities),
      init({ experimental: { a: deep } }),
    ]) {
      const r = await answer(body);
      expect(r.status).toBe(400);
      expect(JSON.parse(r.text).error.code).toBe(-32600);
    }
    expect((await modern('tools/list', {}, capabilities)).status).toBe(400);
    const usual = { elicitation: { form: {} }, experimental: { a: { b: [1, 2] } } };
    expect((await answer(init(usual))).text).toContain('serverInfo');
    expect(
      (await modern('tools/call', call({ value: 2 }, undefined, 'math.half').params, usual)).text,
    ).toContain('structuredContent');
  });
});
