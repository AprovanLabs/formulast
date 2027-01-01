import { check, refuse } from 'formulast';
import { fromUtf8, utf8 } from 'formulast/lib/bytes';

export interface Uri {
  scheme: string | null;
  authority: string | null;
  path: string;
  query: string | null;
  fragment: string | null;
}
export interface Authority {
  userinfo: string | null;
  host: string;
  port: string | null;
}

const UNRESERVED = 'A-Za-z0-9\\-._~';
const SUB = "!$&'()*+,;=";
const bad = (extra: string) => new RegExp(`[^${UNRESERVED}${SUB}%${extra}]`);
const BAD_PATH = bad(':@/');
const BAD_QUERY = bad(':@/?');
const BAD_USER = bad(':');
const BAD_HOST = bad('');
const isUnreserved = (c: number) =>
  (c >= 48 && c <= 57) ||
  (c >= 65 && c <= 90) ||
  (c >= 97 && c <= 122) ||
  c === 45 ||
  c === 46 ||
  c === 95 ||
  c === 126;

const hex = (b: number) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`;

/** Percent-encodes everything but unreserved characters. */
export function encode(s: string): string {
  let out = '';
  for (const b of utf8(s)) out += isUnreserved(b) ? String.fromCharCode(b) : hex(b);
  return out;
}

/** Decodes percent escapes as UTF-8, or returns null when the bytes are not UTF-8. */
export function decode(s: string, plus: boolean): string | null {
  const t = plus ? s.replace(/\+/g, ' ') : s;
  if (!t.includes('%')) return t;
  const bytes: number[] = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '%') {
      bytes.push(parseInt(t.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(t.charCodeAt(i));
  }
  return fromUtf8(bytes);
}

function valid(s: string, re: RegExp, what: string, field: string, lenient: boolean): string {
  check(
    !/%(?![0-9A-Fa-f]{2})/.test(s),
    `The ${what} has a % that is not followed by two hex digits. Write a literal % as %25.`,
    field,
  );
  const m = re.exec(s);
  if (!m) return s;
  if (lenient) {
    let out = '';
    for (const ch of s) out += re.test(ch) ? encode(ch) : ch;
    return out;
  }
  const ch = String.fromCodePoint(s.codePointAt(m.index)!);
  const shown = ch === ' ' ? 'a space' : ch < ' ' ? 'a control character' : `“${ch}”`;
  return refuse(
    `RFC 3986 does not allow ${shown} in the ${what}. Write it as ${encode(ch)}${what === 'host' ? '' : ' or turn on encoding of disallowed characters'}.`,
    field,
  );
}

function ipv4(s: string): boolean {
  const p = s.split('.');
  return p.length === 4 && p.every((x) => /^(0|[1-9]\d{0,2})$/.test(x) && Number(x) <= 255);
}

function ipv6(s: string): boolean {
  let t = s;
  let tail = 0;
  if (t.includes('.')) {
    const c = t.lastIndexOf(':');
    if (c < 0 || !ipv4(t.slice(c + 1))) return false;
    t = t.slice(0, c + 1);
    if (!t.endsWith('::')) t = t.slice(0, -1);
    tail = 2;
  }
  const halves = t.split('::');
  if (halves.length > 2) return false;
  const count = (h: string) => {
    if (!h) return 0;
    const g = h.split(':');
    return g.every((x) => /^[0-9A-Fa-f]{1,4}$/.test(x)) ? g.length : -100;
  };
  const n = count(halves[0]) + (halves.length > 1 ? count(halves[1]) : 0) + tail;
  return halves.length === 2 ? n >= 0 && n < 8 : n === 8;
}

export function splitAuthority(a: string): Authority {
  const at = a.indexOf('@');
  const userinfo = at < 0 ? null : a.slice(0, at);
  const rest = a.slice(at + 1);
  const colon = rest.indexOf(':', rest[0] === '[' ? rest.indexOf(']') : 0);
  return colon < 0
    ? { userinfo, host: rest, port: null }
    : { userinfo, host: rest.slice(0, colon), port: rest.slice(colon + 1) };
}

const joinAuthority = (a: Authority) =>
  (a.userinfo === null ? '' : `${a.userinfo}@`) + a.host + (a.port === null ? '' : `:${a.port}`);

function checkAuthority(a: string, field: string, lenient: boolean): string {
  const at = a.indexOf('@');
  check(
    at < 0 || a.indexOf('@', at + 1) < 0,
    'The authority has more than one @. Write an extra @ as %40.',
    field,
  );
  const rest = a.slice(at + 1);
  if (rest[0] === '[') {
    const end = rest.indexOf(']');
    check(end > 0, 'The IP address in brackets is missing its closing ].', field);
    const ip = rest.slice(1, end);
    check(
      ipv6(ip) || /^[vV][0-9A-Fa-f]+\.[A-Za-z0-9\-._~!$&'()*+,;=:]+$/.test(ip),
      `“${ip.slice(0, 50)}” is not a valid IPv6 address. RFC 3986 has no zone identifiers such as %25eth0.`,
      field,
    );
    check(
      end === rest.length - 1 || rest[end + 1] === ':',
      'Only a :port may follow an IP address in brackets.',
      field,
    );
  }
  const p = splitAuthority(a);
  if (p.userinfo !== null) p.userinfo = valid(p.userinfo, BAD_USER, 'user info', field, lenient);
  if (p.host[0] !== '[') {
    check(
      !Array.from(p.host).some((c) => c.charCodeAt(0) > 127),
      'The host has non-ASCII characters. Convert it to its punycode (xn--) form first; this tool does not do that.',
      field,
    );
    valid(p.host, BAD_HOST, 'host', field, false);
  }
  if (p.port !== null) {
    check(/^\d*$/.test(p.port), `The port “${p.port.slice(0, 30)}” must be digits only.`, field);
    check(p.port.length <= 15, 'The port is too long.', field);
  }
  return joinAuthority(p);
}

export function parse(s: string, field: string, lenient: boolean): Uri {
  let rest = s;
  let fragment: string | null = null;
  let query: string | null = null;
  let scheme: string | null = null;
  let authority: string | null = null;
  const h = rest.indexOf('#');
  if (h >= 0) {
    fragment = rest.slice(h + 1);
    rest = rest.slice(0, h);
  }
  const q = rest.indexOf('?');
  if (q >= 0) {
    query = rest.slice(q + 1);
    rest = rest.slice(0, q);
  }
  const colon = rest.indexOf(':');
  const slash = rest.indexOf('/');
  if (colon >= 0 && (slash < 0 || colon < slash)) {
    scheme = rest.slice(0, colon);
    check(
      /^[A-Za-z][A-Za-z0-9+\-.]*$/.test(scheme),
      `“${scheme.slice(0, 40)}” before the first colon is not a valid scheme. For a relative path with a colon, start it with ./.`,
      field,
    );
    rest = rest.slice(colon + 1);
  }
  if (rest.startsWith('//')) {
    const end = rest.indexOf('/', 2);
    authority = checkAuthority(end < 0 ? rest.slice(2) : rest.slice(2, end), field, lenient);
    rest = end < 0 ? '' : rest.slice(end);
  }
  return {
    scheme,
    authority,
    path: valid(rest, BAD_PATH, 'path', field, lenient),
    query: query === null ? null : valid(query, BAD_QUERY, 'query', field, lenient),
    fragment: fragment === null ? null : valid(fragment, BAD_QUERY, 'fragment', field, lenient),
  };
}

export const write = (u: Uri) =>
  (u.scheme === null ? '' : `${u.scheme}:`) +
  (u.authority === null ? '' : `//${u.authority}`) +
  u.path +
  (u.query === null ? '' : `?${u.query}`) +
  (u.fragment === null ? '' : `#${u.fragment}`);

