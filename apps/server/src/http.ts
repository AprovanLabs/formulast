import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { frameHeaders } from '@aprovan/patchwork/frame';
import type { Executor } from '@aprovan/rules-sandbox/host';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { BUDGET, type Config, hostOf } from './config';
import { createBudget, type Refusal } from './limit';
import { mcpFactory, ToolError } from './mcp';
import { Lru, type Store } from './store';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};
const IMMUTABLE = 'public, max-age=31536000, immutable';
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface Asset {
  body: Buffer;
  gz?: Buffer;
}
const asset = (body: Buffer | string, zip = true, level?: number): Asset => {
  const b = typeof body === 'string' ? Buffer.from(body) : body;
  return zip && b.length > 1024 ? { body: b, gz: gzipSync(b, { level }) } : { body: b };
};
const accepts = (req: IncomingMessage) => /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');

function send(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  a: Asset | string,
  headers: Record<string, string>,
) {
  const { body, gz } = typeof a === 'string' ? asset(a, false) : a;
  const zip = gz && accepts(req);
  const out = zip ? gz : body;
  res.writeHead(status, {
    'x-content-type-options': 'nosniff',
    ...headers,
    ...(gz ? { vary: 'accept-encoding' } : {}),
    ...(zip ? { 'content-encoding': 'gzip' } : {}),
    'content-length': out.length,
  });
  res.end(req.method === 'HEAD' ? undefined : out);
  return out.length;
}
const json = (
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  v: unknown,
  headers = {},
) =>
  send(req, res, status, JSON.stringify(v), {
    'content-type': TYPES['.json'],
    'cache-control': 'no-store',
    ...headers,
  });
const fail = (req: IncomingMessage, res: ServerResponse, e: ToolError, headers = {}) => {
  const b = e.body();
  json(req, res, b.error.status, b, headers);
};
const missing = (req: IncomingMessage, res: ServerResponse) =>
  fail(req, res, new ToolError('not_found', 'Not found.'));

function readBody(req: IncomingMessage, max: number): Promise<Buffer | null> {
  return new Promise((ok, no) => {
    if (Number(req.headers['content-length'] ?? 0) > max) return ok(null);
    const parts: Buffer[] = [];
    let n = 0;
    req.on('data', (c: Buffer) => {
      n += c.length;
      if (n > max) {
        parts.length = 0;
        ok(null);
      } else parts.push(c);
    });
    req.on('end', () => ok(Buffer.concat(parts)));
    req.on('error', no);
  });
}

const utf8 = new TextDecoder();
/** The JSON in a body, or undefined. */
function parse(b: Buffer): any {
  try {
    return JSON.parse(utf8.decode(b));
  } catch {
    return undefined;
  }
}
const isWhatIf = (m: any) =>
  m?.method === 'tools/call' &&
  m.params?.name === 'call_tool' &&
  m.params.arguments?.what_if !== undefined;

const refuse = (req: IncomingMessage, res: ServerResponse, { wait, shared }: Refusal) =>
  fail(
    req,
    res,
    new ToolError(
      'rate_limited',
      shared
        ? 'The server has used its budget for now. Try again later.'
        : 'Too many requests. Slow down.',
      { retryAfterMs: wait },
    ),
    { ...CORS, 'retry-after': String(Math.ceil(wait / 1000)) },
  );

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, DELETE, OPTIONS',
  'access-control-allow-headers':
    'content-type, accept, authorization, mcp-protocol-version, mcp-session-id, mcp-method, mcp-name, last-event-id',
  'access-control-expose-headers': 'mcp-session-id, mcp-protocol-version, retry-after',
};

