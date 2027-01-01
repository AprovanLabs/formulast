import { check, refuse } from 'formulast';
import entities from './entities.json';

export interface Ctx {
  quotes: boolean;
  form: 'auto' | 'quoted' | 'bare';
  ascii: boolean;
  delimiter: string;
  /** Tally of "from\u0000to" pairs. */
  tally: Map<string, { from: string; to: string; count: number }>;
  total: number;
  wrapped: boolean;
  notes: string[];
}

const fail = (m: string): never => refuse(m, 'input');
const need = (ok: unknown, m: string) => check(ok, m, 'input');

function swap(x: Ctx, from: string, to: string): string {
  const k = `${from.length}:${from}${to}`;
  const t = x.tally.get(k);
  if (t) t.count++;
  else x.tally.set(k, { from, to, count: 1 });
  x.total++;
  return to;
}

const hex4 = (c: number) => c.toString(16).padStart(4, '0');
const hex2 = (c: number) => c.toString(16).padStart(2, '0');
const isHex = (s: string, n: number) => s.length === n && /^[0-9a-fA-F]+$/.test(s);
const lone = (s: string, i: number) => {
  const c = s.charCodeAt(i);
  if (c < 0xd800 || c > 0xdfff) return false;
  if (c < 0xdc00) {
    const d = s.charCodeAt(i + 1);
    return !(d >= 0xdc00 && d <= 0xdfff);
  }
  const p = s.charCodeAt(i - 1);
  return !(p >= 0xd800 && p <= 0xdbff);
};

export function noLone(s: string, what: string) {
  for (let i = 0; i < s.length; i++)
    if (lone(s, i)) fail(`${what} cannot hold an unpaired surrogate character.`);
}

const wrap = (x: Ctx, body: string, q: string) => {
  x.wrapped = x.quotes;
  return x.quotes ? q + body + q : body;
};

/** Strips surrounding quotes when the text is a whole literal. */
function unwrap(x: Ctx, s: string, qs: string, strict = false) {
  if (x.form === 'bare') return { body: s, q: qs[0] };
  let t = s.trim();
  if (strict) {
    let a = 0;
    let b = s.length;
    while (a < b && ' \t\n\r'.includes(s[a])) a++;
    while (b > a && ' \t\n\r'.includes(s[b - 1])) b--;
    t = s.slice(a, b);
  }
  if (t.length && qs.includes(t[0])) {
    need(
      t.length >= 2 && t[t.length - 1] === t[0],
      `The literal opens with ${t[0]} but does not end with it.`,
    );
    x.wrapped = true;
    return { body: t.slice(1, -1), q: t[0] };
  }
  need(x.form !== 'quoted', `Expected a literal wrapped in ${qs[0]} quotes.`);
  return { body: s, q: qs[0] };
}

const SIMPLE: Record<number, string> = { 8: '\\b', 9: '\\t', 10: '\\n', 12: '\\f', 13: '\\r' };
const BACK = new Map([
  ['b', '\b'],
  ['t', '\t'],
  ['n', '\n'],
  ['f', '\f'],
  ['r', '\r'],
]);

// JSON
export function escJson(s: string, x: Ctx) {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const c = s.charCodeAt(i);
    let e = '';
    if (ch === '"' || ch === '\\') e = `\\${ch}`;
    else if (c < 32) e = SIMPLE[c] ?? `\\u${hex4(c)}`;
    else if ((x.ascii && c > 126) || (c >= 0xd800 && lone(s, i))) e = `\\u${hex4(c)}`;
    out.push(e ? swap(x, ch, e) : ch);
  }
  return wrap(x, out.join(''), '"');
}

