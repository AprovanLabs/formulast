import { Refused, refuse } from 'formulast';
import { type Node, parse } from 'formulast/lib/expr';
import {
  type Dims,
  mixDims,
  noDims,
  parseUnit,
  powDims,
  sameDims,
  unitNamed,
} from 'formulast/lib/units';
import {
  compose,
  describe,
  inShown,
  isPlain,
  kindOf,
  power,
  prefixed,
  pretty,
  type Shown,
  siOf,
  symbol,
} from './kinds';

export const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

export interface Q {
  /** In SI base units; absolute temperatures in kelvin. */
  v: number;
  d: Dims;
  u: Shown | null;
  /** The units it was built from, to show a result in familiar terms. */
  t: [string, number][];
  /** An absolute temperature on the Celsius or Fahrenheit scale. */
  abs?: boolean;
  /** A bare unit, as opposed to a measured amount. */
  bare?: boolean;
}

const plain = (v: number): Q => ({ v, d: noDims(), u: null, t: [] });
const snap = (d: Dims) =>
  d.map((x) => (Math.abs(x) < 1e-9 ? 0 : Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x));
const TEMP = unitNamed('K')!.dims;
const AREA = parseUnit('m^2')!.dims;

// ---------------------------------------------------------------- Reading

const SUPIN: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁻': '-',
};

