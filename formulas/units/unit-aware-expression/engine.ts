import { Refused, refuse } from 'formulast';
import { FUNCTIONS, type Node, parse } from 'formulast/lib/expr';
import {
  type Dims,
  mixDims,
  noDims,
  parseUnit,
  powDims,
  type Spin,
  sameDims,
  spinOf,
  type Unit,
  unitNamed,
} from 'formulast/lib/units';
import data from './units.json';

type Terms = [string, number][];
export interface Shown extends Unit {
  name: string;
  /** For a compound target: how it counts turns, and to which power. */
  spin?: Spin;
  pow?: number;
  arc?: string;
}

// kinds: name|SI unit|metric units|US units
const words = (s = '') => (s ? s.split(' ') : []);

let kinds: { name: string; si: string; dims: Dims; metric: string[]; us: string[] }[] | undefined;
const all = () =>
  (kinds ??= data.kinds.map((row) => {
    const [name, si, m, us] = row.split('|');
    return { name, si, dims: parseUnit(si)!.dims, metric: words(m), us: words(us) };
  }));

export const kindOf = (d: Dims, spin?: Spin) => {
  const k = all().find((k) => sameDims(k.dims, d));
  return k?.name === 'Frequency' && spin === 'angle'
    ? { ...k, name: 'Angular speed', si: 'rad/s', metric: ['rad/s', 'rpm', '°/s'] }
    : k;
};
export const isPlain = (d: Dims) => d.every((x) => x === 0);

const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹⁻';
const power = (k: number) =>
  k === 1
    ? ''
    : Number.isInteger(k)
      ? [...String(k)].map((c) => SUPS['0123456789-'.indexOf(c)]).join('')
      : `^(${Number(k.toFixed(3))})`;
function compose(terms: Terms): string {
  const side = (k: number) => terms.filter(([, e]) => e * k > 0).map(([s, e]) => s + power(e * k));
  const [top, low] = [side(1).join('·'), side(-1)];
  const out = low.length ? `${top || '1'}/${low.length > 1 ? `(${low.join('·')})` : low[0]}` : top;
  return out.replace('floz', 'fl oz');
}

const BASE = words('kg m s A K mol cd bit $');
const DIMW = words('M L T I Θ N J data money');
const terms = (d: Dims, w: string[]) =>
  [1, 0, 2, 3, 4, 5, 6, 7, 8].map((i, j) => [w[j], d[i]] as [string, number]);

export const baseName = (d: Dims) => compose(terms(d, BASE));
export const formulaOf = (d: Dims) => compose(terms(d, DIMW)) || '1';
export const siOf = (d: Dims, spin?: Spin) => {
  const k = kindOf(d, spin);
  return k ? pretty(k.si) : baseName(d);
};
const describe = (d: Dims, spin?: Spin) =>
  kindOf(d, spin)?.name.toLowerCase() ?? `a quantity in ${baseName(d)}`;

const ALIAS = new Map<string, string>();
for (const row of data.aliases) {
  const [c, ...rest] = words(row);
  for (const a of rest) ALIAS.set(a, c);
}
function symbol(n: string): string {
  const a = ALIAS.get(n);
  if (a || n.length < 2 || n === 'mbar') return a ?? n;
  const p = /[uμ]/.test(n[0]) ? 'µ' : n[0];
  const s = p + (ALIAS.get(n.slice(1)) ?? n.slice(1));
  return unitNamed(s) ? s : n;
}

const PRE = words('kilo mega giga milli centi micro nano');
const prefixed = (w: string): string => {
  const i = PRE.findIndex((p) => w.startsWith(p));
  const base = i < 0 ? undefined : ALIAS.get(w.slice(PRE[i].length));
  const s = base && 'kMGmcµn'[i] + base;
  return s && unitNamed(s) ? s : w;
};
export const pretty = (u: string) =>
  u
    .replace(/\^(-?\d+)/g, (_, k) => power(+k))
    .replace(/\*/g, '·')
    .replace('floz', 'fl oz');

/** The unit without its offset. */
export const rel = (u: Shown): Shown => ({ name: u.name, factor: u.factor, dims: u.dims });
export const inShown = (v: number, u: Unit) => (v - (u.offset ?? 0)) / u.factor;
const ODD = 'º˚−–×✕·⋅∙•÷[]';
const EVEN = '°°--******/()';

function normalize(src: string, vars: string[] = []): string {
  let s = src
    .replace(/\s+/g, ' ')
    .replace(
      /(\d?)\s*([½¼¾⅓⅔⅛])/g,
      (_, n, c) => `${n || 0} ${'1/2 1/4 3/4 1/3 2/3 1/8'.split(' ')['½¼¾⅓⅔⅛'.indexOf(c)]}`,
    )
    .replace(/[º˚−–×✕·⋅∙•÷[\]]/g, (c) => EVEN[ODD.indexOf(c)])
    .replace(/℃/g, '°C')
    .replace(/℉/g, '°F')
    .replace(/\*\*/g, '^')
    .replace(/->|=>|→|⟶|\binto\b/g, ' to ')
    .replace(
      /⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
      (m) => `^${[...m].map((c) => '0123456789-'[SUPS.indexOf(c)]).join('')}`,
    )
    .replace(/(^|[\d\s(])([CF])°/g, '$1 °$2')
    .replace(
      /(?:\bdeg(?:rees?)?\.?|°)\s*(c|f|celsius|centigrade|fahrenheit)\b/gi,
      (_, c) => ` °${c[0].toUpperCase()}`,
    )
    .replace(/\b(celsius|centigrade|fahrenheit|kelvin)\b/gi, (w) =>
      /^c/i.test(w) ? '°C' : /^f/i.test(w) ? '°F' : 'K',
    )
    .replace(/\bfl\.?\s*oz\b\.?|\bfluid ounces?\b/gi, 'floz')
    .replace(
      /\b(sq\.?|square|cu\.?|cubic)\s+([A-Za-z]+)/gi,
      (_, q, w) => w + (/^s/i.test(q) ? '^2' : '^3'),
    );
  for (const [re, flags, to] of data.rewrites) s = s.replace(new RegExp(re, flags), to);
  s = s
    .replace(/([\d)])\s*(?:percent|pct)\b/gi, '$1%')
    .replace(/\b[a-z]{6,}\b/g, (w) => (vars.includes(w) ? w : prefixed(w)));
  return thousands(s).trim();
}