/** RFC 3986 section 5.2.4, keeping the output as a stack of segments. */
export function removeDots(path: string): string {
  let i = 0;
  const out: string[] = [];
  const n = path.length;
  let lead = false; // a "/" stands in front of position i
  for (;;) {
    if (!lead) {
      if (i >= n) break;
      if (path.startsWith('../', i)) {
        i += 3;
        continue;
      }
      if (path.startsWith('./', i)) {
        i += 2;
        continue;
      }
      if (path[i] === '/') {
        lead = true;
        i++;
        continue;
      }
      const rest = n - i;
      if ((rest === 1 && path[i] === '.') || (rest === 2 && path.startsWith('..', i))) break;
      let e = path.indexOf('/', i);
      if (e < 0) e = n;
      out.push(path.slice(i, e));
      i = e;
      continue;
    }
    let e = path.indexOf('/', i);
    if (e < 0) e = n;
    const seg = path.slice(i, e);
    if (seg === '.' || seg === '..') {
      if (seg === '..') out.pop();
      i = e < n ? e + 1 : n;
      if (e === n) {
        out.push('/');
        break;
      }
      continue;
    }
    out.push(`/${seg}`);
    lead = false;
    i = e;
  }
  return out.join('');
}

function guard(u: Uri, field: string): Uri {
  check(
    u.authority !== null || !u.path.startsWith('//'),
    'Removing dot segments leaves a path starting with // and no authority, which RFC 3986 cannot write back unambiguously.',
    field,
  );
  return u;
}