/** Normalizes everyday spellings of units. */
export function normalize(src: string, vars: string[] = []): string {
  let s = src
    .replace(/[º˚]/g, '°')
    .replace(/℃/g, '°C')
    .replace(/℉/g, '°F')
    .replace(/[−–]/g, '-')
    .replace(/[×✕]/g, '*')
    .replace(/÷/g, '/')
    .replace(/->|=>|→|⟶/g, ' to ')
    .replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${[...m].map((c) => SUPIN[c]).join('')}`)
    .replace(
      /\b(?:deg(?:rees?)?\.?\s*|°)(C|F|celsius|fahrenheit|Celsius|Fahrenheit)\b/g,
      (_, c) => ` °${c[0].toUpperCase()}`,
    )
    .replace(/\b(Celsius|Fahrenheit|Kelvin)\b/g, (w) => w.toLowerCase())
    .replace(/\bfl\.?\s*oz\b|\bfluid ounces?\b/gi, 'floz')
    .replace(/\b(?:sq\.?|square)\s+([A-Za-z]+)/gi, '$1^2')
    .replace(/\b(?:cu\.?|cubic)\s+([A-Za-z]+)/gi, '$1^3')
    .replace(/\bsqft\b/gi, 'ft^2')
    .replace(/(\d)\s*['′]\s*(?=\d)/g, '$1 ft ')
    .replace(/(\d)\s*['′]/g, '$1 ft')
    .replace(/(\d)\s*(?:"|″|'')/g, '$1 in')
    .replace(/([A-Za-z)])\s+[xX]\s+(?=[\d(.])/g, '$1 * ')
    .replace(/(\d)\s*[xX]\s*(?=\d)/g, '$1 * ')
    .replace(/\bnautical miles?\b/gi, 'nmi')
    .replace(/\blight[- ]years?\b/gi, 'ly')
    .replace(/\bkilowatt[- ]hours?\b/gi, 'kWh')
    .replace(/\binto\b/g, 'to');
  s = s.replace(/\b[a-z]{6,}\b/g, (w) => (vars.includes(w) ? w : (prefixed(w) ?? w)));
  // Thousands separators outside function calls.
  if (!/[A-Za-z]\(/.test(s))
    s = s.replace(
      /(^|[^\d.,])(\d{1,3}(?:,\d{3})+)(?![\d,])/g,
      (_, p, n) => p + n.replace(/,/g, ''),
    );
  return s.trim();
}

const isUnit = (w: string, vars: string[]) =>
  !vars.includes(w) &&
  !['to', 'per', 'of', 'and', 'or', 'not', 'e', 'pi', 'tau'].includes(w) &&
  (!!unitNamed(w) || (/^([A-Za-z]+)[23]$/.test(w) && !!unitNamed(w.slice(0, -1))));

/**
 * Groups each amount with its units, so that "2 * 9.81 m/s^2" and "5 ft 3 in" read as
 * written. Only a unit written tight against "/" joins the group.
 */
function group(s: string, vars: string[]): string {
  const W = '[A-Za-zµμΩ°][A-Za-z0-9µμΩ]*';
  const P = '(?:\\^\\(?-?\\d+\\)?)?';
  const G = `\\((?:${W}${P}[ *·/]*)+\\)`;
  const re = new RegExp(
    `(^|[^\\w.^])((?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?)\\s*(${W}${P}(?:(?:\\s*[·*]\\s*|\\s+)${W}${P}|/(?:${W}${P}|${G}))*)`,
    'g',
  );
  let out = '';
  let last = 0;
  let prevEnd = -1;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const start = m.index + m[1].length;
    const bodyAt = m.index + m[0].length - m[3].length;
    // Keep the leading run of real units.
    const part = new RegExp(`(\\s*[·*/]\\s*|\\s*)(${G}|${W})(${P})`, 'y');
    let end = 0;
    let text = '';
    for (let p = part.exec(m[3]); p; p = part.exec(m[3])) {
      const words = p[2].match(new RegExp(W, 'g')) ?? [];
      if (!words.every((w) => isUnit(w, vars))) break;
      const after = s.slice(bodyAt + part.lastIndex);
      if (/^\s*\(/.test(after) && !p[3]) break;
      if (words[0] === 'in' && end > 0 && /^\s+$/.test(p[1]) && /^\s+[A-Za-z]/.test(after)) break;
      const sep = end === 0 ? '' : p[1].includes('/') ? '/' : '*';
      text += sep + p[2].replace(/\s+/g, '*') + p[3];
      end = part.lastIndex;
    }
    if (!end) {
      re.lastIndex = start + m[2].length;
      continue;
    }
    const gap = s.slice(last, start);
    const joined = prevEnd === last && /^\s+$/.test(gap);
    // A sign right before the amount belongs inside, which matters for °C.
    const sign = /(^|[(*/+\-,^]|\bto)\s*-\s*$/.exec(s.slice(0, start));
    const neg = !joined && sign && start - 1 >= last && /-\s*$/.test(gap);
    out += neg ? gap.replace(/-\s*$/, '') : gap;
    out += `${joined ? ' + ' : ''}(${neg ? '-' : ''}${m[2]}*(${text}))`;
    last = prevEnd = bodyAt + end;
    re.lastIndex = last;
  }
  return out + s.slice(last);
}

/** Further rewrites the expression parser needs. */
function forParser(s: string, vars: string[]) {
  const n = '((?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?)';
  const t = s
    .replace(new RegExp(`${n}\\s*(?:\\$|USD\\b)`, 'g'), '$1 dollar')
    .replace(new RegExp(`(?:\\$|\\bUSD)\\s*${n}`, 'g'), '$1 dollar')
    .replace(/\$(?!\s*[\d.(-])/g, '(dollar)');
  return group(t, vars);
}

/** Reads a target unit such as km/h, %, or L/100 km. */
export function readUnit(text: string, field: string): Shown {
  const raw = text.trim();
  if (/^(%|percent|pct)$/i.test(raw)) return { name: '%', factor: 0.01, dims: noDims() };
  if (/^ppm$/i.test(raw)) return { name: 'ppm', factor: 1e-6, dims: noDims() };
  const s = normalize(raw)
    .replace(/\bUSD\b|\bdollars?\b/g, '$')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+per\s+/g, '/');
  const fuel = /^([A-Za-z]+)\/(\d+(?:\.\d+)?)\s*([A-Za-z]+)$/.exec(s);
  if (fuel) {
    const [a, b] = [unitNamed(fuel[1]), unitNamed(fuel[3])];
    const n = Number(fuel[2]);
    if (a && b && n > 0)
      return {
        name: `${symbol(fuel[1])}/${n} ${symbol(fuel[3])}`,
        factor: a.factor / (n * b.factor),
        dims: mixDims(a.dims, b.dims, -1),
      };
  }
  const one = unitNamed(s);
  if (one) return { ...one, name: pretty(symbol(s)) };
  const canon = s.replace(/[A-Za-zµμΩ°$]+/g, (w) => (unitNamed(w) ? symbol(w) : w));
  const u = parseUnit(canon);
  if (!u || !(u.factor > 0) || !Number.isFinite(u.factor)) {
    const bad = (s.match(/[A-Za-zµμΩ°]+/g) ?? []).find((w) => !unitNamed(w));
    return refuse(
      bad ? `Unknown unit "${clip(bad, 30)}".` : `Can't read "${clip(raw, 40)}" as a unit.`,
      field,
    );
  }
  return {
    factor: u.factor,
    dims: snap(u.dims),
    name: pretty(
      canon
        .replace(/\s*\*\s*|\s*·\s*/g, '*')
        .replace(/([A-Za-zµμΩ°$)\d])\s+(?=[A-Za-zµμΩ°$(])/g, '$1*')
        .replace(/([A-Za-z)])(\d)/g, '$1^$2'),
    ),
  };
}