/** Drops thousands separators. Inside a call, only where a comma can't separate arguments. */
function thousands(s: string): string {
  if (!s.includes(',')) return s;
  const calls: boolean[] = [];
  return s.replace(
    /\b([A-Za-z]\w*) ?\(|\(|\)|(?<![\d.]|\d,)(\d{1,3}(?:,\d{3})+)(?!\d|,[\d.])(?:\.\d+)?/g,
    (m, f, n, at) => {
      if (!n) {
        if (m === ')') calls.pop();
        else calls.push(calls.includes(true) || FUNCTIONS.includes(f));
        return m;
      }
      const w = /^\s*([A-Za-zµμΩ°$]+)/.exec(s.slice(at + m.length))?.[1];
      const sure = /\$ ?$/.test(s.slice(at - 2, at)) || (w && unitNamed(w));
      return calls.includes(true) && !sure ? m : m.replace(/,/g, '');
    },
  );
}

const wordUnit = (w: string) => {
  if (unitNamed(w)) return w === '$' ? 'dollar' : w;
  if (w === 'ppm') return '_m';
  const m = /^([A-Za-zµμΩ]+)([23])$/.exec(w);
  return m && unitNamed(m[1]) ? `${m[1]}^${m[2]}` : '';
};

type Got = [string, number] | null;
const par = (s: string) => `(${s})`;
const KEY = /^(to|per|of|and|or|not)$/;

const deep = (): never => refuse('The expression is nested too deeply.');
// Groups amounts with units, or reads one unit.
function scan(s: string, vars: string[] = [], whole = false, left = { n: 3000 }): string {
  const spend = () => --left.n < 0 && refuse('The expression is too complex.');
  const ts: string[] = [];
  const gap: boolean[] = [];
  const re =
    /(\s*)((?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[A-Za-z_πµμΩ°][\wπµμΩ]*|<=|>=|==|!=|<>|&&|\|\||\S)/gy;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const w = m[2];
    const run = !m[1] && /^(?:[A-Za-z]+\d+)+[A-Za-z]+$/.test(w) ? w.match(/[A-Za-z]+|\d+/g)! : [];
    const parts = run.length && run.every((x, i) => i % 2 || unitNamed(x)) ? run : [w];
    ts.push(...parts);
    gap.push(...parts.map(() => !!m[1]));
  }
  const at = (i: number) => ts[i] ?? '';
  const isN = (i: number) => /^\.?\d/.test(at(i));
  const isW = (i: number) => /^[A-Za-z_πµμΩ°]/.test(at(i));
  const text = (i: number, j = ts.length) =>
    ts
      .slice(i, j)
      .map((t, k) => (k && gap[i + k] ? ' ' : '') + t)
      .join('');
  const unit = (i: number) => (vars.includes(at(i)) ? '' : wordUnit(at(i)));
  const ends: number[] = [];
  const open: number[] = [];
  ts.forEach((t, j) => {
    if (t === '(' && open.push(j) > 16) deep();
    else if (t === ')' && open.length) ends[open.pop()!] = j;
  });
  const close = (i: number) => ends[i] ?? -1;
  const opAt = (i: number) => (at(i) === '*' ? '*' : at(i) === '/' || at(i) === 'per' ? '/' : '');
  const name = (k: number) => isW(k) && !unit(k) && !KEY.test(at(k));
  // In "100 $ - 5" the $ closes the amount and the minus subtracts.
  const closes = (i: number) => isN(i - 1) || at(i - 1) === ')' || name(i - 1);
  const cash = (i: number) =>
    at(i) === '$' &&
    (isN(i + 1) ||
      (at(i + 1) === '-' && isN(i + 2) && !closes(i)) ||
      (at(i + 1) === '(' && isN(i + 2)));
  const expo = (i: number, n = 0): [string, number] => {
    if (n > 8) deep();
    let [j, e] = [i, ''];
    while (at(j) === '-' || at(j) === '+') e += at(j++);
    if (isN(j)) e += at(j++);
    else {
      if (name(j)) e += at(j++);
      if (at(j) === '(') {
        const c = close(j);
        if (c < 0) refuse('Expected ")".');
        e += par(scan(text(j + 1, c), vars, false, left));
        j = c + 1;
      } else if (!name(j - 1))
        refuse('Write the exponent on a unit as a number, such as m^2 or m^(1/2).');
    }
    if (at(j) !== '^') return [par(e), j];
    const [more, k] = expo(j + 1, n + 1);
    return [par(`${e}^${more}`), k];
  };

  // mode 0: after an amount; 1: inside parentheses; 2: a unit to convert to.
  const factor = (i: number, mode: number): Got => {
    spend();
    let u = unit(i);
    let j = i + 1;
    if (at(i) === '(') {
      const c = close(i);
      const g = c < 0 ? null : units(i + 1, mode || 1);
      if (!g || g[1] !== c) return null;
      [u, j] = [par(g[0]), c + 1];
    } else if (mode && at(i) === '1' && opAt(i + 1) === '/') u = '1';
    if (!u) return null;
    if (at(j) !== '^') return [u, j];
    const [e, k] = expo(j + 1);
    return [`${par(u)}^${e}`, k];
  };

  const goal = (i: number): Got => (/^(%|percent|pct)$/i.test(at(i)) ? ['_p', i + 1] : units(i, 2));

  // "5 km in miles" converts; "20 in" is inches.
  const converts = (i: number) =>
    (at(i) === 'in' || at(i) === 'as') && gap[i] && gap[i + 1] && !!goal(i + 1);

  const units = (i: number, mode: number): Got => {
    const f = factor(i, mode);
    if (!f) return null;
    let [u, j] = f;
    for (;;) {
      const op = opAt(j);
      if (cash(op ? j + 1 : j) || (!op && converts(j))) break;
      let g = factor(op ? j + 1 : j, op ? mode : 0);
      if (!g && mode === 2 && op === '/' && isN(j + 1) && unit(j + 2))
        g = [`(${at(j + 1)}*${unit(j + 2)})`, j + 3];
      if (!g) break;
      u += (op || '*') + g[0];
      j = g[1];
    }
    return [u, j];
  };

  if (whole) {
    const g = goal(0);
    return g && g[1] === ts.length ? g[0] : '';
  }
  const count = (i: number): [string, number] => {
    const int = (k: number) => /^\d+$/.test(at(k));
    return int(i) &&
      int(i + 1) &&
      gap[i + 1] &&
      at(i + 2) === '/' &&
      int(i + 3) &&
      +at(i + 1) < +at(i + 3)
      ? [`(${at(i)}+${at(i + 1)}/${at(i + 3)})`, i + 4]
      : [at(i), i + 1];
  };
  const dollars = (j: number): [string, number] => {
    const g = opAt(j) === '/' && !cash(j + 1) ? units(j + 1, 0) : null;
    return g ? [`dollar/${g[0]}`, g[1]] : ['dollar', j];
  };
  const amount = (i: number): Got => {
    if (cash(i) && at(i + 1) !== '(') {
      const neg = at(i + 1) === '-';
      const [n, j] = count(i + (neg ? 2 : 1));
      const [u, k] = dollars(j);
      return [`${neg ? '-' : ''}${n}*${par(u)}`, k];
    }
    if (!isN(i)) return null;
    const [n, j] = count(i);
    const g = cash(j) ? null : units(j, 0);
    return g && [`${n}*${par(g[0])}`, g[1]];
  };

  let out = '';
  let i = 0;
  let from = -1; // Where the operand just read starts in `out`.
  let chain = 0; // Where the product being read starts.
  const put = (t: string, start = out.length) => {
    out += t;
    from = start;
  };
  const mixed = (first: string) => {
    let all = first;
    for (let b = amount(i); b; b = amount(i)) {
      all += `+${b[0]}`;
      i = b[1];
    }
    if (isN(i)) refuse(`Put a unit after ${at(i)}, or an operator before it.`);
    return par(all);
  };
  const attach = (u: string) => {
    const [start, x] = [from, out.slice(from)];
    out = out.slice(0, start);
    put(mixed(`${par(x)}*${par(u)}`), start);
  };
  const operand = (raised = 0): boolean => {
    if (raised > 12) deep();
    const t = at(i);
    const a = raised ? null : amount(i);
    if (a) {
      i = a[1];
      put(mixed(a[0]));
    } else if (isN(i)) {
      const [n, j] = count(i);
      if (isN(j)) refuse(`Put an operator before ${at(j)}.`);
      put(n);
      i = j;
    } else if (t === '(' || (name(i) && at(i + 1) === '(' && !vars.includes(t))) {
      const o = t === '(' ? i : i + 1;
      const c = close(o);
      if (c < 0) return false;
      put((o > i ? t : '') + par(scan(text(o + 1, c), vars, false, left)));
      i = c + 1;
    } else if (t === '$' && (at(i + 1) === '(' || name(i + 1))) {
      i++;
      if (!operand()) return false;
      const [u, k] = dollars(i);
      i = k;
      attach(u);
    } else if (unit(i)) {
      const g = units(i, 0)!;
      out += g[0];
      i = g[1];
      if (isN(i)) refuse(`Put an operator before ${at(i)}.`);
      from = -1;
      return true;
    } else if (name(i)) {
      put(t);
      i++;
    } else return false;
    tail(raised);
    return true;
  };

  const tail = (raised = 0) => {
    for (;;) {
      const t = at(i);
      const next = at(i + 1);
      if (t === '^') {
        const start = from;
        out += '^';
        i++;
        while (at(i) === '-' || at(i) === '+') out += at(i++);
        if (!operand(raised + 1)) return;
        from = start;
      } else if (
        t === '%' &&
        !isN(i + 1) &&
        next !== '(' &&
        !(gap[i] && gap[i + 1] && /^[-+]$/.test(next) && !gap[i + 2] && at(i + 2)) &&
        (!isW(i + 1) || /^(of|to|per|in|as|and|or)$/.test(next))
      ) {
        out += at(i++);
      } else if (t === '!' && !gap[i]) out += at(i++);
      else {
        const g = from >= 0 && !raised && !cash(i) && !converts(i) ? units(i, 0) : null;
        if (!g) return;
        i = g[1];
        attach(g[0]);
      }
    }
  };

  while (i < ts.length) {
    const t = at(i);
    if (gap[i]) out += ' ';
    if (
      i > 0 &&
      (t === 'to' ||
        (converts(i) && (t === 'as' || !isN(i - 1) || at(i - 2) === '^' || at(i - 3) === '^')))
    ) {
      const g = goal(i + 1);
      const rest = g ? at(g[1]) : '?';
      if (rest && rest !== ',' && rest !== 'to') {
        if (t === 'to') unread(text(i + 1), '');
      } else {
        out += ` to (${g![0]})`;
        i = g![1];
        from = -1;
        continue;
      }
    }
    const lhs = t === '%' ? out.slice(chain).trim() : '';
    const c = /[\w)!%]$/.test(lhs) ? close(i + 1) : -1;
    const r: Got =
      c > 0 && ts.slice(i + 2, c).some((_, k) => unit(i + 2 + k))
        ? [scan(text(i + 2, c), vars, false, left), c + 1]
        : /[\w)!%]$/.test(lhs)
          ? amount(i + 1)
          : null;
    if (r) {
      // "10 m % 3 m" is a remainder.
      out = out.slice(0, chain);
      i = r[1];
      put(`_r(${lhs},${mixed(r[0])})`, chain);
      tail();
      continue;
    }
    if (operand()) continue;
    const unary = (t === '-' || t === '+') && !out.slice(chain).replace(/[\s+-]/g, '');
    out += t === 'per' ? ' / ' : t;
    i++;
    from = -1;
    if (!opAt(i - 1) && t !== '%' && t !== 'of' && t !== '^' && !unary) chain = out.length;
  }
  return out;
}