export function unJson(s: string, x: Ctx) {
  const { body } = unwrap(x, s, '"', true);
  const out: string[] = [];
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    const c = body.charCodeAt(i);
    if (ch === '"') fail(`Unescaped double quote at position ${i + 1}. Write it as \\".`);
    if (c < 32)
      fail(
        `Raw control character U+${hex4(c).toUpperCase()} at position ${i + 1}. JSON requires an escape such as \\n.`,
      );
    if (ch !== '\\') {
      out.push(ch);
      continue;
    }
    const n = body[++i];
    if (n === undefined) fail('The text ends with a lone backslash.');
    if (n === 'u') {
      const h = body.slice(i + 1, i + 5);
      need(isHex(h, 4), `\\u needs four hex digits at position ${i}.`);
      out.push(swap(x, `\\u${h}`, String.fromCharCode(parseInt(h, 16))));
      i += 4;
    } else if (n === '"' || n === '\\' || n === '/') out.push(swap(x, `\\${n}`, n));
    else {
      const v = BACK.get(n);
      if (v === undefined) fail(`\\${n} is not a JSON escape (position ${i}).`);
      out.push(swap(x, `\\${n}`, v!));
    }
  }
  return out.join('');
}

// JavaScript
export function escJs(s: string, x: Ctx) {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const c = s.charCodeAt(i);
    let e = '';
    if (ch === '"' || ch === '\\') e = `\\${ch}`;
    // Bare content must be safe inside any of the three kinds of quotes.
    else if (
      !x.quotes &&
      (ch === "'" || ch === '`' || (ch === '$' && (s[i + 1] === '{' || i === s.length - 1)))
    )
      e = `\\${ch}`;
    else if (c === 11) e = '\\v';
    else if (c < 32 || c === 127) e = SIMPLE[c] ?? `\\x${hex2(c)}`;
    else if (c === 0x2028 || c === 0x2029 || (x.ascii && c > 126) || (c >= 0xd800 && lone(s, i)))
      e = `\\u${hex4(c)}`;
    out.push(e ? swap(x, ch, e) : ch);
  }
  return wrap(x, out.join(''), '"');
}

export function unJs(s: string, x: Ctx) {
  const { body, q } = unwrap(x, s, '"\'`');
  const tpl = q === '`';
  const out: string[] = [];
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === q) fail(`Unescaped ${q} at position ${i + 1}. Write it as \\${q}.`);
    if (tpl) {
      if (ch === '$' && body[i + 1] === '{') fail('Template substitutions are not supported.');
      if (ch === '\r') {
        if (body[i + 1] === '\n') i++;
        out.push('\n');
        continue;
      }
    } else if (ch === '\n' || ch === '\r')
      fail(`Raw line break at position ${i + 1}. Write it as \\n.`);
    if (ch !== '\\') {
      out.push(ch);
      continue;
    }
    const at = i;
    const n = body[++i];
    if (n === undefined) fail('The text ends with a lone backslash.');
    let v: string;
    if (n === 'x') {
      const h = body.slice(i + 1, i + 3);
      need(isHex(h, 2), `\\x needs two hex digits at position ${at + 1}.`);
      v = String.fromCharCode(parseInt(h, 16));
      i += 2;
    } else if (n === 'u' && body[i + 1] === '{') {
      const end = body.indexOf('}', i + 2);
      const h = end < 0 ? '' : body.slice(i + 2, end);
      need(/^[0-9a-fA-F]+$/.test(h), `Malformed \\u{...} escape at position ${at + 1}.`);
      const cp = parseInt(h, 16);
      need(cp <= 0x10ffff, `\\u{${h.slice(0, 10)}} is beyond U+10FFFF.`);
      v = String.fromCodePoint(cp);
      i = end;
    } else if (n === 'u') {
      const h = body.slice(i + 1, i + 5);
      need(isHex(h, 4), `\\u needs four hex digits at position ${at + 1}.`);
      v = String.fromCharCode(parseInt(h, 16));
      i += 4;
    } else if (n === '0' && !/[0-9]/.test(body[i + 1] ?? '')) v = '\0';
    else if (n >= '0' && n <= '9')
      return fail(`Legacy octal escape \\${n} is not supported. Use \\x or \\u instead.`);
    else if (n === 'v') v = '\v';
    else if (n === '\r') {
      if (body[i + 1] === '\n') i++;
      v = '';
    } else if (n === '\n' || n === '\u2028' || n === '\u2029') v = '';
    else v = BACK.get(n) ?? n;
    out.push(swap(x, body.slice(at, i + 1), v));
  }
  return out.join('');
}