/** Splits a trailing conversion off the expression. */
export function split(s: string, vars: string[]): [string, string | null] {
  let depth = 0;
  const cuts: [number, number, string][] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && /[a-z]/.test(c) && !/[\w]/.test(s[i - 1] ?? '')) {
      const m = /^(to|in|as)\s+/.exec(s.slice(i));
      if (m && i > 0) cuts.push([i, m[0].length, m[1]]);
    }
  }
  for (let j = cuts.length - 1; j >= 0; j--) {
    const [i, n, w] = cuts[j];
    const [left, right] = [s.slice(0, i).trim(), s.slice(i + n).trim()];
    if (!left || !right) continue;
    if (w === 'to') return [left, right];
    // "20 in" is inches; "5 km in miles" converts.
    if (w === 'in' && /\d\.?$/.test(left)) continue;
    if (vars.includes(w)) continue;
    try {
      readUnit(right, '');
      return [left, right];
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
    }
  }
  return [s, null];
}

// ---------------------------------------------------------------- Evaluating

const KEEP = [
  'abs',
  'min',
  'max',
  'sum',
  'avg',
  'mean',
  'median',
  'stdev',
  'hypot',
  'clamp',
  'mod',
];
const ROUND = ['floor', 'ceil', 'round', 'trunc'];
/** Applies a built-in function to plain numbers. */
function apply(name: string, xs: number[]): number {
  const names = xs.map((_, i) => `a${i}`);
  const e = parse(`${name}(${names.join(',')})`, { variables: names });
  return e.evaluate(Object.fromEntries(xs.map((x, i) => [`a${i}`, x])));
}

const what = (q: Q) =>
  isPlain(q.d)
    ? q.u
      ? `an angle (${q.u.name})`
      : 'a plain number'
    : `${describe(q.d)} (${unitText(q)})`;
export const unitText = (q: Q) => q.u?.name ?? siOf(q.d);

function mismatch(verb: string, a: Q, b: Q): never {
  const hint =
    [a, b].some((q) => q.u?.name === 'C' || q.u?.name === 'F') &&
    [a, b].some((q) => sameDims(q.d, TEMP))
      ? ' C is the coulomb and F the farad; write °C or °F for temperature.'
      : [a, b].some((q) => q.d[1] === 1 && q.d.every((x, i) => i === 1 || x === 0)) &&
          [a, b].some((q) => kindOf(q.d)?.name === 'Force')
        ? ' For weight as a force, multiply by 9.81 m/s^2 or use lbf or kgf.'
        : '';
  return refuse(`Can't ${verb.replace('@', what(a)).replace('#', what(b))}.${hint}`);
}
const match = (a: Q, b: Q, verb: string) => {
  if (!sameDims(a.d, b.d)) mismatch(verb, a, b);
};
const number = (q: Q, who: string) => {
  if (!isPlain(q.d)) refuse(`${who} needs a plain number, but got ${what(q)}.`);
  return q.v;
};
const noAbs = (q: Q) => {
  if (q.abs)
    refuse(
      `Can't scale an absolute temperature in ${unitText(q)}. Convert it to kelvin first, as in (20 ${unitText(q)} to K), or write the difference in K.`,
    );
};