export const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const has = (list: string, w: string) => ` ${list} `.includes(` ${w} `);

export interface Q {
  /** In SI base units; absolute temperatures in kelvin. */
  v: number;
  d: Dims;
  u: Shown | null;
  t: Terms;
  /** An absolute temperature on the Celsius or Fahrenheit scale. */
  abs?: boolean;
  /** An absolute temperature now shown in kelvin. */
  was?: boolean;
  /** A temperature difference, or a quantity built from one. */
  rel?: boolean;
  bare?: boolean;
  /** Counts cycles (Hz) or turns (rpm, rad/s). */
  spin?: Spin;
  /** The power of that count: -1 in W/Hz, 2 in Hz². */
  pow?: number;
  /** The angle unit behind a speed counted in turns. */
  arc?: string;
}

const plain = (v: number, u: Shown | null = null): Q => ({
  v,
  d: noDims(),
  u,
  t: [],
  spin: u ? spinOf(u.name) : undefined,
});
const snap = (d: Dims) =>
  d.map((x) => (Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) + 0 : x));
const TEMP = unitNamed('K')!.dims;
const AREA = powDims(unitNamed('m')!.dims, 2);
const isTemp = (q: Q) => sameDims(q.d, TEMP);
const ratio = (name: string, factor: number): Shown => ({ name, factor, dims: noDims() });
const PCT = ratio('%', 0.01);
const RAD = ratio('rad', 1);
const MARKS: Record<string, Shown> = { _p: PCT, _m: ratio('ppm', 1e-6) };
const mark = (n: Node) => (n.op === 'var' && Object.hasOwn(MARKS, n.name) ? MARKS[n.name] : null);
const isPct = (q: Q) => isPlain(q.d) && (q.u?.name === '%' || q.u?.name === 'ppm');
export const isAngle = (q: Q) => isPlain(q.d) && !!q.u && !!unitNamed(q.u.name);

