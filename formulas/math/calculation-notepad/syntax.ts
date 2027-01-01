// Turns one line of everyday arithmetic into an expression the shared parser reads.
import { refuse } from 'formulast';
import { FUNCTIONS } from 'formulast/lib/expr';

type Tok = { t: 'num' | 'id' | 'op' | 'cur' | 'val' | 'cash'; v: string; gap: boolean };

const list = (s: string) => s.split(' ');
const table = <T>(s: string, f: (v: string) => T) =>
  new Map(list(s).map((p) => [p.split('=')[0], f(p.split('=')[1])] as [string, T]));

const CODES = new Set(
  list('USD EUR GBP JPY INR CAD AUD NZD CNY KRW BRL MXN CHF SEK NOK DKK PLN SGD HKD ZAR'),
);
/** Currencies a bare sign may stand for; the first is the default. */
export const FAMILIES = new Map([
  ['$', list('USD CAD AUD NZD SGD HKD MXN')],
  ['¥', list('JPY CNY')],
]);
const SIGNS = table(
  '$=$ ¥=¥ €=EUR £=GBP ₹=INR ₩=KRW US$=USD C$=CAD CA$=CAD A$=AUD AU$=AUD NZ$=NZD S$=SGD HK$=HKD MX$=MXN R$=BRL CN¥=CNY dollar=$ dollars=$ euro=EUR euros=EUR yen=JPY rupee=INR rupees=INR',
  String,
);
const SCALES = table('thousand=1e3 million=1e6 billion=1e9 bn=1e9 k=1e3 K=1e3 M=1e6', Number);
const MOST = table('if=3 clamp=3 pow=2 mod=2 atan2=2 gcd=2 lcm=2 log=2 round=2', Number);
const MANY = list('min max sum avg mean median stdev hypot');
const APPLY = new Set(list('of off on'));
const ASKS = new Set(list('as what to in'));
const GRAMMAR = new Set(list('of off on as is what to in from change'));

/** Words the grammar reads, which can't name variables. */
export const isKeyword = (w: string) =>
  /^(and|or|not|if|of|off|on|as|to|in|is|what|from|percent|percentage|pct)$/i.test(w) || !!cur(w);

const FNS = new Set(FUNCTIONS);
const isFn = (w: string) => FNS.has(w);
const code = (w: string) =>
  w.length === 3 && CODES.has(w.toUpperCase()) ? w.toUpperCase() : undefined;
const cur = (w: string) => code(w) ?? SIGNS.get(w.toLowerCase());
const scale = (w: string, gap: boolean) =>
  w.length === 1 ? (gap ? undefined : SCALES.get(w)) : SCALES.get(w.toLowerCase());

export const tidy = (x: number) => (Math.abs(x) > 1e-300 ? Number(x.toPrecision(15)) : x);

/** Drops thousands separators. Inside calls a comma separates arguments unless it clearly can't. */
function ungroup(s: string): string {
  if (!s.includes(',')) return s;
  type Call = { fn: string; n: number; spaced: boolean; gs: [number, number][] };
  const stack: (Call | undefined)[] = [];
  const calls: Call[] = [];
  const cs = s.split('');
  const strip = ([a, b]: [number, number]) => {
    for (let i = a; i < b; i++) if (cs[i] === ',') cs[i] = '';
  };
  const re =
    /(?:([A-Za-z_]\w*)\s*)?\(|\)|,\s?|(?<![\w.])(?:[1-9]\d{0,2}(?:,\d{3})+(?!\d)|\d[\d.]*)/g;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const [x, fn] = m;
    const top = stack[stack.length - 1];
    if (x.endsWith('(')) {
      const c = fn && isFn(fn) ? { fn, n: 0, spaced: false, gs: [] } : undefined;
      if (c) calls.push(c);
      stack.push(c);
    } else if (x === ')') stack.pop();
    else if (x[0] === ',') {
      if (top) {
        top.n++;
        top.spaced ||= x.length > 1;
      }
    } else if (x.includes(',')) {
      const g: [number, number] = [m.index, m.index + x.length];
      const k = x.split(',').length - 1;
      const before = s.slice(0, g[0]);
      const after = s.slice(g[1]);
      const lead = /([A-Za-z]+)\s*$/.exec(before)?.[1] ?? '';
      const tail = /^(\s*)([A-Za-z]+)/.exec(after);
      const sure =
        /[$€£¥₹₩]\s*-?$/.test(before) ||
        code(lead) ||
        /^(\.\d|\s*[$€£¥₹₩%])/.test(after) ||
        (tail && (cur(tail[2]) || scale(tail[2], !!tail[1]) || /^(percent|pct)$/i.test(tail[2])));
      if (top && !sure) {
        top.n += k;
        top.gs.push(g);
      } else strip(g);
    }
  }
  for (const c of calls) {
    // Nobody rounds to a hundred places.
    const most = c.fn === 'round' ? 1 : (MOST.get(c.fn) ?? (MANY.includes(c.fn) ? 100 : 1));
    for (const g of c.gs) {
      if (!c.spaced && c.n < most) break;
      strip(g);
      c.n -= s.slice(...g).split(',').length - 1;
    }
  }
  return cs.join('');
}