/** A display unit built from the terms, when they account for the dimensions. */
function fromTerms(t: [string, number][], d: Dims): Shown | null {
  if (!t.length || t.length > 4) return null;
  let factor = 1;
  let dims = noDims();
  for (const [s, k] of t) {
    const u = unitNamed(s);
    if (!u || !Number.isInteger(k)) return null;
    factor *= u.factor ** k;
    dims = mixDims(dims, u.dims, k);
  }
  return sameDims(dims, d) && factor > 0 && Number.isFinite(factor)
    ? { name: compose(t), factor, dims: d }
    : null;
}

function merge(a: [string, number][], b: [string, number][], sign: number): [string, number][] {
  const out = a.map(([s, k]) => [s, k] as [string, number]);
  for (const [s, k] of b) {
    const hit = out.find(([o]) => o === s || sameDims(unitNamed(o)!.dims, unitNamed(s)!.dims));
    if (hit) hit[1] += sign * k;
    else out.push([s, sign * k]);
  }
  return out.filter(([, k]) => k !== 0);
}

/** Terms for a unit, so that later products can be named. */
function termsOf(name: string): [string, number][] {
  if (name === 'km/h')
    return [
      ['km', 1],
      ['h', -1],
    ];
  if (name === 'mph')
    return [
      ['mi', 1],
      ['h', -1],
    ];
  if (name === 'kn')
    return [
      ['nmi', 1],
      ['h', -1],
    ];
  if (name === 'psi')
    return [
      ['lbf', 1],
      ['in', -2],
    ];
  return unitNamed(name) ? [[name, 1]] : [];
}

function combine(v: number, d0: Dims, t: [string, number][]): Q {
  const d = snap(d0);
  if (isPlain(d)) return plain(v);
  let u = fromTerms(t, d);
  if (u && t.length === 2) {
    const joined = t.every(([, k]) => k === 1) ? t[0][0] + t[1][0] : '';
    const w = /^(k|M|G|m)?(Wh|Ah)$/.test(joined) ? unitNamed(joined) : null;
    if (w) return { v, d, u: { ...w, name: joined }, t: [[joined, 1]] };
  }
  if (u?.name === '1/s') return { v, d, u: { name: 'Hz', factor: 1, dims: d }, t: [['Hz', 1]] };
  // Prefer a named unit over a heap of others, as N for kg·m/s².
  const kind = kindOf(d);
  if (u && kind && t.length > 1 && !/[/^*]/.test(kind.si)) {
    const named = [...kind.metric, ...kind.us].find((c) => {
      const w = unitNamed(c);
      return w && Math.abs(w.factor / u!.factor - 1) < 1e-9;
    });
    if (named) return { v, d, u: { ...unitNamed(named)!, name: named }, t: termsOf(named) };
    if (
      t.length > 2 ||
      (t.every(([s]) => ['kg', 'm', 's', 'A', 'g', 'cm', 'mm', 'km'].includes(s)) &&
        kind.name !== 'Frequency')
    )
      u = null;
  }
  return { v, d, u, t: u ? t : [] };
}

const keep = (q: Q, v: number): Q => ({ v, d: q.d, u: q.u, t: q.t, abs: q.abs });

/** "5 °C/min" is a rate of change, so the offset drops away. */
function relative(n: Node, q: Q): Q {
  if (!q.abs || !q.u || !isAmount(n)) return q;
  return {
    v: q.v - (q.u.offset ?? 0),
    d: q.d,
    u: { name: q.u.name, factor: q.u.factor, dims: q.d },
    t: [[q.u.name, 1]],
  };
}

