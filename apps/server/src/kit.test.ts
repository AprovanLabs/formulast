import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildFormulas, openSandbox, writeCatalog } from 'formulast/build';
import { afterAll, expect, it } from 'vitest';
import { toolsFor } from './mcp';
import { openStore } from './store';

const tmp = mkdtempSync(join(tmpdir(), 'formulast-kit-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

it('serves grids, JSON, durations, and hidden outputs over MCP', async () => {
  writeCatalog(
    tmp,
    await buildFormulas('packages/kit/fixtures/kit', 'packages/kit/src', { check: false }),
  );
  const tools = toolsFor(openStore(tmp), await openSandbox(), 'https://f.example');
  const call = async (name: string, args: object): Promise<any> =>
    tools.find((t) => t.name === name)!.run(args);

  const info = await call('tool_info', { tool_name: 'data.sheet' });
  expect(info.data.inputSchema.properties.sheet.type).toBe('object');
  expect(info.data.outputSchema.properties.trace).toBeDefined();
  const r = await call('call_tool', {
    tool_name: 'data.sheet',
    arguments: { sheet: { columns: ['n'], rows: [[2], [3]] }, extra: { nested: { ok: [true] } } },
  });
  expect(r.data).toMatchObject({ result: 10, trace: [2], report: { nested: { ok: [true] } } });

  const a = await call('call_tool', {
    tool_name: 'planning.agenda',
    arguments: { start: '2027-03-01T08:00', items: [{ topic: 'A', length: 600 }] },
  });
  expect(a.meta.units.total).toBe('s');
  const fan = await call('call_tool', { tool_name: 'finance.fan', arguments: { currency: 'EUR' } });
  expect(fan.meta.units['path.mid']).toBe('EUR');
});