// CSV
export function escCsv(s: string, x: Ctx) {
  const needs = s.includes(x.delimiter) || /["\r\n]/.test(s);
  if (/^[=+\-@\t\r]/.test(s))
    x.notes.push(
      'Spreadsheets may run a cell that starts this way as a formula. Quoting does not prevent that.',
    );
  if (!x.quotes && !needs) return s;
  x.wrapped = true;
  return `"${s.replace(/"/g, () => swap(x, '"', '""'))}"`;
}

export function unCsv(s: string, x: Ctx) {
  if (s[0] !== '"') {
    need(
      !s.includes('"'),
      'A double quote inside an unquoted CSV field is invalid. Quote the whole field.',
    );
    need(
      !s.includes(x.delimiter) && !/[\r\n]/.test(s),
      'Give one CSV field. This text holds an unquoted delimiter or line break.',
    );
    return s;
  }
  x.wrapped = true;
  const out: string[] = [];
  for (let i = 1; i < s.length; i++) {
    if (s[i] !== '"') out.push(s[i]);
    else if (s[i + 1] === '"') {
      out.push(swap(x, '""', '"'));
      i++;
    } else {
      need(
        i === s.length - 1,
        `Unexpected text after the closing quote at position ${i + 1}. Give one CSV field.`,
      );
      return out.join('');
    }
  }
  return fail('The quoted CSV field has no closing quote.');
}

// SQL
export function escSql(s: string, x: Ctx) {
  need(!s.includes('\0'), 'SQL string literals cannot hold a NUL character.');
  if (s.includes('\\'))
    x.notes.push(
      'Backslashes are kept as written, per standard SQL. MySQL and MariaDB treat them as escapes by default.',
    );
  return wrap(
    x,
    s.replace(/'/g, () => swap(x, "'", "''")),
    "'",
  );
}

export function unSql(s: string, x: Ctx) {
  const t = x.form === 'bare' ? '' : s.trim();
  if (/^(?:[eEnNxXbB]|[uU]&|_[A-Za-z0-9]+)'/.test(t) && t[0] !== "'")
    fail(
      "Prefixed literals such as E'...' or N'...' are not supported. Give a standard '...' literal.",
    );
  if (/^\$[A-Za-z_]*\$/.test(t))
    fail('Dollar-quoted strings are not supported. Give a standard single-quoted literal.');
  const { body } = unwrap(x, s, "'");
  need(!body.includes('\0'), 'SQL string literals cannot hold a NUL character.');
  if (body.includes('\\')) x.notes.push('Backslashes are read literally, per standard SQL.');
  const out: string[] = [];
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== "'") out.push(body[i]);
    else {
      need(
        body[i + 1] === "'",
        `Lone single quote at position ${i + 1}. Inside a literal it is written ''.`,
      );
      out.push(swap(x, "''", "'"));
      i++;
    }
  }
  return out.join('');
}

// Markup
const MARKUP = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
]);

export function escHtml(s: string, x: Ctx) {
  const out: string[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    const e = ch === "'" ? '&#39;' : (MARKUP.get(ch) ?? (x.ascii && c > 127 ? `&#${c};` : ''));
    out.push(e ? swap(x, ch, e) : ch);
  }
  return out.join('');
}

let named: Map<string, string> | null = null;
let legacy: Set<string> | null = null;
function loadEntities() {
  if (named) return;
  named = new Map();
  legacy = new Set(entities.legacy.split(' '));
  for (const e of entities.named.split(' ')) {
    const [k, v] = e.split(':');
    named.set(k, String.fromCodePoint(...v.split(',').map((p) => parseInt(p, 36))));
  }
}

const C1 = [
  0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152,
  0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122,
  0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178,
];

function codeOf(digits: string, base: number) {
  const d = digits.replace(/^0+/, '');
  return d.length > 8 ? Infinity : d ? parseInt(d, base) : 0;
}