function raise(a: Q, k: number): Q {
  if (isPlain(a.d)) return plain(a.v ** k);
  noAbs(a);
  if (Math.abs(k) > 12) refuse('Keep exponents on units between -12 and 12.');
  const r = combine(
    a.v ** k,
    powDims(a.d, k),
    a.t.map(([s, e]) => [s, e * k]),
  );
  return a.bare ? { ...r, bare: true } : r;
}

/** Converts to a unit, allowing fuel use to flip between distance per volume and its inverse. */
export function convertTo(q: Q, u: Shown): Q {
  let flip = false;
  if (!sameDims(q.d, u.dims)) {
    flip = sameDims(powDims(q.d, -1), u.dims) && (sameDims(q.d, AREA) || sameDims(u.dims, AREA));
    if (!flip) mismatch('convert @ to #', q, { v: 1, d: u.dims, u, t: [] });
    if (q.v === 0) refuse('Zero has no reciprocal to convert.');
  }
  if (flip) return { v: 1 / q.v, d: u.dims, u, t: [] };
  return { v: q.v, d: q.d, u, t: termsOf(u.name), abs: u.offset !== undefined };
}

function add(a: Q, b: Q, k: number): Q {
  const verb = k > 0 ? 'add @ and #' : 'subtract # from @';
  if (isPlain(a.d) && a.v === 0 && !isPlain(b.d) && !b.abs) return keep(b, k * b.v);
  if (isPlain(b.d) && b.v === 0 && !isPlain(a.d)) return keep(a, a.v);
  match(a, b, verb);
  if (a.abs && b.abs) {
    const diff = b.v - b.u!.offset!;
    if (k > 0) return keep(a, a.v + diff);
    return { v: a.v - b.v, d: a.d, u: { name: a.u!.name, factor: a.u!.factor, dims: a.d }, t: [] };
  }
  if (a.abs) return keep(a, a.v + k * b.v);
  if (b.abs) {
    if (k < 0)
      refuse(
        `Can't subtract an absolute temperature from a difference. Put the ${unitText(b)} value first.`,
      );
    return keep(b, a.v + b.v);
  }
  return keep(a.u || !b.u ? a : b, a.v + k * b.v);
}

function unitQ(name: string): Q {
  const u = unitNamed(name)!;
  const s = symbol(name);
  return { v: u.factor, d: u.dims, u: { ...u, name: s }, t: termsOf(s), bare: true };
}

/** Applies the offset once an amount is attached to °C or °F. */
function amount(n: number, q: Q): Q {
  if (q.bare && q.u?.offset !== undefined)
    return { v: n * q.v + q.u.offset, d: q.d, u: q.u, t: [], abs: true };
  return keep(q, n * q.v);
}

