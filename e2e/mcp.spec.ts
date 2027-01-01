import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { expect, test } from '@playwright/test';

const ask = async (c: Client, name: string, args: Record<string, unknown>) => {
  const r: any = await c.callTool({ name, arguments: args });
  expect(JSON.parse(r.content.map((b: any) => b.text).join('\n'))).toEqual(r.structuredContent);
  return r.structuredContent;
};

async function flow(c: Client) {
  const found = await ask(c, 'search_tools', { query: 'loan payment', limit: 3 });
  const name = 'finance.loanPayment';
  expect(found.data.map((t: any) => t.name)).toContain(name);
  const info = await ask(c, 'tool_info', { tool_name: name });
  expect(info.data.inputSchema.required).toContain('principal');
  const r = await ask(c, 'call_tool', {
    tool_name: name,
    arguments: { principal: 200000, rate: 6, years: 30 },
  });
  expect(r.data.payment).toBeCloseTo(1199.1, 2);
  const bad: any = await c.callTool({
    name: 'call_tool',
    arguments: { tool_name: name, arguments: { principal: -1 } },
  });
  expect(bad.isError).toBe(true);
}

test('an MCP client over HTTP', async ({ baseURL }) => {
  const c = new Client({ name: 'e2e', version: '1' }, { versionNegotiation: { mode: 'auto' } });
  await c.connect(new StreamableHTTPClientTransport(new URL('/mcp', baseURL)));
  await flow(c);
  await c.close();
});

test('an MCP client over stdio', async () => {
  const c = new Client({ name: 'e2e', version: '1' });
  await c.connect(new StdioClientTransport({ command: process.execPath, args: ['dist/mcp.mjs'] }));
  await flow(c);
  await c.close();
});
