import {
  add,
  babs,
  bgcd,
  charge,
  div,
  factorial,
  fail,
  floorDiv,
  int,
  MAX_DIGITS,
  mod,
  mul,
  neg,
  pow10,
  power,
  type Q,
  q,
  type Rounding,
  roundTo,
  sqrt,
  startWork,
  sub,
} from './rational';

export interface Options {
  rounding: Rounding;
  approx: boolean;
  modSign: boolean;
}
export interface Step {
  op: string;
  value: Q;
}

interface Tok {
  t: 'num' | 'name' | 'op' | 'end';
  s: string;
  at: number;
}

const ALIAS = new Map([
  ['×', '*'],
  ['·', '*'],
  ['÷', '/'],
  ['−', '-'],
  ['–', '-'],
]);

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const num = /(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
  const name = /[A-Za-z_][A-Za-z_0-9]*/y;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    num.lastIndex = i;
    const m = num.exec(src);
    if (m) {
      i += m[0].length;
      if (src[i] === '.' || src[i] === '_')
        fail(
          `Malformed number near "${src.slice(m.index, i + 3)}". Write digits without separators.`,
        );
      if (/^0[xXbBoO]/.test(src.slice(m.index, m.index + 2)))
        fail('Only decimal numbers are supported.');
      out.push({ t: 'num', s: m[0], at: m.index });
      continue;
    }
    name.lastIndex = i;
    const w = name.exec(src);
    if (w) {
      out.push({ t: 'name', s: w[0].toLowerCase(), at: i });
      i += w[0].length;
      continue;
    }
    if (c === '*' && src[i + 1] === '*') {
      out.push({ t: 'op', s: '^', at: i });
      i += 2;
      continue;
    }
    const o = ALIAS.get(c) ?? c;
    if (!'+-*/^%!(),'.includes(o))
      fail(`Unexpected "${String.fromCodePoint(src.codePointAt(i)!)}" at position ${i + 1}.`);
    out.push({ t: 'op', s: o, at: i });
    i++;
  }
  out.push({ t: 'end', s: '', at: src.length });
  return out;
}

function literal(s: string): Q {
  const [mant, exp = '0'] = s.toLowerCase().split('e');
  const e = Number(exp);
  if (Math.abs(e) > MAX_DIGITS) fail('Exponents in scientific notation are limited to ±1000.');
  const [w, f = ''] = mant.split('.');
  const n = BigInt(w + f || '0');
  const k = e - f.length;
  return k >= 0 ? q(n * pow10(k)) : q(n, pow10(-k));
}

type Fn = [number, number, (a: Q[], o: Options) => Q];
const whole = (v: bigint, a: Q): Q => (a.approx ? { n: v, d: 1n, approx: true } : { n: v, d: 1n });
const FNS = new Map<string, Fn>([
  ['abs', [1, 1, ([a]) => ({ ...a, n: babs(a.n) })]],
  ['sqrt', [1, 1, ([a], o) => sqrt(a, o.approx)]],
  ['floor', [1, 1, ([a]) => whole(floorDiv(a.n, a.d), a)]],
  ['ceil', [1, 1, ([a]) => whole(-floorDiv(-a.n, a.d), a)]],
  ['round', [1, 2, ([a, p], o) => roundTo(a, p, o.rounding)]],
  ['mod', [2, 2, ([a, b]) => mod(a, b)]],
  ['factorial', [1, 1, ([a]) => factorial(a)]],
  [
    'gcd',
    [
      2,
      50,
      (a) => {
        const r = a.map((x) => int(x, 'gcd')).reduce(bgcd);
        return whole(r, { n: r, d: 1n, approx: a.some((x) => x.approx) });
      },
    ],
  ],
  [
    'lcm',
    [
      2,
      50,
      (a) => {
        const r = a
          .map((x) => babs(int(x, 'lcm')))
          .reduce((x, y) => (x && y ? mul({ n: x / bgcd(x, y), d: 1n }, { n: y, d: 1n }).n : 0n));
        return whole(r, { n: r, d: 1n, approx: a.some((x) => x.approx) });
      },
    ],
  ],
]);