export function evaluate(n: Node, vars: Map<string, Q>): Q {
  const ev = (x: Node) => evaluate(x, vars);
  switch (n.op) {
    case 'num':
      return plain(n.value);
    case 'var':
      return vars.get(n.name) ?? refuse(`"${clip(n.name, 30)}" has no value.`);
    case 'unit':
      return unitQ(n.name);
    case 'neg': {
      const a = ev(n.a);
      return a.abs ? keep(a, 2 * a.u!.offset! - a.v) : { ...a, v: -a.v };
    }
    case 'pct':
      return {
        v: number(ev(n.a), 'A percentage') / 100,
        d: noDims(),
        u: { name: '%', factor: 0.01, dims: noDims() },
        t: [],
      };
    case 'not':
      return plain(number(ev(n.a), '"not"') ? 0 : 1);
    case 'and':
      return plain(number(ev(n.a), '"and"') && number(ev(n.b), '"and"') ? 1 : 0);
    case 'or':
      return plain(number(ev(n.a), '"or"') || number(ev(n.b), '"or"') ? 1 : 0);
    case 'if': {
      const c = number(ev(n.c), 'A condition');
      const [a, b] = [ev(n.a), ev(n.b)];
      match(a, b, 'choose between @ and #');
      return c ? a : b;
    }
    case 'call': {
      const xs = n.args.map(ev);
      const a = xs[0];
      const f = n.name;
      if (f === 'sqrt' || f === 'cbrt') return raise(a, f === 'sqrt' ? 0.5 : 1 / 3);
      if (f === 'pow') return raise(a, number(xs[1], 'An exponent'));
      if (f === 'sign') return plain(Math.sign(a.v));
      if (f === 'atan2') {
        match(a, xs[1], 'compare @ and #');
        return {
          v: Math.atan2(a.v, xs[1].v),
          d: noDims(),
          u: { name: 'rad', factor: 1, dims: noDims() },
          t: [],
        };
      }
      if (ROUND.includes(f)) {
        const u = a.u ?? { name: '', factor: 1, dims: a.d };
        const r = apply(f, [inShown(a.v, u), ...xs.slice(1).map((x) => number(x, f))]);
        return keep(a, r * u.factor + (u.offset ?? 0));
      }
      if (KEEP.includes(f)) {
        for (const x of xs) match(a, x, `combine @ and # in ${f}`);
        if (f === 'stdev' && a.abs)
          return {
            v: apply(
              f,
              xs.map((x) => x.v),
            ),
            d: a.d,
            u: { name: a.u!.name, factor: a.u!.factor, dims: a.d },
            t: [],
          };
        if (['sum', 'hypot', 'mod', 'abs'].includes(f)) noAbs(a);
        return keep(
          a,
          apply(
            f,
            xs.map((x) => x.v),
          ),
        );
      }
      const r = plain(
        apply(
          f,
          xs.map((x) => number(x, `${f}()`)),
        ),
      );
      return ['asin', 'acos', 'atan'].includes(f)
        ? { ...r, u: { name: 'rad', factor: 1, dims: noDims() } }
        : r;
    }
    case 'to': {
      const a = ev(n.a);
      if (!isUnitExpr(n.b)) refuse('Convert to a unit, such as km/h.');
      const b = ev(n.b);
      const u = b.u ?? { name: pretty(explain(n.b)), factor: b.v, dims: b.d };
      return convertTo(a, { ...u, factor: b.v });
    }
    default:
      break;
  }
  let a = ev(n.a);
  let b = ev(n.b);
  if ((n.op === '*' || n.op === '/') && !isPlain(a.d) && !isPlain(b.d)) {
    a = relative(n.a, a);
    b = relative(n.b, b);
  }
  switch (n.op) {
    case '+':
    case '-': {
      const k = n.op === '+' ? 1 : -1;
      if (n.b.op === 'pct' && n.a.op !== 'pct') {
        noAbs(a);
        return keep(a, a.v * (1 + k * b.v));
      }
      return add(a, b, k);
    }
    case '*': {
      const [pa, pb] = [isPlain(a.d), isPlain(b.d)];
      if (pa && pb) {
        const angle = (q: Q) => q.u && q.u.name !== '%';
        if (angle(b) && !angle(a)) return keep(b, a.v * b.v);
        if (angle(a) && !angle(b)) return keep(a, a.v * b.v);
        return plain(a.v * b.v);
      }
      if (pa || pb) {
        const [k, q] = pa ? [a.v, b] : [b.v, a];
        noAbs(q);
        return amount(k, q);
      }
      noAbs(a);
      noAbs(b);
      const r = combine(a.v * b.v, mixDims(a.d, b.d), merge(a.t, b.t, 1));
      return a.bare && b.bare ? { ...r, bare: true } : r;
    }
    case '/': {
      if (isPlain(b.d)) {
        if (isPlain(a.d) && !a.u) return plain(a.v / b.v);
        noAbs(a);
        return keep(a, a.v / b.v);
      }
      noAbs(a);
      noAbs(b);
      const r = combine(a.v / b.v, mixDims(a.d, b.d, -1), merge(a.t, b.t, -1));
      return (a.bare || isOne(n.a)) && b.bare ? { ...r, bare: true } : r;
    }
    case '^':
      return raise(a, number(b, 'An exponent'));
    case '%':
      match(a, b, 'take the remainder of @ by #');
      noAbs(a);
      return keep(a, a.v % b.v);
    default: {
      match(a, b, 'compare @ with #');
      const close = Math.abs(a.v - b.v) <= 1e-12 * Math.max(Math.abs(a.v), Math.abs(b.v));
      const [x, y] = close ? [0, 0] : [a.v, b.v];
      const r =
        n.op === '<'
          ? x < y
          : n.op === '<='
            ? x <= y
            : n.op === '>'
              ? x > y
              : n.op === '>='
                ? x >= y
                : n.op === '=='
                  ? x === y
                  : x !== y;
      return plain(r ? 1 : 0);
    }
  }
}