export function createServers(config: Config, store: Store, exec: Executor, web: string) {
  const mcp = createMcpHandler(mcpFactory(store, exec, config.origin), {
    maxRequestBodySize: BUDGET.bodyBytes,
    maxSubscriptions: 16,
  });
  const admit = createBudget(config.perMinute, config.totalPerMinute);
  const files = new Lru<Asset>(64);
  const frames = new Lru<Asset>(BUDGET.cachedFrames);
  const indexFile = join(web, 'index.html');
  const index = existsSync(indexFile)
    ? readFileSync(indexFile, 'utf8')
    : '<!doctype html><title>Formulast</title>';

  const policy = (ancestors: string) =>
    [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "worker-src 'self'",
      `frame-src ${config.frameOrigin}`,
      `frame-ancestors ${ancestors}`,
      "base-uri 'none'",
      "form-action 'none'",
      "object-src 'none'",
    ].join('; ');

  const boot = `<meta name="formulast-frames" content="${escapeHtml(config.frameOrigin)}">`;
  const page = (title?: string, summary?: string) => {
    let html = index.replace('</head>', `${boot}</head>`);
    if (title) {
      html = html
        .replace(/<title>.*?<\/title>/, () => `<title>${escapeHtml(title)} · Formulast</title>`)
        .replace(
          /(<meta name="description" content=")[^"]*/,
          (_, a) => a + escapeHtml(summary ?? ''),
        );
    }
    return html;
  };
  const catalog = asset(JSON.stringify({ ...store.catalog, frames: config.frameOrigin }));
  // The frame origin can change while the catalog stays the same, as when moving hosts.
  const etag = `"${store.catalog.version}-${Buffer.from(config.frameOrigin).toString('base64url')}"`;

  const home = new URL(config.origin);
  /** Whether pages on another local hostname redirect home. */
  const local = !!home.port && !config.ancestors.length;
  // Browsers always ask again. Everything served with this is the same for every visitor.
  const fresh = {
    'cache-control':
      config.cdnMaxAge && !local ? `public, max-age=0, s-maxage=${config.cdnMaxAge}` : 'no-cache',
  };

  const client = (req: IncomingMessage) => {
    const fwd =
      config.trustProxy &&
      String(req.headers['x-forwarded-for'] ?? '')
        .split(',')
        .pop()
        ?.trim();
    return fwd || req.socket.remoteAddress || 'unknown';
  };

  async function serveMcp(req: IncomingMessage, res: ServerResponse) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...CORS, 'access-control-max-age': '86400' });
      return res.end();
    }
    const ticket = admit(client(req));
    if ('wait' in ticket) return refuse(req, res, ticket);
    let body: Buffer | undefined;
    let received = 0;
    let message: unknown;
    if (req.method === 'POST') {
      const b = await readBody(req, BUDGET.bodyBytes);
      if (!b)
        return json(
          req,
          res,
          413,
          {
            error: { code: 'invalid_argument', message: 'Request body is too large.', status: 413 },
          },
          { ...CORS, connection: 'close' },
        );
      received = b.length;
      message = parse(b);
      // Each message is one request, so each is counted.
      if (Array.isArray(message)) {
        ticket.settle(0, b.length);
        return json(
          req,
          res,
          400,
          {
            jsonrpc: '2.0',
            id: null,
            error: {
              code: -32600,
              message:
                'Batches are not supported. Send one message per request, or use what_if on call_tool.',
            },
          },
          CORS,
        );
      }
      if (isWhatIf(message)) {
        const no = ticket.reserve(BUDGET.whatIfCost);
        if (no) return refuse(req, res, no);
      }
      // The handler sees only what was read here.
      body = message === undefined ? Buffer.alloc(0) : b;
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    headers.delete('content-length');
    const start = performance.now();
    let sent = 0;
    try {
      // Work goes on when the client leaves, so it is always charged.
      const r = await mcp.fetch(
        new Request(`${config.origin}/mcp`, { method: req.method, headers, body: body as any }),
        message === undefined ? undefined : { parsedBody: message },
      );
      // No answer stays open, so each can be read whole and compressed.
      const out = asset(Buffer.from(await r.arrayBuffer()), accepts(req), 5);
      sent = send(req, res, r.status, out, { ...Object.fromEntries(r.headers), ...CORS });
    } finally {
      ticket.settle(performance.now() - start, received + sent);
    }
  }

  function serveFile(req: IncomingMessage, res: ServerResponse, path: string) {
    const file = normalize(join(web, path));
    if (!file.startsWith(web + sep) || !TYPES[extname(file)] || extname(file) === '.html')
      return false;
    if (!existsSync(file) || !statSync(file).isFile()) return false;
    const ext = extname(file);
    const a = files.get(file, () => asset(readFileSync(file), !['.woff2', '.png'].includes(ext)));
    send(req, res, 200, a, {
      'content-type': TYPES[ext],
      'cache-control': path.startsWith('/assets/') ? IMMUTABLE : 'public, max-age=300',
    });
    return true;
  }

  async function site(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', config.origin);
    const path = url.pathname;
    // Only the plain spelling, so a proxy that limits `/mcp` sees every request that reaches it.
    if (path === '/mcp')
      return /^\/mcp(\?|$)/.test(req.url ?? '') ? serveMcp(req, res) : missing(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return send(req, res, 405, 'Method not allowed', { allow: 'GET, HEAD' });
    if (path === '/health')
      return json(req, res, 200, { ok: true, formulas: store.catalog.formulas.length });
    if (path === '/api/catalog') {
      if (req.headers['if-none-match'] === etag)
        return res.writeHead(304, { etag, ...fresh }).end();
      return send(req, res, 200, catalog, { 'content-type': TYPES['.json'], etag, ...fresh });
    }
    let m = /^\/api\/formulas\/([a-z0-9-]+)(\/widget)?$/.exec(path);
    if (m) {
      const b = store.get(m[1]);
      if (!b) return missing(req, res);
      const cache =
        url.searchParams.get('v') === store.catalog.version
          ? { 'cache-control': IMMUTABLE }
          : fresh;
      if (m[2])
        return send(req, res, 200, asset(b.widget), {
          ...cache,
          'content-type': 'text/plain; charset=utf-8',
          'content-disposition': `attachment; filename="${m[1]}.widget.js"`,
        });
      return send(req, res, 200, asset(JSON.stringify(b.loaded)), {
        ...cache,
        'content-type': TYPES['.json'],
      });
    }
    if (path.startsWith('/api/') || path.startsWith('/f/')) return missing(req, res);
    if (serveFile(req, res, path)) return;
    if (path.startsWith('/assets/')) return missing(req, res);

    // Locally, keep visitors on the origin frames trust.
    const host = req.headers.host;
    if (local && host && host !== home.host && /^(localhost|127\.0\.0\.1):\d+$/.test(host)) {
      res.writeHead(302, { location: `${config.origin}${path}${url.search}` });
      return res.end();
    }

    m = /^\/(formulas|embed)\/([a-z0-9-]+)\/?$/.exec(path);
    const entry = m ? store.entry(m[2]) : undefined;
    const embed = m?.[1] === 'embed';
    const next = m && !entry ? store.successor(m[2]) : undefined;
    if (next)
      return send(req, res, 308, '', { location: `/${m![1]}/${next.id}${url.search}`, ...fresh });
    const known = m
      ? !!entry
      : path === '/' || path === '/agents' || /^\/(formulas|c\/[a-z]+)\/?$/.test(path);
    send(
      req,
      res,
      known ? 200 : 404,
      asset(page(entry?.title ?? (path === '/agents' ? 'For agents' : undefined), entry?.summary)),
      {
        'content-type': TYPES['.html'],
        ...(known ? fresh : { 'cache-control': 'no-cache' }),
        'content-security-policy': policy(embed ? '*' : "'none'"),
        'referrer-policy': 'strict-origin-when-cross-origin',
        ...(embed ? {} : { 'x-frame-options': 'DENY' }),
      },
    );
  }

  const ancestors = [config.origin, ...config.ancestors];
  function frameSite(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', config.frameOrigin);
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return send(req, res, 405, 'Method not allowed', {});
    if (url.pathname === '/health') return json(req, res, 200, { ok: true });
    const m = /^\/f\/([\w-]+)$/.exec(url.pathname);
    const doc = m && store.frame(m[1]);
    if (!doc) return send(req, res, 404, 'Not found', { 'content-type': 'text/plain' });
    // Browsers check every ancestor, so a frame inside an embed must allow any site.
    const headers = frameHeaders(doc.headers, {
      ancestor: url.searchParams.has('embed') ? '*' : ancestors,
    });
    send(
      req,
      res,
      200,
      frames.get(m[1], () => asset(doc.body)),
      headers,
    );
  }

  const wrap = (h: (q: IncomingMessage, s: ServerResponse) => unknown): Server => {
    const s = createServer((req, res) => {
      Promise.resolve()
        .then(() => h(req, res))
        .catch((e) => {
          console.error(e);
          if (res.headersSent) res.destroy();
          else fail(req, res, new ToolError('internal', 'Something went wrong.'));
        });
    });
    s.requestTimeout = 15_000;
    s.headersTimeout = 10_000;
    return s;
  };
  const close = () => mcp.close();
  if (config.framePort !== config.port) return { site: wrap(site), frames: wrap(frameSite), close };

  // One port. The frame hostname reaches only frames, and every other hostname only the site.
  const { protocol, host } = new URL(config.frameOrigin);
  const frameHost = hostOf(protocol, host);
  const shared = wrap((req, res) =>
    hostOf(protocol, req.headers.host) === frameHost ? frameSite(req, res) : site(req, res),
  );
  return { site: shared, frames: shared, close };
}