const TOKEN =
  /(\s*)(?:((?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)|((?:US|CA?|AU?|NZ|S|HK|MX|R)\$|CN¥|[$€£¥₹₩])|([A-Za-z_π]\w*)|(<=|>=|==|!=|<>|&&|\|\||\S))?/y;

function tokenize(s: string): Tok[] {
  const re = TOKEN;
  const out: Tok[] = [];
  for (let i = 0; i < s.length; ) {
    re.lastIndex = i;
    const m = re.exec(s)!;
    i = re.lastIndex;
    const gap = m[1] !== '';
    if (m[2]) out.push({ t: 'num', v: m[2], gap });
    else if (m[3]) out.push({ t: 'cur', v: SIGNS.get(m[3])!, gap });
    else if (m[4]) out.push({ t: 'id', v: m[4], gap });
    else if (m[5]) out.push({ t: 'op', v: m[5], gap });
  }
  return out;
}

const is = (t: Tok | undefined, v: string) => t?.t === 'op' && t.v === v;
const word = (t: Tok | undefined) => (t?.t === 'id' ? t.v.toLowerCase() : '');
const ends = (t: Tok | undefined) => !!t && (t.t === 'op' ? ')%²³!'.includes(t.v) : t.t !== 'cur');
const starts = (t: Tok | undefined) => !!t && (t.t !== 'op' || t.v === '(' || t.v === '√');

function match(ts: Tok[], i: number, dir: 1 | -1) {
  for (let j = i, d = 0; j >= 0 && j < ts.length; j += dir) {
    d += is(ts[j], '(') ? dir : is(ts[j], ')') ? -dir : 0;
    if (!d) return j;
  }
  return refuse(dir > 0 ? 'Expected ")" at the end.' : 'Unexpected ")".');
}

export interface Env {
  known(name: string): boolean;
  /** The name the parser should see. */
  alias(name: string): string;
  money(code: string): void;
  spend(tokens: number): void;
}

const tok = (t: Tok['t'], v: string, gap = true): Tok => ({ t, v, gap });

const amount = (x: Tok) => x.t === 'cash' || x.t === 'num';

/** Folds scales, money, and spelled-out words into single tokens. */
function fold(src: Tok[], env: Env): Tok[] {
  let money = src.some((t) => t.t === 'cur');
  // Most lines hold only numbers and operators.
  if (!money && !src.some((t) => t.t === 'id')) return src;
  const ts: Tok[] = [];
  for (let i = 0; i < src.length; i++) {
    const t = src[i];
    const n = src[i + 1];
    const k = t.t === 'num' && n?.t === 'id' && !env.known(n.v) ? scale(n.v, n.gap) : 0;
    if (k) {
      ts.push(tok('num', String(tidy(Number(t.v) * k)), t.gap));
      i++;
    } else if (t.t !== 'id') ts.push(t);
    else if ((word(t) === 'percent' || word(t) === 'pct') && ends(ts[ts.length - 1]))
      ts.push(tok('op', '%', false));
    else {
      if (!money && cur(t.v)) money = true;
      ts.push(t);
    }
  }

  const out: Tok[] = money ? [] : ts;
  const cash = (c: string, inner: string, gap: boolean) => {
    env.money(c);
    return tok('cash', `money_(${inner})`, gap);
  };
  const named = (t: Tok | undefined) => t?.t === 'id' && !isKeyword(t.v) && env.known(t.v);
  const group = (xs: Tok[], a: number, b: number) => emit(fold(xs.slice(a + 1, b), env), env);
  const suffix = (t: Tok | undefined, next: Tok | undefined) => {
    if (!t || (t.t !== 'cur' && t.t !== 'id')) return undefined;
    const c = t.t === 'cur' ? t.v : cur(t.v);
    // In "5 $3" the sign belongs to the 3.
    if (c && next && starts(next) && next.t !== 'id' && next.t !== 'cur' && (t.gap || !next.gap))
      return t.t === 'id' && !code(t.v) ? c : undefined;
    return c;
  };
  for (let i = 0; money && i < ts.length; i++) {
    const t = ts[i];
    const pre = t.t === 'cur' ? t.v : t.t === 'id' ? code(t.v) : undefined;
    if (pre) {
      const neg = is(ts[i + 1], '-');
      const j = i + (neg ? 2 : 1);
      let end = j;
      let inner = ts[j]?.v;
      if (is(ts[j], '(')) {
        end = match(ts, j, 1);
        inner = group(ts, j, end);
      } else if (named(ts[j]) && !is(ts[j + 1], '(')) inner = env.alias(inner);
      else if (ts[j]?.t !== 'num') refuse('Put the currency sign next to a number, as in $20.');
      out.push(cash(pre, neg ? `-${inner}` : inner, t.gap));
      const post = suffix(ts[end + 1], ts[end + 2]);
      if (post) {
        env.money(post);
        end++;
      }
      i = end;
      continue;
    }
    out.push(t);
    const post =
      t.t === 'num' || is(t, ')') || (t.t === 'id' && ts[i + 1] && named(t))
        ? suffix(ts[i + 1], ts[i + 2])
        : undefined;
    if (!post) continue;
    i++;
    if (!is(t, ')')) {
      out[out.length - 1] = cash(post, t.t === 'num' ? t.v : env.alias(t.v), t.gap);
      continue;
    }
    const b = out.length - 1;
    const a = match(out, b, -1);
    const fn = out[a - 1]?.t === 'id' && isFn(out[a - 1].v) ? out[a - 1].v : '';
    const inner = group(out, a, b);
    out.length = fn ? a - 1 : a;
    out.push(cash(post, `${fn}(${inner})`, true));
  }

  // 3 x 4
  for (let i = 1; i < out.length; i++) {
    const t = out[i];
    const p = out[i - 1];
    if (money && (t.t === 'cash' || p.t === 'cash') && amount(t) && amount(p))
      refuse('Put an operator between two amounts.');
    if ((t.v === 'x' || t.v === 'X') && !env.known(t.v) && ends(p))
      if (starts(out[i + 1]) || is(out[i + 1], '-')) out[i] = tok('op', '*');
  }
  return out;
}

const REL = '(of|on|off|change from) ';
const ASK = ' (?:as|in|to|is what) %';
const rel = (r: string, a: string, b: string) =>
  r === 'of' ? `shr_(${a},${b})` : r === 'off' ? `dsc_(${a},${b})` : `chg_(${b},${a})`;
const PHRASES: [RegExp, (...m: string[]) => string][] = (
  [
    [`(.+?) (?:as|is what) % ${REL}(.+)`, (a, r, b) => rel(r, a, b)],
    [`what % ${REL}(.+?) is (.+)`, (r, b, a) => rel(r, a, b)],
    [`(?:from )?(.+?) to (.+?)${ASK}(?: change)?`, (a, b) => `chg_(${a},${b})`],
    ['(.+?) (of|on|off) what is (.+)', (p, r, b) => `inv${r}_(${p},${b})`],
    ['(.+?) is (.+?) (of|on|off) what', (b, p, r) => `inv${r}_(${p},${b})`],
    [`(.+?)${ASK}`, (a) => `share_(${a})`],
  ] as [string, (...m: string[]) => string][]
).map(([r, f]) => [new RegExp(`^${r}$`), f]);

/** Writes tokens as an expression, one comma-separated argument at a time. */
function emit(ts: Tok[], env: Env): string {
  const args: string[] = [];
  let seg: Tok[] = [];
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i];
    if (is(t, '(')) {
      const j = match(ts, i, 1);
      const inner = `(${emit(ts.slice(i + 1, j), env)})`;
      const p = seg[seg.length - 1];
      if (p?.t === 'id' && (isFn(p.v) || !isKeyword(p.v)))
        seg[seg.length - 1] = tok('val', p.v + inner);
      else seg.push(tok('val', inner));
      i = j;
    } else if (is(t, ',')) {
      args.push(phrase(seg, env));
      seg = [];
    } else seg.push(t);
  }
  args.push(phrase(seg, env));
  return args.join(',');
}