const isOne = (n: Node) => n.op === 'num' && n.value === 1;
function isUnitExpr(n: Node): boolean {
  if (n.op === 'unit') return true;
  if (n.op === '^') return isUnitExpr(n.a);
  if (n.op === '*' || n.op === '/') return (isUnitExpr(n.a) || isOne(n.a)) && isUnitExpr(n.b);
  return false;
}

function unitExpr(n: Node): string {
  if (n.op === 'unit') return symbol(n.name);
  if (n.op === '^' && n.a.op === 'unit') {
    const k =
      n.b.op === 'num' ? n.b.value : n.b.op === 'neg' && n.b.a.op === 'num' ? -n.b.a.value : NaN;
    if (Number.isFinite(k)) return symbol(n.a.name) + power(k);
  }
  if (n.op === '*') return `${unitExpr(n.a)}·${unitExpr(n.b)}`;
  if (n.op === '/') {
    const d = unitExpr(n.b);
    return `${n.a.op === 'num' ? '1' : unitExpr(n.a)}/${/[·/]/.test(d) ? `(${d})` : d}`;
  }
  return explain(n, false);
}

const isAmount = (n: Node) =>
  n.op === '*' && (n.a.op === 'num' || (n.a.op === 'neg' && n.a.a.op === 'num')) && isUnitExpr(n.b);

/** The expression as it was read, with grouping made explicit. */
export function explain(n: Node, top = true): string {
  if (isAmount(n) && n.op === '*') {
    const u = unitExpr(n.b);
    const x = explain(n.a);
    if (u === '$' || u.startsWith('$/'))
      return x.startsWith('-') ? `-$${x.slice(1)}${u.slice(1)}` : `$${x}${u.slice(1)}`;
    return `${x}${u === '°' ? '' : ' '}${u}`;
  }
  if (isUnitExpr(n)) return unitExpr(n);
  const wrap = (s: string) => (top ? s : `(${s})`);
  const side = (x: Node, same: string[]) => explain(x, same.includes(x.op));
  switch (n.op) {
    case 'num':
      return String(Number(n.value.toPrecision(10)));
    case 'var':
    case 'unit':
      return n.name;
    case 'neg':
      return `-${explain(n.a, false)}`;
    case 'not':
      return `not ${explain(n.a, false)}`;
    case 'pct':
      return `${explain(n.a, false)}%`;
    case 'if':
      return `if(${explain(n.c)}, ${explain(n.a)}, ${explain(n.b)})`;
    case 'call':
      return `${n.name}(${n.args.map((x) => explain(x)).join(', ')})`;
    case '*':
      return wrap(`${side(n.a, ['*', '/'])} × ${explain(n.b, false)}`);
    case '/':
      return wrap(`${side(n.a, ['*', '/'])} ÷ ${explain(n.b, false)}`);
    case '+':
    case '-':
      return wrap(
        `${side(n.a, ['+', '-', '*', '/'])} ${n.op === '-' ? '−' : '+'} ${side(n.b, ['*', '/'])}`,
      );
    case '^':
      return wrap(`${explain(n.a, false)}^${explain(n.b, false)}`);
    default:
      return wrap(`${side(n.a, ['+', '-', '*', '/'])} ${n.op} ${side(n.b, ['+', '-', '*', '/'])}`);
  }
}

// ---------------------------------------------------------------- C and F as degrees

const isLetter = (w: string) => /^[CFK]$/.test(w);
const degrees = (w: string) => (w === 'K' ? w : `°${w}`);
const PICKS = ['avg', 'mean', 'median', 'min', 'max'];