export function unHtml(s: string, x: Ctx) {
  if (!s.includes('&')) return s;
  loadEntities();
  const unknown = new Set<string>();
  const out = s.replace(
    /&(?:#(?:([0-9]+)|[xX]([0-9a-fA-F]+));?|([A-Za-z0-9]+);?)/g,
    (m, dec, hex, name) => {
      if (name === undefined) {
        let c = dec !== undefined ? codeOf(dec, 10) : codeOf(hex, 16);
        if (c === 0 || c > 0x10ffff || (c >= 0xd800 && c <= 0xdfff)) c = 0xfffd;
        else if (c >= 0x80 && c <= 0x9f) c = C1[c - 0x80];
        return swap(x, m, String.fromCodePoint(c));
      }
      const closed = m.endsWith(';');
      if (closed && named!.has(name)) return swap(x, m, named!.get(name)!);
      for (let n = Math.min(6, name.length); n >= 2; n--) {
        const p = name.slice(0, n);
        if (legacy!.has(p)) return swap(x, `&${p}`, named!.get(p)!) + m.slice(n + 1);
      }
      if (closed) unknown.add(m);
      return m;
    },
  );
  if (unknown.size)
    x.notes.push(
      `Not HTML entities, left as written: ${[...unknown]
        .slice(0, 5)
        .map((u) => u.slice(0, 40))
        .join(' ')}${unknown.size > 5 ? ' and others' : ''}.`,
    );
  return out;
}

const xmlChar = (c: number) =>
  c === 9 ||
  c === 10 ||
  c === 13 ||
  (c >= 0x20 && c <= 0xd7ff) ||
  (c >= 0xe000 && c <= 0xfffd) ||
  (c >= 0x10000 && c <= 0x10ffff);
const uName = (c: number) => `U+${c.toString(16).toUpperCase().padStart(4, '0')}`;

export function escXml(s: string, x: Ctx) {
  const out: string[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (!xmlChar(c)) fail(`XML 1.0 cannot hold the character ${uName(c)}.`);
    const e =
      ch === "'"
        ? '&apos;'
        : c === 13
          ? '&#13;'
          : (MARKUP.get(ch) ?? (x.ascii && c > 127 ? `&#${c};` : ''));
    out.push(e ? swap(x, ch, e) : ch);
  }
  return out.join('');
}

const XML = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
]);

export function unXml(s: string, x: Ctx) {
  const out: string[] = [];
  const re = /&(?:#([0-9]+)|#x([0-9a-fA-F]+)|([A-Za-z_:][\w.:-]*));/y;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '<') fail(`Raw < at position ${i + 1}. Give escaped text without tags.`);
    if (ch === ']' && s.startsWith(']]>', i)) fail('Raw ]]> is not allowed in XML text.');
    if (ch === '\r') {
      if (s[i + 1] === '\n') i++;
      out.push('\n');
      continue;
    }
    if (ch !== '&') {
      const c = s.codePointAt(i)!;
      if (!xmlChar(c)) fail(`XML 1.0 cannot hold the character ${uName(c)}.`);
      if (c > 0xffff) out.push(s[i++]);
      out.push(s[i]);
      continue;
    }
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) return fail(`Malformed reference at position ${i + 1}. Write & as &amp;.`);
    let v: string | undefined;
    if (m[3] !== undefined) {
      v = XML.get(m[3]);
      if (v === undefined)
        fail(`${m[0].slice(0, 40)} is not one of the five predefined XML entities.`);
    } else {
      const c = m[1] !== undefined ? codeOf(m[1], 10) : codeOf(m[2], 16);
      if (!xmlChar(c)) fail(`${m[0].slice(0, 20)} refers to a character XML 1.0 does not allow.`);
      v = String.fromCodePoint(c);
    }
    out.push(swap(x, m[0], v!));
    i += m[0].length - 1;
  }
  return out.join('');
}

// Regex
const META = '\\^$.*+?()[]{}|/';

export function escRegex(s: string, x: Ctx) {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const c = s.charCodeAt(i);
    let e = '';
    if (META.includes(ch)) e = `\\${ch}`;
    // Only escapes shared by JavaScript, PCRE, and Python: PCRE reads \v as a class and rejects \u.
    else if (c < 32 || c === 127) e = (c !== 8 && SIMPLE[c]) || `\\x${hex2(c)}`;
    out.push(e ? swap(x, ch, e) : ch);
  }
  if (/[\u2028\u2029]/.test(s))
    x.notes.push(
      'Line and paragraph separators are kept as they are, because no escape for them works in every engine.',
    );
  return out.join('');
}

