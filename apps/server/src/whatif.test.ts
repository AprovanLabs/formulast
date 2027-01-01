import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { buildFormulas, openSandbox, writeCatalog } from 'formulast/build';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { BUDGET, readConfig } from './config';
import { createServers } from './http';
import { toolsFor } from './mcp';
import { openStore, type Store } from './store';
import { unitsFor } from './whatif';

const tmp = mkdtempSync(join(tmpdir(), 'formulast-whatif-'));
let store: Store;
let servers: ReturnType<typeof createServers>;
const client = new Client({ name: 't', version: '1' }, { versionNegotiation: { mode: 'auto' } });

beforeAll(async () => {
  writeCatalog(
    tmp,
    await buildFormulas('packages/kit/fixtures/formulas', 'packages/kit/src', { check: false }),
  );
  store = openStore(tmp);
  const config = readConfig({
    PUBLIC_ORIGIN: 'https://f.example',
    FRAME_ORIGIN: 'https://frames.example',
    RATE_PER_MINUTE: '10000',
  });
  servers = createServers(config, store, await openSandbox(), tmp);
  await new Promise<void>((done) => servers.site.listen(0, '127.0.0.1', done));
  const { port } = servers.site.address() as AddressInfo;
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
});
afterAll(async () => {
  await client.close();
  await servers.close();
  servers.site.close();
  servers.frames.close();
  rmSync(tmp, { recursive: true, force: true });
});

const call = (what_if: object, args: object = { balance: 100 }, tool_name = 'finance.growth') =>
  client.callTool({
    name: 'call_tool',
    arguments: { tool_name, arguments: args, what_if },
  }) as Promise<any>;

it('runs each kind of what-if analysis through call_tool', async () => {
  const c = await call({
    type: 'compare',
    scenarios: [{ name: 'A', arguments: {} }, { arguments: { years: 1 } }],
    outputs: ['total'],
  });
  expect(c.structuredContent.data.scenarios[1].change.total).toBeCloseTo(-11);
  expect(c.structuredContent.meta).toMatchObject({ tool: 'finance.growth', runs: 2 });
  expect(c.structuredContent.meta.caution).toBeTruthy();

  const s = await call({ type: 'sweep', vary: [{ input: 'rate', from: 0, to: 20, steps: 5 }] });
  expect(s.structuredContent.data.rows).toHaveLength(5);
  const again = await call({ type: 'sweep', vary: [{ input: 'rate', from: 0, to: 20, steps: 5 }] });
  expect(again.structuredContent).toEqual(s.structuredContent);

  const g = await call({ type: 'seek', input: 'balance', target: 242 });
  expect(g.structuredContent.data).toMatchObject({ status: 'found', value: 200 });
  expect(g.structuredContent.meta.url).toContain('balance=200');
  const none = await call({ type: 'seek', input: 'rate', target: 1e6 });
  expect(none.isError).toBeFalsy();
  expect(none.structuredContent.data.status).toBe('none');

  const b = await call({ type: 'batch', rows: [{ value: 4 }, { value: 13 }] }, {}, 'math.half');
  expect(b.structuredContent.data).toMatchObject({ succeeded: 1, failed: 1 });
  const u = await call(
    { type: 'sweep', vary: [{ input: 'stops', values: [true, false] }] },
    { speed: 10, hours: 1 },
    'physics.trip',
  );
  expect(u.structuredContent.meta.units.outSpeed).toBe('km/h');
});

it('refuses malformed what-if requests', async () => {
  const r = await call({ type: 'seek', input: 'nope', target: 1 });
  expect(JSON.parse(r.content[0].text).error.code).toBe('invalid_argument');
  expect((await call({ type: 'other' })).isError).toBe(true);
  expect((await call({ type: 'batch', rows: [] })).isError).toBe(true);
});

it('limits how many analyses run at once', async () => {
  const tools = toolsFor(store, await openSandbox(), 'https://f.example');
  const run = tools.find((t) => t.name === 'call_tool')!.run;
  const args = {
    tool_name: 'math.half',
    arguments: { value: 2 },
    what_if: { type: 'batch', rows: [{}] },
  };
  const all = await Promise.allSettled(Array.from({ length: BUDGET.whatIfs + 1 }, () => run(args)));
  expect(all.filter((r) => r.status === 'rejected')).toHaveLength(1);
  await expect(run(args)).resolves.toBeDefined();
});

it('gives units per row when they differ between rows', async () => {
  const base = { speed: 10, hours: 1, stops: true, rest: 10 };
  const s = await call(
    { type: 'sweep', vary: [{ input: 'units' }], outputs: ['outDistance', 'outHours'] },
    base,
    'physics.trip',
  );
  const { data, meta } = s.structuredContent;
  expect(meta.units.outDistance).toBeUndefined();
  expect(meta.units.outHours).toBe('h');
  expect(data.rows.map((r: any) => r.units)).toEqual([
    { outDistance: 'km' },
    { outDistance: 'mi' },
  ]);

  const b = await call({ type: 'batch', rows: [{ units: 'us' }, {}] }, base, 'physics.trip');
  expect(b.structuredContent.data.rows[0].units).toMatchObject({
    outDistance: 'mi',
    'path.gone': 'mi',
  });
  // A shared input stays as given.
  expect(b.structuredContent.data.rows[0].outputs.restTotal).toBe(10);

  const one = await call({ type: 'batch', rows: [{ units: 'us' }] }, base, 'physics.trip');
  expect(one.structuredContent.meta.units.outDistance).toBe('mi');
  expect(one.structuredContent.data.rows[0].units).toBeUndefined();

  const c = await call(
    { type: 'compare', scenarios: [{ arguments: {} }, { arguments: { units: 'us' } }] },
    base,
    'physics.trip',
  );
  expect(c.structuredContent.data.scenarios[1].units.outDistance).toBe('mi');
  expect(c.structuredContent.data.scenarios[1].unlike).toContain('outDistance');
});

it('reads units that follow an output the rows leave out', async () => {
  const f = store.get('trip')!.loaded;
  const g = {
    ...f,
    outputs: {
      ...f.outputs,
      outHours: {
        ...f.outputs.outHours,
        follows: { solved: { outHours: { unit: 'min' } } },
      },
    },
  } as typeof f;
  const unitsOf = (o: typeof f.outputs) => ({ outHours: o.outHours.unit! });
  const rows = [{ outputs: { outHours: 1 } }, { outputs: { outHours: 2 } }];
  const reads = [{ solved: 'outDistance' }, { solved: 'outHours' }];
  const r = { type: 'batch' as const, rows, succeeded: 2, failed: 0 };
  expect(unitsFor(g, {}, r, [{}, {}], unitsOf, reads)).toEqual({});
  expect(rows[1]).toMatchObject({ units: { outHours: 'min' } });
  const seek = { type: 'seek' as const, status: 'none' as const, input: 'speed' } as any;
  expect(unitsFor(g, {}, seek, [{}], unitsOf, [reads[1]])).toEqual({ outHours: 'min' });
});
