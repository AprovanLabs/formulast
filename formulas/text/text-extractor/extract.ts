import { daysInMonth, refuse, writeDay } from 'formulast';

export type Kind =
  'email' | 'url' | 'ipv4' | 'date' | 'currency' | 'hashtag' | 'mention' | 'number';
export interface Hit {
  kind: Kind;
  at: number;
  end: number;
  text: string;
  norm: string;
}
export type Order = 'auto' | 'mdy' | 'dmy';

const WORDY = /[\p{L}\p{N}\p{M}_]/u;
const LETTER = /\p{L}/u;
const isDigit = (c: number) => c >= 48 && c <= 57;
const isAlnum = (c: number) => isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);

/** Whether the character at i (or the pair ending/starting there) belongs to a word. */
function wordAt(s: string, i: number): boolean {
  if (i < 0 || i >= s.length) return false;
  const c = s.charCodeAt(i);
  if (c < 128) return isAlnum(c) || c === 95;
  if (c >= 0xdc00 && c <= 0xdfff && i > 0) return WORDY.test(s.slice(i - 1, i + 1));
  return WORDY.test(String.fromCodePoint(s.codePointAt(i)!));
}

const sticky = (re: RegExp, s: string, i: number) => {
  re.lastIndex = i;
  return re.exec(s);
};