/** RFC 3986 section 5.2.2, strict. */
export function resolve(base: Uri, r: Uri): Uri {
  const t: Uri = {
    scheme: base.scheme,
    authority: base.authority,
    path: base.path,
    query: r.query,
    fragment: r.fragment,
  };
  if (r.scheme !== null) {
    t.scheme = r.scheme;
    t.authority = r.authority;
    t.path = removeDots(r.path);
  } else if (r.authority !== null) {
    t.authority = r.authority;
    t.path = removeDots(r.path);
  } else if (r.path === '') {
    if (r.query === null) t.query = base.query;
  } else if (r.path[0] === '/') t.path = removeDots(r.path);
  else {
    const merged =
      base.authority !== null && base.path === ''
        ? `/${r.path}`
        : base.path.slice(0, base.path.lastIndexOf('/') + 1) + r.path;
    t.path = removeDots(merged);
  }
  return guard(t, 'url');
}

const escapes = (s: string) =>
  s.replace(/%([0-9A-Fa-f]{2})/g, (m, h: string) => {
    const c = parseInt(h, 16);
    return isUnreserved(c) ? String.fromCharCode(c) : m.toUpperCase();
  });

export const DEFAULT_PORTS = new Map<string, string>([
  ['http', '80'],
  ['https', '443'],
  ['ws', '80'],
  ['wss', '443'],
  ['ftp', '21'],
]);

/** RFC 3986 sections 6.2.2 and 6.2.3. */
export function normalize(u: Uri): Uri {
  const scheme = u.scheme!.toLowerCase();
  const port = DEFAULT_PORTS.get(scheme);
  let path = removeDots(escapes(u.path));
  let authority = u.authority;
  if (authority !== null) {
    const a = splitAuthority(authority);
    if (a.userinfo !== null) a.userinfo = escapes(a.userinfo);
    a.host = escapes(a.host.toLowerCase()).replace(/%[0-9A-F]{2}|[^%]+/g, (m) =>
      m[0] === '%' ? m : m.toLowerCase(),
    );
    if (port !== undefined && (a.port === '' || a.port === port)) a.port = null;
    authority = joinAuthority(a);
    if (port !== undefined && path === '') path = '/';
  }
  return guard(
    {
      scheme,
      authority,
      path,
      query: u.query === null ? null : escapes(u.query),
      fragment: u.fragment === null ? null : escapes(u.fragment),
    },
    'url',
  );
}