const tree = (src: string, vars: string[], field?: string) =>
  parse(src, {
    units: true,
    variables: [...vars, '_p', '_m'],
    field,
    functions: { _r: { args: [2, 2], fn: () => 0 } },
  }).ast;

const isOne = (n: Node) => n.op === 'num' && n.value === 1;
const counted = (n: Node) => n.op === '*' && n.a.op === 'num' && n.b.op === 'unit';
function isUnitExpr(n: Node): boolean {
  if (n.op === 'unit' || mark(n)) return true;
  if (n.op === '^') return isUnitExpr(n.a);
  return (n.op === '*' || n.op === '/') && (isUnitExpr(n.a) || isOne(n.a)) && isUnitExpr(n.b);
}
const isAmount = (n: Node) =>
  n.op === '*' && (n.a.op === 'num' || (n.a.op === 'neg' && n.a.a.op === 'num')) && isUnitExpr(n.b);
function target(n: Node, vars = new Map<string, Q>()): Shown {
  const per = n.op === '/' && isUnitExpr(n.a) && counted(n.b);
  if (!per && !isUnitExpr(n)) refuse('Convert to a unit, such as km/h.');
  const q = evaluate(n, vars);
  if (!(q.v > 0) || !Number.isFinite(q.v)) refuse('Convert to a unit, such as km/h.');
  if (q.u && (q.u.offset !== undefined || mark(n) || n.op === 'unit')) return q.u;
  let name = unitExpr(n, vars);
  if (per && n.op === '/' && n.b.op === '*')
    name = `${unitExpr(n.a, vars)}/${explain(n.b.a)} ${unitExpr(n.b.b, vars)}`;
  else if (q.u && /[⁻)]|^1\/.*·/.test(name) && q.u.name !== 'Hz') name = q.u.name;
  return { name, factor: q.v, dims: q.d, spin: q.spin, pow: q.pow ?? 1, arc: q.arc };
}

export function readUnit(text: string, field: string): Shown {
  try {
    const src = scan(normalize(text), [], true);
    if (src) return target(tree(src, []));
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
  }
  return unread(text.trim(), field);
}
function unread(text: string, field: string): never {
  const bad = (text.match(/[A-Za-z_µμΩ°]+/g) ?? []).find((w) => !wordUnit(w) && w !== 'per');
  return refuse(
    bad
      ? `Unknown unit "${clip(bad, 30)}".`
      : !text
        ? 'Name a unit after "to".'
        : `Can't read "${clip(text, 40)}" as a unit.`,
    field,
  );
}