const show = (a: Q) => {
  const s = a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`;
  return s.length > 40 ? `${s.slice(0, 37)}...` : s;
};

const side = (a: Q) => (a.d === 1n && a.n >= 0n ? show(a) : `(${show(a)})`);

export function evaluate(src: string, o: Options) {
  const toks = tokenize(src);
  if (toks[0].t === 'end') fail('Enter an expression, such as 0.1 + 0.2.');
  let i = 0;
  let depth = 0;
  startWork();
  const steps: Step[] = [];
  const peek = () => toks[i];
  const is = (s: string) => toks[i].t === 'op' && toks[i].s === s;
  const unexpected = (): never => {
    const t = peek();
    if (t.t === 'end') return fail('The expression ends too early.');
    return fail(`Unexpected "${t.s.slice(0, 20)}" at position ${t.at + 1}.`);
  };
  const record = (op: string, value: Q) => {
    charge(value.approx || babs(value.n) > 10n ** 100n || value.d > 10n ** 100n ? 1200 : 20);
    if (steps.length < 100) steps.push({ op, value });
    return value;
  };
  const enter = () => {
    if (++depth > 60) fail('The expression is nested too deeply.');
  };

  const startsValue = () =>
    peek().t === 'num' || (peek().t === 'name' && peek().s !== 'mod') || is('(');

  function atom(): Q {
    const t = peek();
    if (t.t === 'num') {
      i++;
      return literal(t.s);
    }
    if (is('(')) {
      i++;
      const v = sum();
      if (!is(')')) {
        if (peek().t === 'end') fail('A closing parenthesis is missing.');
        afterValue();
      }
      i++;
      return v;
    }
    if (t.t === 'name') {
      const fn = FNS.get(t.s);
      if (!fn)
        return fail(
          `Unknown name "${t.s.slice(0, 20)}". Functions: ${[...FNS.keys()].join(', ')}.`,
        );
      i++;
      if (!is('(')) fail(`Write ${t.s} with parentheses, as in ${t.s}(x).`);
      i++;
      const args: Q[] = [];
      if (!is(')')) {
        args.push(sum());
        while (is(',')) {
          i++;
          args.push(sum());
        }
      }
      if (!is(')')) {
        if (peek().t === 'end') fail('A closing parenthesis is missing.');
        afterValue();
      }
      i++;
      const [lo, hi, f] = fn;
      if (args.length < lo || args.length > hi)
        fail(`${t.s}() takes ${lo === hi ? lo : `${lo} to ${hi}`} argument${hi === 1 ? '' : 's'}.`);
      return record(`${t.s}(${args.map(show).join(', ')})`, f(args, o));
    }
    return unexpected();
  }

  function afterValue(): never {
    if (is(','))
      fail('Unexpected comma. Commas only separate function arguments; write 1000 without one.');
    if (startsValue())
      fail(
        `Missing operator before "${peek().s.slice(0, 20)}" at position ${peek().at + 1}. Use * to multiply.`,
      );
    return unexpected();
  }

  let bare = false;
  function postfix(): Q {
    let v = atom();
    bare = false;
    for (;;) {
      if (is('!')) {
        i++;
        if (is('!'))
          fail('Double factorial is not supported. Write (3!)! to apply factorial twice.');
        v = record(`${side(v)}!`, factorial(v));
        bare = false;
      } else if (is('%') && !o.modSign) {
        i++;
        if (startsValue())
          fail('Here % means percent. For a remainder write "a mod b", or change what % means.');
        v = record(`${side(v)}%`, div(v, { n: 100n, d: 1n }));
        bare = true;
      } else return v;
    }
  }

  function pow(): Q {
    const base = postfix();
    if (!is('^')) return base;
    i++;
    const e = unary();
    bare = false;
    return record(`${side(base)} ^ ${side(e)}`, power(base, e));
  }

  function unary(): Q {
    enter();
    let v: Q;
    if (is('-')) {
      i++;
      v = neg(unary());
    } else if (is('+')) {
      i++;
      v = unary();
    } else v = pow();
    depth--;
    return v;
  }

  function product(): Q {
    let v = unary();
    for (;;) {
      const t = peek();
      const isMod = (t.t === 'name' && t.s === 'mod') || (o.modSign && is('%'));
      if (!isMod && !is('*') && !is('/')) return v;
      i++;
      const r = unary();
      bare = false;
      if (isMod) v = record(`${side(v)} mod ${side(r)}`, mod(v, r));
      else v = record(`${side(v)} ${t.s} ${side(r)}`, t.s === '*' ? mul(v, r) : div(v, r));
    }
  }

  function sum(): Q {
    let v = product();
    const shares = bare;
    while (is('+') || is('-')) {
      const op = toks[i++].s;
      const r = product();
      if (bare && !shares)
        fail(
          'Adding or subtracting a bare percentage is ambiguous. Write 200 * 110% to add 10% to 200, or 200 + (10%) to add 0.1.',
        );
      v = record(`${side(v)} ${op} ${side(r)}`, op === '+' ? add(v, r) : sub(v, r));
    }
    bare = false;
    return v;
  }

  const value = sum();
  if (peek().t !== 'end') afterValue();
  return { value, steps };
}