export function unRegex(s: string, x: Ctx) {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch !== '\\') {
      if (ch !== '/' && META.includes(ch))
        fail(
          `Unescaped ${ch} at position ${i + 1} has a special meaning. Only patterns that match fixed text can be unescaped.`,
        );
      out.push(ch);
      continue;
    }
    const at = i;
    const n = s[++i];
    if (n === undefined) fail('The pattern ends with a lone backslash.');
    let v: string;
    if (n === 'x' || n === 'u') {
      const len = n === 'x' ? 2 : 4;
      const h = s.slice(i + 1, i + 1 + len);
      need(isHex(h, len), `\\${n} needs ${len} hex digits at position ${at + 1}.`);
      v = String.fromCharCode(parseInt(h, 16));
      i += len;
    } else if (n === 'v') v = '\v';
    else if (n !== 'b' && BACK.has(n)) v = BACK.get(n)!;
    else if (/[A-Za-z0-9]/.test(n))
      return fail(
        `\\${n} at position ${at + 1} is not a supported literal escape. Classes, anchors, and backreferences cannot be unescaped.`,
      );
    else v = n;
    out.push(swap(x, s.slice(at, i + 1), v));
  }
  const r = out.join('');
  noLone(r, 'The decoded text');
  return r;
}

// POSIX shell
export function escShell(s: string, x: Ctx) {
  need(!s.includes('\0'), 'Shell arguments cannot hold a NUL character.');
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) && !s.includes('=')) return s;
  x.wrapped = true;
  return `'${s.replace(/'/g, () => swap(x, "'", "'\\''"))}'`;
}

export function unShell(s: string, x: Ctx) {
  need(!s.includes('\0'), 'Shell arguments cannot hold a NUL character.');
  const t = s.replace(/^[ \t\n]+/, '');
  const end = t.length;
  const out: string[] = [];
  let i = 0;
  let started = false;
  const blank = (c: string) => c === ' ' || c === '\t' || c === '\n';
  const expand = (at: number) => {
    const c = t[at];
    if (c === '`') fail('Command substitution with backticks is not supported.');
    if (c === '$' && /[A-Za-z0-9_{(@*#?$!-]/.test(t[at + 1] ?? ''))
      fail(
        `Shell expansion at "${t.slice(at, at + 12)}" is not supported. Only literal words can be unescaped.`,
      );
  };
  while (i < end) {
    const c = t[i];
    if (blank(c)) {
      while (i < end && blank(t[i])) i++;
      need(i === end, 'That is more than one shell word. Give a single quoted word.');
      break;
    }
    if (c === '\\') {
      const n = t[i + 1];
      if (n === undefined) fail('The text ends with a lone backslash.');
      if (n === '\n') swap(x, '\\<newline>', '');
      else {
        out.push(swap(x, `\\${n}`, n));
        started = true;
      }
      i += 2;
      continue;
    }
    if (c === "'") {
      const j = t.indexOf("'", i + 1);
      need(j >= 0, 'A single quote is never closed.');
      out.push(t.slice(i + 1, j));
      x.wrapped = true;
      started = true;
      i = j + 1;
      continue;
    }
    if (c === '"') {
      x.wrapped = true;
      started = true;
      i++;
      for (;;) {
        need(i < end, 'A double quote is never closed.');
        const d = t[i];
        if (d === '"') break;
        if (d === '\\' && i + 1 < end && '$`"\\\n'.includes(t[i + 1])) {
          if (t[i + 1] === '\n') swap(x, '\\<newline>', '');
          else out.push(swap(x, `\\${t[i + 1]}`, t[i + 1]));
          i += 2;
          continue;
        }
        expand(i);
        out.push(d);
        i++;
      }
      i++;
      continue;
    }
    if (c === '$' && (t[i + 1] === "'" || t[i + 1] === '"'))
      fail(`$${t[i + 1]}...${t[i + 1]} quoting is not supported.`);
    expand(i);
    if ('|&;<>()'.includes(c))
      fail(`Unquoted ${c} is a shell operator. Quote it to keep it literal.`);
    if ('*?['.includes(c)) fail(`Unquoted ${c} is a glob pattern. Quote it to keep it literal.`);
    if (!started && (c === '~' || c === '#'))
      fail(`A leading ${c} has a special meaning in the shell. Quote it to keep it literal.`);
    out.push(c);
    started = true;
    i++;
  }
  need(started, 'Enter a shell word to unescape.');
  return out.join('');
}