const KEEP = data.keep;
const ROUND = 'floor ceil round trunc';
function apply(name: string, xs: number[]): number {
  if (name === '_r') return xs[0] % xs[1];
  const names = xs.map((_, i) => `a${i}`);
  const e = parse(`${name}(${names.join(',')})`, { variables: names });
  return e.evaluate(Object.fromEntries(xs.map((x, i) => [`a${i}`, x])));
}

const unitText = (q: Q) => q.u?.name ?? siOf(q.d, q.spin);
const what = (q: Q) =>
  !isPlain(q.d)
    ? `${describe(q.d, q.spin)} (${unitText(q)})`
    : isAngle(q)
      ? `an angle (${q.u!.name})`
      : isPct(q)
        ? 'a percentage'
        : 'a plain number';

function mismatch(verb: string, a: Q, b: Q): never {
  const any = (f: (q: Q) => boolean) => f(a) || f(b);
  const hint =
    any((q) => q.u?.name === 'C' || q.u?.name === 'F') && any(isTemp)
      ? ' C is the coulomb and F the farad; write °C or °F for temperature.'
      : any((q) => kindOf(q.d)?.name === 'Mass') && any((q) => kindOf(q.d)?.name === 'Force')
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
function fromTerms(t: Terms, d: Dims): Shown | null {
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

function merge(a: Terms, b: Terms, sign: number): Terms {
  const out = a.map(([s, k]) => [s, k] as [string, number]);
  for (const [s, k] of b) {
    const hit = out.find(([o]) => o === s || sameDims(unitNamed(o)!.dims, unitNamed(s)!.dims));
    if (hit) hit[1] += sign * k;
    else out.push([s, sign * k]);
  }
  return out.filter(([, k]) => k !== 0);
}

const SPLIT: Record<string, string> = data.split;
function termsOf(name: string): Terms {
  if (Object.hasOwn(SPLIT, name)) {
    const [a, b] = SPLIT[name].split(' ');
    return [
      [a, 1],
      [b, name === 'psi' ? -2 : -1],
    ];
  }
  return unitNamed(name) ? [[name, 1]] : [];
}
const inUnit = (v: number, d: Dims, name: string): Q => ({
  v,
  d,
  u: { ...unitNamed(name)!, name },
  t: termsOf(name),
});

function combine(v: number, d0: Dims, t: Terms): Q {
  const d = snap(d0);
  if (isPlain(d)) return plain(v);
  let u = fromTerms(t, d);
  if (u && t.length === 2) {
    const joined = t.every(([, k]) => k === 1) ? t[0][0] + t[1][0] : '';
    if (/^(k|M|G|m)?(Wh|Ah)$/.test(joined)) return inUnit(v, d, joined);
  }
  if (u?.name === '1/s') return inUnit(v, d, 'Hz');
  // Prefer N over kg·m/s².
  const kind = kindOf(d);
  if (u && kind && t.length > 1 && !/[/^*]/.test(kind.si)) {
    const f = u.factor;
    const named = [...kind.metric, ...kind.us].find(
      (c) => Math.abs((unitNamed(c)?.factor ?? 0) / f - 1) < 1e-9,
    );
    if (named) return inUnit(v, d, named);
    if (
      t.length > 2 ||
      (t.every(([s]) => has('kg m s A g cm mm km', s)) && kind.name !== 'Frequency')
    )
      u = null;
  }
  return { v, d, u, t: u ? t : [] };
}

const keep = (q: Q, v: number): Q => ({ ...q, v, bare: false });
const diff = (q: Q, v: number): Q => ({ v, d: q.d, u: q.u && rel(q.u), t: q.t, rel: true });
const shift = (q: Q) => q.v - (q.u?.offset ?? 0);
const isLiteral = (n: Node): boolean =>
  n.op === 'neg' ? isLiteral(n.a) : n.op === '*' && isUnitExpr(n.b) && !isUnitExpr(n.a);

/** A written "5 °C" as five degrees of difference. */
const relative = (n: Node, q: Q): Q => (q.abs && isLiteral(n) ? diff(q, shift(q)) : q);
const TURN = 2 * Math.PI;
/** One cycle is a full turn, for each power of the count. */
export function bridge(from: Spin | undefined, to: Spin | undefined, e = 1, f = e): number {
  if (!from || !to || from === to) return 1;
  if (Math.abs(e - f) > 1e-9)
    refuse("Can't mix hertz and angles raised to different powers. Convert one side first.");
  return TURN ** (from === 'cycles' ? e : -e);
}
/** `b` counted the way `a` counts. */
const onto = (a: Q, b: Q, f = a.pow ?? 1): Q => {
  const k = bridge(b.spin, a.spin, b.pow, f);
  return k === 1 ? b : { ...b, v: b.v * k, spin: a.spin, arc: a.arc };
};
const arcOf = (s: string) => (s === 'rpm' ? 'rev' : spinOf(s) === 'angle' ? s : undefined);
function alike(ns: Node[], xs: Q[], verb: string): Q[] {
  for (const x of xs) match(xs[0], x, verb);
  const first = xs.find((x) => x.spin);
  if (first) xs = xs.map((x) => onto(first, x));
  if (!isTemp(xs[0]) || !xs.some((x) => x.rel)) return xs;
  // Beside a difference, a written "5 °C" means five degrees of difference.
  return xs.map((x, i) =>
    !x.abs
      ? x.was
        ? x
        : diff(x, x.v)
      : isLiteral(ns[i])
        ? diff(x, shift(x))
        : refuse("Can't mix a temperature difference with an absolute temperature here."),
  );
}
const lead = (xs: Q[]) =>
  xs.find((x) => x.abs || x.was) ?? xs.find((x) => x.rel) ?? xs.find((x) => x.u) ?? xs[0];

// °C or °F inside a compound unit measures a difference.
function built(r: Q, a: Q, b: Q, k = 1): Q {
  const e = (a.spin ? (a.pow ?? 1) : 0) + (b.spin ? k * (b.pow ?? 1) : 0);
  const spin = Math.abs(e) > 1e-9 ? (a.spin ?? b.spin) : undefined;
  const arc = spin && (a.arc ?? b.arc);
  // An angular speed never reads as hertz.
  let u = spin === 'angle' && r.u && spinOf(r.u.name) === 'cycles' ? null : r.u;
  const t = u === r.u ? r.t : [];
  // "60 rpm * 1 min" is 60 rev.
  if (arc && e === 1 && isPlain(r.d) && !r.u) u = unitQ(arc).u;
  return {
    ...r,
    u,
    t,
    spin,
    pow: e,
    arc,
    rel: (a.rel || b.rel || a.u?.offset !== undefined || b.u?.offset !== undefined) && r.d[4] !== 0,
    bare: a.bare && b.bare,
  };
}

function raise(a: Q, k: number): Q {
  if (k === 1) return a.bare ? a : keep(a, a.v);
  if (isPlain(a.d)) return period(a, k, { ...a, v: a.v ** k, u: null, t: [], bare: false });
  noAbs(a);
  if (Math.abs(k) > 12) refuse('Keep exponents on units between -12 and 12.');
  const t: Terms = a.t.map(([s, e]) => [s, e * k]);
  const r = built(combine(a.v ** k, powDims(a.d, k), t), a, plain(1));
  return period(a, k, r);
}
/** Raises the power of a count. The inverse of rpm is the time for one turn. */
function period(a: Q, k: number, r: Q): Q {
  if (!a.spin) return r;
  const e = a.pow ?? 1;
  if (k === -1 && !a.bare && a.arc === 'rev' && e === 1 && kindOf(a.d)?.name === 'Frequency')
    return { v: r.v * TURN, d: r.d, u: null, t: [], spin: 'cycles', pow: -1 };
  return { ...r, pow: e * k };
}
function convertTo(q: Q, u: Shown): Q {
  if (!sameDims(q.d, u.dims)) {
    const flip =
      sameDims(powDims(q.d, -1), u.dims) && (sameDims(q.d, AREA) || sameDims(u.dims, AREA));
    if (!flip) mismatch('convert @ to #', q, { v: 1, d: u.dims, u, t: [] });
    if (q.v === 0) refuse('Zero has no reciprocal to convert.');
    return { v: 1 / q.v, d: u.dims, u, t: [] };
  }
  const t = termsOf(u.name).length ? termsOf(u.name) : q.t;
  const into = u.pow === undefined ? spinOf(u.name) : u.spin;
  const spin = into ?? q.spin;
  if (spin) {
    const k = bridge(q.spin, into, q.pow, u.pow ?? 1);
    const { pow, arc } = into ? { pow: u.pow, arc: u.arc ?? arcOf(u.name) } : q;
    return {
      v: q.v * k,
      d: q.d,
      u,
      t: k === 1 ? t : termsOf(u.name),
      spin,
      pow,
      arc,
    };
  }
  if (q.rel || (!isTemp(q) && /°[CF]/.test(u.name)))
    return { v: q.v, d: q.d, u: rel(u), t, rel: true };
  const abs = u.offset !== undefined;
  return { v: q.v, d: q.d, u, t, abs, was: !abs && (q.abs || q.was) };
}

function add(a: Q, b: Q, k: number): Q {
  const verb = k > 0 ? 'add @ and #' : 'subtract # from @';
  if (isPct(b) && !isPct(a)) {
    noAbs(a);
    return keep(a, a.v * (1 + k * b.v));
  }
  if (isPlain(a.d) && a.v === 0 && !isPlain(b.d))
    return k > 0 || !b.abs ? keep(b, k * b.v) : mismatch(verb, a, b);
  if (isPlain(b.d) && b.v === 0 && !isPlain(a.d)) return keep(a, a.v);
  match(a, b, verb);
  b = onto(a, b);
  if (b.spin && !a.spin) return keep(b, a.v + k * b.v);
  if ((a.abs || a.was) && (b.abs || b.was))
    return k > 0 ? keep(a, a.v + shift(b)) : diff(a, a.v - b.v);
  if (a.abs) return keep(a, a.v + k * b.v);
  if (b.abs) {
    if (k < 0)
      refuse(
        `Can't subtract an absolute temperature from a difference. Put the ${unitText(b)} value first.`,
      );
    return keep(b, a.v + b.v);
  }
  return keep(isPct(a) ? a : isAngle(b) && !a.u ? b : lead([a, b]), a.v + k * b.v);
}

function unitQ(name: string): Q {
  const u = unitNamed(name)!;
  const s = symbol(name);
  return {
    v: u.factor,
    d: u.dims,
    u: { ...u, name: s },
    t: termsOf(s),
    bare: true,
    spin: spinOf(s),
    arc: arcOf(s),
  };
}
function amount(n: number, q: Q): Q {
  if (q.bare && q.u?.offset !== undefined)
    return { v: n * q.v + q.u.offset, d: q.d, u: q.u, t: q.t, abs: true };
  return keep(q, n * q.v);
}
const settled = (q: Q) => (q.bare ? amount(1, q) : q);

function product(a: Q, b: Q, k: number): Q {
  b = onto(a, b, b.pow ?? 1);
  const d = snap(mixDims(a.d, b.d, k));
  // "6 rev / 2 min" stays in rev/min.
  const kept = (q: Q): Terms =>
    isAngle(q) && kindOf(d)?.name === 'Frequency' ? termsOf(q.u!.name) : q.t;
  const r = combine(k > 0 ? a.v * b.v : a.v / b.v, d, merge(kept(a), kept(b), k));
  if (k < 0 && isPlain(a.d) && !a.spin && b.spin) return period(b, -1, built(r, b, plain(1)));
  return built(r, a, b, k);
}

function call(f: string, args: Node[], xs: Q[]): Q {
  const a = xs[0];
  const nums = (who: string, ys = xs) => ys.map((x) => number(x, who));
  if (f === 'sqrt' || f === 'cbrt') return raise(a, f === 'sqrt' ? 0.5 : 1 / 3);
  if (f === 'pow') return raise(a, number(xs[1], 'An exponent'));
  if (f === 'sign') return plain(Math.sign(a.abs ? shift(a) : a.v));
  if (f === 'atan2') {
    const [y, x] = alike(args, xs, 'compare @ and #');
    return plain(Math.atan2(y.v, x.v), RAD);
  }
  if (has(ROUND, f)) {
    const u = a.u ?? { name: '', factor: 1, dims: a.d };
    const r = apply(f, [inShown(a.v, u), ...nums(f, xs.slice(1))]);
    return keep(a, r * u.factor + (u.offset ?? 0));
  }
  if (has(KEEP, f)) {
    const ys = alike(args, xs, `combine @ and # in ${f === '_r' ? '%' : f}`);
    const l = ys.find((x) => x.spin) ?? lead(ys);
    const r = apply(
      f,
      ys.map((x) => x.v),
    );
    if (f === 'stdev' && isTemp(l)) return diff(l, r);
    if (has('sum hypot mod abs _r', f)) noAbs(l);
    return keep(l, r);
  }
  return plain(apply(f, nums(`${f}()`)), has('asin acos atan', f) ? RAD : null);
}

function evaluate(n: Node, vars: Map<string, Q>): Q {
  const ev = (x: Node) => evaluate(x, vars);
  switch (n.op) {
    case 'num':
      return plain(n.value);
    case 'var': {
      const m = mark(n);
      return m
        ? { ...plain(m.factor, m), bare: true }
        : (vars.get(n.name) ?? refuse(`"${clip(n.name, 30)}" has no value.`));
    }
    case 'unit':
      return unitQ(n.name);
    case 'neg': {
      const a = ev(n.a);
      return a.abs ? keep(a, 2 * a.u!.offset! - a.v) : { ...a, v: -a.v };
    }
    case 'pct':
      return plain(number(ev(n.a), 'A percentage') / 100, PCT);
    case 'not':
      return plain(number(ev(n.a), '"not"') ? 0 : 1);
    case 'and':
    case 'or': {
      const [a, b] = [n.a, n.b].map((x) => number(ev(x), `"${n.op}"`));
      return plain((n.op === 'and' ? a && b : a || b) ? 1 : 0);
    }
    case 'if': {
      const c = number(ev(n.c), 'A condition');
      const xs = alike([n.a, n.b], [ev(n.a), ev(n.b)], 'choose between @ and #');
      return c ? xs[0] : xs[1];
    }
    case 'call':
      return call(n.name, n.args, n.args.map(ev));
    case 'to':
      return convertTo(settled(ev(n.a)), target(n.b, vars));
  }
  let [a, b] = [ev(n.a), ev(n.b)];
  const [pa, pb] = [isPlain(a.d), isPlain(b.d)];
  if ((n.op === '*' || n.op === '/') && !pa && !pb) [a, b] = [relative(n.a, a), relative(n.b, b)];
  switch (n.op) {
    case '+':
    case '-':
      if (n.op === '-' && a.rel) b = relative(n.b, b);
      return add(a, b, n.op === '+' ? 1 : -1);
    case '*': {
      if (pa && pb) {
        const v = a.v * b.v;
        if (isAngle(a) || isAngle(b)) return keep(isAngle(a) ? a : b, onto(a, b).v * a.v);
        if (a.spin || b.spin) return built(plain(v), a, b);
        if (b.bare && isPct(b)) return keep(b, v);
        return isPct(a) && isPct(b) ? keep(a, v) : plain(v);
      }
      if (pa || pb) {
        const [n, q] = pa ? [a, b] : [b, a];
        noAbs(q);
        return n.spin ? product(a, b, 1) : amount(n.v, q);
      }
      noAbs(a);
      noAbs(b);
      return product(a, b, 1);
    }
    case '/':
      noAbs(a);
      if (pb) {
        const r = keep(a, a.v / onto(a, b, b.pow ?? 1).v);
        // An angle over an angle is a plain ratio.
        const turn = (q: Q) => q.spin || isAngle(q);
        if (pa && turn(a) && turn(b)) return plain(r.v);
        return b.spin && !pa ? built(r, a, b, -1) : r;
      }
      noAbs(b);
      return product(isOne(n.a) ? { ...a, bare: true } : a, b, -1);
    case '^':
      return raise(a, number(b, 'An exponent'));
    case '%':
      return call('_r', [n.a, n.b], [a, b]);
  }
  [a, b] = alike([n.a, n.b], [a, b], 'compare @ with #');
  const close = Math.abs(a.v - b.v) <= 1e-12 * Math.max(Math.abs(a.v), Math.abs(b.v));
  const [x, y] = close ? [0, 0] : [a.v, b.v];
  const r = { '<': x < y, '<=': x <= y, '>': x > y, '>=': x >= y, '==': x === y, '!=': x !== y };
  return plain(r[n.op] ? 1 : 0);
}

function unitExpr(n: Node, vars = new Map<string, Q>()): string {
  const ex = (x: Node, group = false) => (group ? `(${unitExpr(x, vars)})` : unitExpr(x, vars));
  if (n.op === 'unit') return symbol(n.name).replace('floz', 'fl oz');
  const m = mark(n);
  if (m) return m.name;
  if (n.op === '^') {
    let k = NaN;
    try {
      k = evaluate(n.b, vars).v;
    } catch {}
    return ex(n.a, n.a.op !== 'unit') + (Number.isFinite(k) ? power(k) : `^(${explain(n.b)})`);
  }
  if (n.op === '*') return `${ex(n.a, n.a.op === '/')}·${ex(n.b, n.b.op === '/')}`;
  if (n.op === '/') return `${ex(n.a)}/${ex(n.b, n.b.op !== '^' && /[·/]/.test(ex(n.b)))}`;
  return explain(n, false);
}

const MUL = '* /';
const SIGN: Record<string, string> = { '*': '×', '/': '÷', '-': '−' };
function explain(n: Node, top = true, vars = new Map<string, Q>()): string {
  const ex = (x: Node, t = true) => explain(x, t, vars);
  if (n.op === 'neg' && n.a.op === '*' && isAmount(n.a))
    return ex({ ...n.a, a: { op: 'neg', a: n.a.a } });
  if (isAmount(n) && n.op === '*') {
    const u = unitExpr(n.b, vars);
    const x = ex(n.a);
    if (u === '$' || u.startsWith('$/')) return x.replace(/^(-?)/, '$1$') + u.slice(1);
    return `${x}${u === '°' ? '' : ' '}${u}`;
  }
  if (isUnitExpr(n)) return unitExpr(n, vars);
  const wrap = (s: string) => (top ? s : `(${s})`);
  const side = (x: Node, same: string) => ex(x, has(same, x.op));
  const list = (xs: Node[]) => xs.map((x) => ex(x)).join(', ');
  switch (n.op) {
    case 'num':
      return String(Number(n.value.toPrecision(10)));
    case 'var':
      return n.name;
    case 'neg':
      return `-${ex(n.a, false)}`;
    case 'not':
      return `not ${ex(n.a, false)}`;
    case 'pct':
      return `${ex(n.a, false)}%`;
    case 'if':
      return `if(${list([n.c, n.a, n.b])})`;
    case 'call':
      return n.name === '_r'
        ? ex({ op: '%', a: n.args[0], b: n.args[1] }, top)
        : `${n.name}(${list(n.args)})`;
    case '*':
    case '/':
      return wrap(`${side(n.a, MUL)} ${SIGN[n.op]} ${ex(n.b, false)}`);
    case '^':
      return wrap(`${isAmount(n.a) ? `(${ex(n.a)})` : ex(n.a, false)}^${ex(n.b, false)}`);
    case 'to':
      return wrap(`${ex(n.a, top || n.a.op === 'to')} → ${target(n.b, vars).name}`);
    default:
      if (!('b' in n)) return '';
      return wrap(`${side(n.a, '+ - * /')} ${SIGN[n.op] ?? n.op} ${side(n.b, MUL)}`);
  }
}

// "100 C to F" can only mean temperatures.
const isLetter = (w: string) => /^[CFK]$/.test(w);
const degrees = (w: string) => (w === 'K' ? w : `°${w}`);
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
function letters(n: Node, out: string[]): boolean {
  if (n.op === 'unit') return isLetter(n.name) && out.push(n.name) > 0;
  if (n.op === 'neg') return letters(n.a, out);
  if (n.op === '*') {
    const [u, k] = n.b.op === 'unit' ? [n.b, n.a] : [n.a, n.b];
    return u.op === 'unit' && unitless(k) && letters(u, out);
  }
  if (n.op === '+' || n.op === '-') return letters(n.a, out) && letters(n.b, out);
  if (n.op !== 'call') return false;
  if (has(ROUND, n.name)) return n.args.slice(1).every(unitless) && letters(n.args[0], out);
  return has('avg mean median min max', n.name) && n.args.every((x) => letters(x, out));
}
const asDegrees = (n: Node): Node =>
  n.op === 'unit' ? { op: 'unit', name: degrees(n.name) } : mapKids(n, asDegrees);
function asConversion(n: Node, to: string, seen: Set<string>): [Node, string] | null {
  const l: string[] = [];
  if (!isLetter(to) || !letters(n, l) || !l.length) return null;
  const cf = [...l, to].filter((w) => w !== 'K');
  if (!cf.length) return null;
  for (const w of cf) seen.add(w);
  return [asDegrees(n), degrees(to)];
}

function nested(n: Node, seen: Set<string>): Node {
  const c = n.op === 'to' && n.b.op === 'unit' ? asConversion(n.a, n.b.name, seen) : null;
  return c
    ? { op: 'to', a: c[0], b: { op: 'unit', name: c[1] } }
    : mapKids(n, (k) => nested(k, seen));
}
export function run(
  src: string,
  vars: Map<string, Q>,
  field: string,
  seen: Set<string>,
  outer = '',
) {
  const names = [...vars.keys()];
  try {
    let ast = nested(tree(scan(normalize(src, names), names), names, field), seen);
    let to = outer.trim();
    const c = asConversion(ast, to, seen);
    if (c) [ast, to] = c;
    let q = settled(evaluate(ast, vars));
    let read = explain(ast, true, vars);
    if (!Number.isFinite(q.v))
      refuse('That has no finite result. Check for division by zero or the root of a negative.');
    if (to) {
      field = 'target';
      const u = readUnit(to, field);
      q = convertTo(q, u);
      read += ` → ${u.name}`;
    }
    const op: string = ast.op;
    return { derived: has('* / ^ call', op) && !isAmount(ast) && !read.includes('→'), q, read, op };
  } catch (err) {
    if (!(err instanceof Refused)) throw err;
    const m = err.message.replace(/ Use .*\.$/, '').replace(/ at position \d+/, '');
    return refuse(clip(m, 400), field);
  }
}
