import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { type IncomingHttpHeaders, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Client as OldClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport as OldTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { buildFormulas, openSandbox, writeCatalog } from 'formulast/build';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BUDGET, type Config, readConfig } from './config';
import { createServers } from './http';
import { costOf, createBudget, createLimiter, type Ticket } from './limit';
import { Lru, openStore, type Store } from './store';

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

async function using<T>(c: Config, f: (s: typeof servers, at: string) => Promise<T>, from = store) {
  const s = createServers(c, from, await openSandbox(), join(tmp, 'web'));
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
    // 50 of 120 are left for everyone else.
    (admit('b') as Ticket).settle(BUDGET.unitMs * 50, 0);
    expect(admit('c')).toEqual({ wait: 1000, shared: true });
    t = 1000;
    const c = admit('c') as Ticket;
    expect(c.reserve(5)).toEqual({ wait: 4000, shared: true });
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
