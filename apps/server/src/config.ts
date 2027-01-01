/** Every bound the server keeps. */
export const BUDGET = {
  bodyBytes: 512 * 1024,
  /** Characters of an MCP message outside a tool's arguments, and how deep it may nest. */
  envelopeChars: 32 * 1024,
  envelopeDepth: 32,
  /** Longest error message. */
  errorChars: 4000,
  /** Units of MCP work per client per minute, and the burst allowed. */
  perMinute: 120,
  burst: 60,
  clients: 10_000,
  /** Most one request costs. */
  maxCost: 120,
  /** MCP requests one client runs at once, and how many more may wait their turn. */
  inFlight: 4,
  turns: 64,
  /** Requests of all clients waiting their turn, and for how long. */
  allTurns: 512,
  turnMs: 10_000,
  /** Units of MCP work per minute for all clients together. */
  totalPerMinute: 600,
  /** Minutes of that budget that can be spent at once. */
  totalBurstMinutes: 2,
  /** One unit covers this much time or this many bytes. Every request costs at least one. */
  unitMs: 25,
  unitBytes: 16 * 1024,
  /** Least a what-if request costs. */
  whatIfCost: 5,
  /** Formulas and assembled frames held in memory. */
  cachedFormulas: 64,
  cachedFrames: 24,
  workers: 2,
  queue: 32,
  waitMs: 3000,
  timeoutMs: 4000,
  bytecodeBytes: 4 * 1024 * 1024,
  /** What-if requests under way at once. Each runs one calculation at a time. */
  whatIfs: 4,
  searchLimit: 50,
  listLimit: 5000,
};

export interface Config {
  host: string;
  port: number;
  /** Equal to `port` when both share one port and the hostname tells them apart. */
  framePort: number;
  /** Public origin of the site. */
  origin: string;
  /** Public origin that serves frames. Must differ from `origin`. */
  frameOrigin: string;
  /** Further origins allowed to show frames, such as a dev server. */
  ancestors: string[];
  /** Whether to trust the last X-Forwarded-For entry. */
  trustProxy: boolean;
  perMinute: number;
  totalPerMinute: number;
  /** Seconds a CDN in front may keep pages and catalog data. 0 keeps them out of it. */
  cdnMaxAge: number;
}

const originOf = (name: string, v: string) => {
  try {
    const u = new URL(v);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.origin;
  } catch {}
  throw new Error(`${name} must be an http(s) origin`);
};
const int = (name: string, v: string | undefined, d: number) => {
  if (v === undefined || v === '') return d;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a whole number`);
  return n;
};

/** The hostname and port of an origin or a Host header, in one spelling. */
export function hostOf(protocol: string, host: string | undefined) {
  if (!host || !/^[a-z0-9.:[\]-]+$/i.test(host)) return undefined;
  try {
    const u = new URL(`${protocol}//${host}`);
    return u.host.replace(/\.(?=:|$)/, '');
  } catch {
    return undefined;
  }
}

export function readConfig(env: Record<string, string | undefined>): Config {
  const port = int('PORT', env.PORT, 3800);
  const framePort = int('FRAME_PORT', env.FRAME_PORT, port + 1);
  const origin = originOf('PUBLIC_ORIGIN', env.PUBLIC_ORIGIN || `http://127.0.0.1:${port}`);
  const frameOrigin = originOf('FRAME_ORIGIN', env.FRAME_ORIGIN || `http://localhost:${framePort}`);
  if (origin === frameOrigin) throw new Error('FRAME_ORIGIN must differ from PUBLIC_ORIGIN');
  const ancestors = (env.EXTRA_ORIGINS || '')
    .split(',')
    .filter(Boolean)
    .map((o) => originOf('EXTRA_ORIGINS', o.trim()));
  if (framePort === port) {
    const { protocol } = new URL(frameOrigin);
    const name = (o: string) => hostOf(protocol, new URL(o).host);
    if ([origin, ...ancestors].some((o) => name(o) === name(frameOrigin)))
      throw new Error('FRAME_ORIGIN needs a hostname of its own when FRAME_PORT equals PORT');
  }
  const perMinute =
    int('RATE_PER_MINUTE', env.RATE_PER_MINUTE, BUDGET.perMinute) || BUDGET.perMinute;
  return {
    host: env.HOST || '127.0.0.1',
    port,
    framePort,
    origin,
    frameOrigin,
    ancestors,
    trustProxy: env.TRUST_PROXY === '1',
    perMinute,
    totalPerMinute:
      int('TOTAL_PER_MINUTE', env.TOTAL_PER_MINUTE, 0) ||
      Math.max(BUDGET.totalPerMinute, perMinute),
    cdnMaxAge: int('CDN_MAX_AGE', env.CDN_MAX_AGE, 0),
  };
}