function phrase(seg: Tok[], env: Env): string {
  if (!seg.some((t) => t.t === 'id' && ASKS.has(word(t)))) return plain(seg, env);
  // Grammar words stay readable; `at` maps each character back to its token.
  let text = '';
  const at: number[] = [];
  seg.forEach((t, i) => {
    const w = word(t);
    const prev = word(seg[i - 1]);
    const next = seg[i + 1];
    const pct = is(next, '%') || word(next) === 'percentage';
    if ((w === 'a' || w === 'an') && pct && /^(as|in|to)$/.test(prev)) return;
    const piece = w === 'percentage' || is(t, '%') ? '%' : GRAMMAR.has(w) ? w : '@';
    if (text) {
      text += ' ';
      at.push(i);
    }
    text += piece;
    for (const _ of piece) at.push(i);
  });
  for (const [re, make] of PHRASES) {
    const m = re.exec(text);
    if (!m) continue;
    let pos = 0;
    return make(
      ...m.slice(1).map((x, k) => {
        pos =
          k === m.length - 2 && text.endsWith(x) ? text.length - x.length : text.indexOf(x, pos);
        const part = seg.slice(at[pos], at[pos + x.length - 1] + 1);
        pos += x.length;
        return /^(of|on|off|change from)$/.test(x) ? x : plain(part, env);
      }),
    );
  }
  return plain(seg, env);
}