/** The same tree with `fn` applied to each child. */
function mapKids(n: Node, fn: (k: Node) => Node): Node {
  if (n.op === 'call') return { ...n, args: n.args.map(fn) };
  if (n.op === 'if') return { ...n, c: fn(n.c), a: fn(n.a), b: fn(n.b) };
  if ('b' in n) return { ...n, a: fn(n.a), b: fn(n.b) };
  return 'a' in n ? { ...n, a: fn(n.a) } : n;
}
const unitless = (n: Node): boolean => {
  let ok = n.op !== 'unit' && n.op !== 'var';
  mapKids(n, (k) => {
    ok &&= unitless(k);
    return k;
  });
  return ok;
};

/** Collects the bare letters C, F, and K of an amount. False if it holds anything else. */
function letters(n: Node, out: string[]): boolean {
  if (n.op === 'unit') return isLetter(n.name) && out.push(n.name) > 0;
  if (n.op === 'neg') return letters(n.a, out);
  if (n.op === '*') {
    const [u, k] = n.b.op === 'unit' ? [n.b, n.a] : [n.a, n.b];
    return u.op === 'unit' && unitless(k) && letters(u, out);
  }
  if (n.op === '+' || n.op === '-') return letters(n.a, out) && letters(n.b, out);
  if (n.op !== 'call') return false;
  if (ROUND.includes(n.name)) return n.args.slice(1).every(unitless) && letters(n.args[0], out);
  return PICKS.includes(n.name) && n.args.every((x) => letters(x, out));
}
const asDegrees = (n: Node): Node =>
  n.op === 'unit' ? { op: 'unit', name: degrees(n.name) } : mapKids(n, asDegrees);

/** "100 C to F" can only mean temperatures. Records the letters read that way. */
function asConversion(n: Node, to: string, seen: Set<string>): [Node, string] | null {
  const l: string[] = [];
  if (!isLetter(to) || !letters(n, l) || !l.length) return null;
  const cf = [...l, to].filter((w) => w !== 'K');
  if (!cf.length) return null;
  for (const w of cf) seen.add(w);
  return [asDegrees(n), degrees(to)];
}

/** Applies that reading to conversions inside parentheses. */
function nested(n: Node, seen: Set<string>): Node {
  const c = n.op === 'to' && n.b.op === 'unit' ? asConversion(n.a, n.b.name, seen) : null;
  return c
    ? { op: 'to', a: c[0], b: { op: 'unit', name: c[1] } }
    : mapKids(n, (k) => nested(k, seen));
}

/** Evaluates an expression. `outer` is a unit chosen outside it, used when it names none. */
export function run(src: string, vars: Map<string, Q>, field: string, outer = '') {
  const names = [...vars.keys()];
  const [left, right] = split(normalize(src, names), names);
  try {
    const e = parse(forParser(left, names), { units: true, variables: names, field });
    const seen = new Set<string>();
    let ast = nested(e.ast, seen);
    let to = right ?? outer.trim();
    const c = asConversion(ast, to, seen);
    if (c) [ast, to] = c;
    let q = evaluate(ast, vars);
    if (q.bare && q.u?.offset !== undefined) q = amount(1, q);
    let read = explain(ast);
    if (right !== null) {
      const u = readUnit(to, field);
      q = convertTo(q, u);
      read += ` → ${u.name}`;
    }
    return {
      derived:
        ['*', '/', '^', 'call'].includes(ast.op) && !isAmount(ast) && !/\b(to|in)\s/.test(left),
      q,
      read,
      ast,
      converted: right !== null || ast.op === 'to',
      outer: right === null ? to : outer,
      /** Bare C or F letters that were read as degrees. */
      degrees: [...seen].sort(),
    };
  } catch (err) {
    if (err instanceof Refused) {
      const m = err.message.replace(/ Use .*\.$/, '').replace(/ at position \d+/, '');
      refuse(clip(m, 400), field);
    }
    throw err;
  }
}
