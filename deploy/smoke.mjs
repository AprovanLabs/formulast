// Checks a running deployment: the site, frames on their own origin, and MCP.
//   node deploy/smoke.mjs https://www.example.com https://frames.example.net
//   node deploy/smoke.mjs http://127.0.0.1:3800 http://localhost:3801
// SMOKE_CONNECT=host:port sends every request there, to test public origins on a local server.
// SMOKE_CONNECT_FRAMES=host:port does the same for frames alone.
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';

const [site, frames] = process.argv.slice(2, 4).map((o) => new URL(o).origin);
if (!frames) {
  console.error('Usage: node deploy/smoke.mjs <site origin> <frame origin>');
  process.exit(2);
}

function ask(url, { method = 'GET', headers = {}, body } = {}) {
  const u = new URL(url);
  const via =
    (u.origin === frames && process.env.SMOKE_CONNECT_FRAMES) || process.env.SMOKE_CONNECT;
  const to = via ? new URL(`http://${via}`) : u;
  const lib = to.protocol === 'https:' ? https : http;
  return new Promise((ok, no) => {
    const req = lib.request(
      {
        host: to.hostname,
        port: to.port,
        path: u.pathname + u.search,
        method,
        headers: { host: u.host, ...headers },
        timeout: 30_000,
      },
      (res) => {
        const parts = [];
        res.on('data', (c) => parts.push(c));
        res.on('end', () =>
          ok({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(parts).toString(),
          }),
        );
      },
    );
    req.on('timeout', () => req.destroy(new Error(`${url} timed out`)));
    req.on('error', no);
    req.end(body);
  });
}

async function get(url, status = 200) {
  const r = await ask(url);
  assert.equal(r.status, status, `${url} answered ${r.status}`);
  return r;
}

async function tool(name, args) {
  const r = await ask(`${site}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  assert.equal(r.status, 200, `/mcp answered ${r.status}: ${r.text.slice(0, 200)}`);
  const data = r.text.startsWith('{') ? r.text : /^data: (.*)$/m.exec(r.text)?.[1];
  const { result } = JSON.parse(data);
  assert.ok(result && !result.isError, `${name} failed: ${r.text.slice(0, 300)}`);
  return result.structuredContent.data;
}

const csp = (r) => r.headers['content-security-policy'] ?? '';

const home = await get(`${site}/`);
assert.ok(csp(home).includes(`frame-src ${frames}`), 'The site does not allow the frame origin');
const catalog = JSON.parse((await get(`${site}/api/catalog`)).text);
assert.equal(catalog.frames, frames);
const { id } = catalog.formulas[0];
const f = JSON.parse((await get(`${site}/api/formulas/${id}`)).text);
await get(`${site}/formulas/${id}`);
assert.ok(csp(await get(`${site}/embed/${id}`)).includes('frame-ancestors *'));
await get(`${site}/embed.js`);

const frame = await get(`${frames}/f/${f.frame}`);
assert.ok(csp(frame).startsWith('sandbox allow-scripts;'), 'The frame is not sandboxed');
assert.ok(csp(frame).split(/[ ;]+/).includes(site), `Frames may not be shown on ${site}`);
await get(`${site}/f/${f.frame}`, 404);
await get(`${frames}/`, 404);
await get(`${frames}/api/catalog`, 404);

const info = await tool('tool_info', { tool_name: f.tool });
assert.equal(info.name, f.tool);
await tool('call_tool', { tool_name: f.tool, arguments: f.examples[0].inputs });
const batch = await ask(`${site}/mcp`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
  body: JSON.stringify([1, 2].map((id) => ({ jsonrpc: '2.0', id, method: 'tools/list' }))),
});
assert.equal(batch.status, 400, `/mcp answered a batch with ${batch.status}`);

console.log(`OK: ${catalog.formulas.length} formulas at ${site}, frames at ${frames}`);