// ---------- URLs
const URL_START = /(?:https?|ftp):\/\/|www\./gi;
const URL_STOP = /[\s<>"`{}|\\^“”‘’«»]/;
const TRAIL = ".,;:!?*'";
const NEXT_URL = /['(]?(?:(?:https?|ftp):\/\/|www\.)/iy;

/** Where a URL's characters stop: at a delimiter, an unmatched closing bracket, or the next URL in a list. */
function urlEnd(s: string, h: number): number {
  let round = 0;
  let square = 0;
  let b = h;
  for (; b < s.length; b++) {
    const c = s[b];
    if (URL_STOP.test(c)) break;
    if (c === '(') round++;
    else if (c === '[') square++;
    else if (c === ')' && --round < 0) break;
    else if (c === ']' && --square < 0) break;
    else if ((c === ',' || c === ';') && sticky(NEXT_URL, s, b + 1)) break;
  }
  while (b > h && TRAIL.includes(s[b - 1])) b--;
  return b;
}

function urls(s: string, add: Add) {
  URL_START.lastIndex = 0;
  for (let m = URL_START.exec(s); m; m = URL_START.exec(s)) {
    const a = m.index;
    const bare = m[0][0].toLowerCase() === 'w';
    if (wordAt(s, a - 1) || (bare && /[.@/-]/.test(s[a - 1] ?? ''))) continue;
    const h = a + m[0].length;
    const b = urlEnd(s, h);
    URL_START.lastIndex = b;
    let e = h;
    while (e < b && !'/?#:'.includes(s[e])) e++;
    const host = s.slice(h, e);
    if (!host || !/^[\p{L}\p{N}[]/u.test(host)) continue;
    if (bare && !/^[^.]+(?:\.[^.]+)+$/.test(host)) continue;
    add('url', a, b, s.slice(a, e).toLowerCase() + s.slice(e, b));
  }
}

// ---------- Emails
const table = (extra: string) => {
  const t = new Uint8Array(128);
  for (let c = 0; c < 128; c++) t[c] = isAlnum(c) || extra.includes(String.fromCharCode(c)) ? 1 : 0;
  return t;
};
const LOCAL = table("._%+'-");
const HOSTC = table('.-');

function emails(s: string, add: Add, free: (a: number, b: number) => boolean) {
  let floor = 0;
  for (let at = s.indexOf('@'); at >= 0; at = s.indexOf('@', at + 1)) {
    let a = at;
    while (a > floor && at - a <= 64 && LOCAL[s.charCodeAt(a - 1)] === 1) a--;
    if (a === at || at - a > 64 || wordAt(s, a - 1)) continue;
    while (a < at && (s[a] === "'" || s[a] === '.')) a++;
    let b = at + 1;
    while (b < s.length && b - at <= 254 && HOSTC[s.charCodeAt(b)] === 1) b++;
    if (b - at > 254 || wordAt(s, b)) continue;
    while (b > at + 1 && (s[b - 1] === '.' || s[b - 1] === '-')) b--;
    const local = s.slice(a, at);
    const host = s.slice(at + 1, b);
    if (!local || local.endsWith('.') || local.includes('..')) continue;
    const labels = host.split('.');
    if (labels.length < 2) continue;
    if (
      !labels.every(
        (l) => l.length > 0 && l.length <= 63 && l[0] !== '-' && l[l.length - 1] !== '-',
      )
    )
      continue;
    if (!/^(?:[A-Za-z]{2,}|xn--[A-Za-z0-9-]+)$/i.test(labels[labels.length - 1])) continue;
    if (!free(a, b)) continue;
    add('email', a, b, `${local}@${host.toLowerCase()}`);
    floor = b;
  }
}

// ---------- Hashtags and mentions
const TAG = /[#@][\p{L}\p{N}\p{M}_]+/gu;

function tags(s: string, add: Add, free: (a: number, b: number) => boolean) {
  TAG.lastIndex = 0;
  for (let m = TAG.exec(s); m; m = TAG.exec(s)) {
    const a = m.index;
    const p = s[a - 1] ?? '';
    if (wordAt(s, a - 1) || (p && '&#@/'.includes(p))) continue;
    let b = a + m[0].length;
    const hash = s[a] === '#';
    if (!hash) {
      for (;;) {
        const more = sticky(MORE, s, b);
        if (!more) break;
        b += more[0].length;
      }
      TAG.lastIndex = b;
    }
    const body = s.slice(a + 1, b);
    if (!LETTER.test(body) || !free(a, b)) continue;
    add(hash ? 'hashtag' : 'mention', a, b, s.slice(a, b).toLowerCase());
  }
}
const MORE = /\.[\p{L}\p{N}\p{M}_]+/uy;

// ---------- IPv4 and numeric dates
const RUN = /\d+(?:[./:-]\d+)*/g;

function day(y: number, m: number, d: number): string | null {
  return y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
    ? writeDay({ year: y, month: m, day: d })
    : null;
}

function numericDate(t: string, order: Order): string | null {
  let m = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(t);
  if (m) return day(+m[1], +m[3], +m[4]);
  m = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(t);
  if (!m) return null;
  const [x, y, yr] = [+m[1], +m[3], +m[4]];
  const mdy = day(yr, x, y);
  const dmy = day(yr, y, x);
  if (order === 'mdy') return mdy;
  if (order === 'dmy') return dmy;
  if (mdy && dmy && mdy !== dmy) return `ambiguous: ${mdy} or ${dmy}`;
  return mdy ?? dmy;
}

const ipv4 = (t: string) => {
  const p = t.split('.');
  return p.length === 4 && p.every((o) => /^(?:0|[1-9]\d{0,2})$/.test(o) && +o <= 255);
};

/**
 * IPv4 addresses in a run, alone or with a port, a CIDR prefix, a netmask, or the end of a range.
 * Returns [offset, address] pairs, or null when the run is something else.
 */
function addresses(t: string): [number, string][] | null {
  if (t.length < 7 || t.indexOf('.') < 0) return null;
  const out: [number, string][] = [];
  let i = 0;
  let sep = '';
  for (;;) {
    let j = i;
    while (j < t.length && (isDigit(t.charCodeAt(j)) || t[j] === '.')) j++;
    const part = t.slice(i, j);
    if (ipv4(part)) {
      if (sep === ':') return null;
      out.push([i, part]);
    } else if (!out.length || !/^\d{1,5}$/.test(part) || t[j] !== undefined) return null;
    else if (sep === '/' && +part > 32) return null;
    else if (sep === '-' && +part > 255) return null;
    if (j === t.length) return out;
    sep = t[j];
    i = j + 1;
  }
}

function structured(
  s: string,
  add: Add,
  free: (a: number, b: number) => boolean,
  order: Order,
  skip: Uint8Array,
) {
  RUN.lastIndex = 0;
  for (let m = RUN.exec(s); m; m = RUN.exec(s)) {
    const a = m.index;
    const t = m[0];
    const b = a + t.length;
    if (t.length < 5 || !/[./:-]/.test(t)) {
      if (t.length >= 3 && (t.includes(':') || t.includes('/'))) skip.fill(1, a, b);
      continue;
    }
    const open = !wordAt(s, a - 1);
    const closed = !wordAt(s, b);
    const ips = open ? addresses(t) : null;
    if (ips) {
      const [off, last] = ips[ips.length - 1];
      const endsBare = a + off + last.length === b;
      if (closed || !endsBare) {
        skip.fill(1, a, b);
        for (const [o, ip] of ips)
          if (free(a + o, a + o + ip.length)) add('ipv4', a + o, a + o + ip.length, ip);
        continue;
      }
    }
    if (open && t.length <= 21) {
      if ((closed || /^[Tt]\d\d/.test(s.slice(b, b + 3))) && free(a, b)) {
        const d = numericDate(t, order);
        if (d) {
          add('date', a, b, d);
          continue;
        }
      }
    }
    // Times, versions, phone-like groups, and invalid dates are not plain numbers.
    if (!/^\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?$/.test(t)) skip.fill(1, a, b);
  }
}

// ---------- Written dates
const MON =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ORD = '(\\d{1,2})(?:st|nd|rd|th)?';
const SP = '[ \\u00a0]{1,3}';
const MDY = new RegExp(`${MON}${SP}${ORD},?${SP}(\\d{4})`, 'gi');
const DMY = new RegExp(`(?<!\\d)${ORD}(?:${SP}of)?(?:${SP}|-)${MON}(?:,?${SP}|-)(\\d{4})`, 'gi');
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';

function written(s: string, add: Add, free: (a: number, b: number) => boolean) {
  if (!/\d{4}/.test(s) || !/(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(s)) return;
  for (const re of [MDY, DMY]) {
    re.lastIndex = 0;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const a = m.index;
      const b = a + m[0].length;
      const [mon, d] = re === MDY ? [m[1], m[2]] : [m[2], m[1]];
      const month = MONTHS.indexOf(mon.slice(0, 3).toLowerCase()) / 3 + 1;
      const iso = day(+m[3], month, +d);
      if (!iso || wordAt(s, a - 1) || wordAt(s, b) || !free(a, b)) {
        re.lastIndex = a + 1;
        continue;
      }
      add('date', a, b, iso);
    }
  }
}

// ---------- Numbers and money
const CODES =
  'USD EUR GBP JPY CNY INR CAD AUD CHF NZD SEK NOK DKK PLN BRL MXN ZAR KRW SGD HKD TRY RUB AED SAR ILS THB'.split(
    ' ',
  );
const CODE = `(${CODES.join('|')})`;
const SYMBOLS = new Map([
  ['$', '$'],
  ['US$', 'USD'],
  ['C$', 'CAD'],
  ['CA$', 'CAD'],
  ['A$', 'AUD'],
  ['AU$', 'AUD'],
  ['NZ$', 'NZD'],
  ['HK$', 'HKD'],
  ['S$', 'SGD'],
  ['R$', 'BRL'],
  ['€', 'EUR'],
  ['£', 'GBP'],
  ['¥', '¥'],
  ['₹', 'INR'],
  ['₩', 'KRW'],
  ['₽', 'RUB'],
  ['₺', 'TRY'],
  ['₪', 'ILS'],
  ['₫', 'VND'],
  ['฿', 'THB'],
  ['₱', 'PHP'],
  ['₦', 'NGN'],
  ['zł', 'PLN'],
]);
const SPACES = ' \u00a0\u2009\u202f';
const AFTER = new RegExp(`[${SPACES}]?(?:(zł|[€£$¥₹₩₽₺₪₫฿₱₦])|${CODE})`, 'y');

/** Scale words, in any case, attached or after a space or hyphen. */
const SCALE_WORDS = new Map([
  ['hundred', 2],
  ['thousand', 3],
  ['lakh', 5],
  ['lakhs', 5],
  ['million', 6],
  ['crore', 7],
  ['crores', 7],
  ['billion', 9],
  ['trillion', 12],
  ['quadrillion', 15],
  ['mn', 6],
  ['mln', 6],
  ['bn', 9],
  ['bln', 9],
  ['tn', 12],
  ['trn', 12],
]);
/** Short forms that count only when attached to the digits, as in $5m. */
const SCALE_SHORT = new Map([
  ['k', 3],
  ['m', 6],
  ['mm', 6],
  ['mil', 6],
  ['b', 9],
  ['t', 12],
]);
const isGap = (c: string | undefined) => c !== undefined && SPACES.includes(c);
const isLetter = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);

/** The scale after a number ending at i: [end, zeros], or null. */
function scale(s: string, i: number): [number, number] | null {
  let a = i;
  if (s[a] === '-' || s[a] === '\u2011') a++;
  else while (a - i < 3 && isGap(s[a])) a++;
  let b = a;
  while (b - a <= 11 && isLetter(s.charCodeAt(b))) b++;
  if (b === a || b - a > 11 || wordAt(s, b)) return null;
  const w = s.slice(a, b).toLowerCase();
  const zeros = SCALE_WORDS.get(w) ?? (a === i ? SCALE_SHORT.get(w) : undefined);
  return zeros === undefined ? null : [b, zeros];
}

/** Canonical decimal text, or null. */
function amount(t: string, comma: boolean): string | null {
  if (t.length < 2 || (!t.includes(',') && !t.includes('.'))) return t;
  if (/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(t)) return t.replace(/,/g, '');
  if (comma && /^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$|^\d{1,3}(?:\.\d{3}){2,}$/.test(t))
    return t.replace(/\./g, '').replace(',', '.');
  return null;
}

function clean(v: string, zeros = 0): string {
  if (!zeros && v.charCodeAt(0) !== 48 && !v.includes('.')) return v;
  let [w, f = ''] = v.split('.');
  if (zeros) {
    f = f.padEnd(zeros, '0');
    w += f.slice(0, zeros);
    f = f.slice(zeros);
  }
  w = w.replace(/^0+(?=\d)/, '');
  let e = f.length;
  while (e > 0 && f[e - 1] === '0') e--;
  return e ? `${w}.${f.slice(0, e)}` : w;
}

const signed = (neg: boolean, v: string) => (neg && v !== '0' ? `-${v}` : v);
const cash = (neg: boolean, v: string, cur: string) =>
  cur.length === 3 ? `${signed(neg, v)} ${cur}` : `${neg && v !== '0' ? '-' : ''}${cur}${v}`;
const isMinus = (c: string | undefined) => c === '-' || c === '−';
const signOk = (s: string, i: number) => !wordAt(s, i - 1) && !').]%'.includes(s[i - 1] ?? 'x');

const AFTER_FIRST = new Uint8Array(128);
for (const c of ` -z${CODES.map((x) => x[0]).join('')}kKmMbBtThHlLqQ$`)
  AFTER_FIRST[c.charCodeAt(0)] = 1;
const mayFollow = (s: string, i: number) => {
  const c = s.charCodeAt(i);
  return c < 128 ? AFTER_FIRST[c] === 1 : i < s.length;
};

function numEnd(s: string, i: number) {
  let b = i;
  while (isDigit(s.charCodeAt(b))) b++;
  for (;;) {
    const c = s.charCodeAt(b);
    if ((c !== 46 && c !== 44) || !isDigit(s.charCodeAt(b + 1))) return b;
    b += 2;
    while (isDigit(s.charCodeAt(b))) b++;
  }
}

/** Reads a money amount whose digits end at `end`. */
function money(s: string, t: string, end: number, cur: string | null) {
  if (cur === null) {
    if (!mayFollow(s, end)) return null;
    if (isGap(s[end])) {
      let k = end + 1;
      while (k - end < 3 && isGap(s[k])) k++;
      if (!mayFollow(s, k) || isGap(s[k])) return null;
    }
  }
  const v = amount(t, true);
  if (v === null) return null;
  let b = end;
  let zeros = 0;
  const sc = scale(s, b);
  if (sc) [b, zeros] = sc;
  if (cur === null) {
    const af = sticky(AFTER, s, b);
    if (!af) return null;
    const e = b + af[0].length;
    if (wordAt(s, e)) return null;
    // "5 $10" belongs to the next number.
    if (af[1] && isDigit(s.charCodeAt(e))) return null;
    cur = af[2] ?? SYMBOLS.get(af[1])!;
    b = e;
  } else if (wordAt(s, b)) return null;
  return { b, cur, v: clean(v, zeros) };
}

const CODE_SET = new Set(CODES);
const PREFIX_CODES = new Set('UCANHSR'.split('').map((c) => c.charCodeAt(0)));

function numbers(s: string, add: Add, taken: Uint8Array, skip: Uint8Array) {
  const n = s.length;
  for (let i = 0; i < n; i++) {
    const c = s.charCodeAt(i);
    const digit = c >= 48 && c <= 57;
    if (!digit) {
      if (c < 128) {
        if (c === 46) {
          if (!isDigit(s.charCodeAt(i + 1))) continue;
        } else if (c !== 36 && (c < 65 || c > 90)) continue;
      } else if (!SYMBOLS.has(s[i])) continue;
    }
    if (taken[i]) continue;
    const prev = s[i - 1];
    let a = i;
    let neg = false;
    if (isMinus(prev) && !taken[i - 1] && signOk(s, i - 1)) {
      neg = true;
      a = i - 1;
    }
    if (digit) {
      const b = numEnd(s, i);
      const t = s.slice(i, b);
      const start = i;
      i = b - 1;
      if (wordAt(s, start - 1)) continue;
      if (!skip[start] || t.includes(',') || t.includes('.')) {
        const r = money(s, t, b, null);
        if (r && !taken.subarray(a, r.b).includes(1)) {
          add('currency', a, r.b, cash(neg, r.v, r.cur));
          i = r.b - 1;
          continue;
        }
      }
      if (skip[start] || (prev === '.' && wordAt(s, start - 2))) continue;
      const v = amount(t, false);
      if (v !== null) {
        if (!wordAt(s, b)) add('number', a, b, signed(neg, clean(v)));
        continue;
      }
      // A comma-separated list such as 1,2,3.
      let k = start;
      for (const part of t.split(',')) {
        const e = k + part.length;
        if (!skip[k] && amount(part, false) !== null && !(e === b && wordAt(s, b)))
          add('number', k === start ? a : k, e, signed(k === start && neg, clean(part)));
        k = e + 1;
      }
      continue;
    }
    if (c === 46) {
      // A leading decimal point, as in .5
      if (wordAt(s, a - 1) || prev === '.' || prev === ',') continue;
      let b = i + 1;
      while (isDigit(s.charCodeAt(b))) b++;
      if (wordAt(s, b) || skip[i + 1] || taken[i + 1]) continue;
      add('number', a, b, signed(neg, clean(`0${s.slice(i, b)}`)));
      i = b - 1;
      continue;
    }
    if (wordAt(s, i - 1)) continue;
    let cur: string | undefined;
    let j = i + 1;
    if (c >= 65 && c <= 90) {
      const code = s.slice(i, i + 3);
      if (CODE_SET.has(code)) {
        cur = code;
        j = i + 3;
      } else if (PREFIX_CODES.has(c)) {
        const d = s[i + 1] === '$' ? i + 1 : s[i + 2] === '$' ? i + 2 : -1;
        if (d > 0) {
          cur = SYMBOLS.get(s.slice(i, d + 1));
          j = d + 1;
        }
      }
    } else cur = SYMBOLS.get(s[i]);
    if (!cur) continue;
    if (isGap(s[j])) j++;
    let n2 = neg;
    if (!neg && isMinus(s[j]) && isDigit(s.charCodeAt(j + 1))) {
      n2 = true;
      j++;
    }
    if (!isDigit(s.charCodeAt(j))) continue;
    const e = numEnd(s, j);
    const r = money(s, s.slice(j, e), e, cur);
    if (r && !taken.subarray(a, r.b).includes(1)) {
      add('currency', a, r.b, cash(n2, r.v, r.cur));
      i = r.b - 1;
    }
  }
}

type Add = (kind: Kind, at: number, end: number, norm: string) => void;

/** Finds every supported item. Each stretch of text is claimed once, most specific kind first. */
export function extract(s: string, order: Order, most: number): Hit[] {
  const hits: Hit[] = [];
  const taken = new Uint8Array(s.length + 1);
  const skip = new Uint8Array(s.length + 1);
  const free = (a: number, b: number) => {
    for (let i = a; i < b; i++) if (taken[i]) return false;
    return true;
  };
  const add: Add = (kind, at, end, norm) => {
    if (hits.length >= most)
      refuse(`This text holds more than ${most} items. Paste a shorter passage.`, 'text');
    taken.fill(1, at, end);
    hits.push({ kind, at, end, text: s.slice(at, end), norm });
  };
  if (s.includes('://') || /www\./i.test(s)) urls(s, add);
  emails(s, add, free);
  if (s.includes('#') || s.includes('@')) tags(s, add, free);
  structured(s, add, free, order, skip);
  written(s, add, free);
  numbers(s, add, taken, skip);
  return hits.sort((x, y) => x.at - y.at);
}
