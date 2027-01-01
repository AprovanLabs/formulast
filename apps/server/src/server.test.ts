import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Client as OldClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport as OldTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { buildFormulas, openSandbox, writeCatalog } from 'formulast/build';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BUDGET, readConfig } from './config';
import { createServers } from './http';
import { createLimiter } from './limit';
import { Lru, openStore, type Store } from './store';

const tmp = mkdtempSync(join(tmpdir(), 'formulast-server-'));
const config = readConfig({
  PUBLIC_ORIGIN: 'https://f.example',
  FRAME_ORIGIN: 'https://frames.example',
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

it('limits and evicts', () => {
  let t = 0;
  const take = createLimiter(60, 2, 10, () => t);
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