function plain(ts: Tok[], env: Env): string {
  let out = '';
  let cut = 0;
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i];
    const p = ts[i - 1];
    const n = ts[i + 1];
    const w = word(t);
    if (t.t === 'num' || t.t === 'val' || t.t === 'cash') {
      if (!is(p, '√')) cut = out.length;
      out += `${t.v} `;
    } else if (is(t, '%')) {
      if (is(p, '%')) refuse('Use one % sign.');
      if (starts(n) && !isKeyword(word(n))) out += '% ';
      else if (!ends(p)) refuse('Put the % sign after a number.');
      else if (!APPLY.has(word(n))) {
        if (n?.t === 'id' && n.v !== 'and' && n.v !== 'or') refuse(`Unexpected "${n.v}" after %.`);
        out += '% ';
      }
    } else if (APPLY.has(w)) {
      if (!ends(p)) refuse(`Put a percentage before "${w}", as in 20% ${w} 80.`);
      if (!starts(n) && !is(n, '-') && !is(n, '+'))
        refuse(`Put an amount after "${w}", as in 20% ${w} 80.`);
      // The parser binds "x% of y" for us; the marker says which phrase it was.
      out = `${out.slice(0, cut)}${w}${is(p, '%') ? '' : 'N'}_(${out.slice(cut)})% of `;
    } else if (is(t, '²') || is(t, '³')) out += t.v === '²' ? '^2 ' : '^3 ';
    else if (is(t, '!') && !t.gap && ends(p)) out = `${out.trimEnd()}! `;
    else {
      if ((t.t !== 'op' && !is(p, '√')) || is(t, '√')) cut = out.length;
      out += `${w ? env.alias(t.v) : t.v} `;
    }
  }
  return out;
}

const SWAP = table('−=- –=- ×=* ·=* ÷=/ [=( ]=)', String);

export function translate(src: string, env: Env): string {
  let s = src.replace(/\s+/g, ' ').trim();
  if (/[^\x20-\x7e]|[[\]]/.test(s)) s = s.replace(/[−–×·÷[\]]/g, (c) => SWAP.get(c)!);
  if (s.includes('**')) s = s.replace(/\*\*/g, '^');
  if (s.endsWith('=') || s.endsWith('?')) s = s.slice(0, -1);
  if (/[a-z] /i.test(s)) {
    s = s.replace(/\bgrand total\b/gi, 'grandtotal').replace(/\bper cent\b/gi, 'percent');
    if (!env.known('line')) s = s.replace(/\bline (\d+)\b/gi, 'line$1');
  }
  // 3x4
  if (/[\d ]x\d/i.test(s))
    s = s.replace(/(?<![\w.])((?:line)?\d*\.?\d+) ?([xX])(\d+(?:\.\d+)?)/g, (all, a, x, b) =>
      env.known(x + b.split('.')[0]) ? all : `${a}*${b}`,
    );
  // USD20
  if (/[a-z]{3}\d/i.test(s))
    s = s.replace(/(?<![\w.])([A-Za-z]{3})(?=\d)/g, (w) => (code(w) ? `${w} ` : w));
  const ts = tokenize(ungroup(s));
  env.spend(ts.length);
  let depth = 0;
  for (const t of ts) {
    if (is(t, '(') && ++depth > 16) refuse('The expression is nested too deeply.');
    if (is(t, ')')) depth--;
  }
  return emit(fold(ts, env), env);
}
