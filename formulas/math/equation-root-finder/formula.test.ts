import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const solve = (equation: string, from: number, to: number, more = {}) =>
  run(formula, { equation, from, to, ...more });
const xs = (o: any): number[] => o.roots.map((r: any) => r.x);
const near = (got: number[], want: number[], tol = 1e-9) => {
  expect(got).toHaveLength(want.length);
  for (let i = 0; i < want.length; i++) expect(Math.abs(got[i] - want[i])).toBeLessThan(tol);
};

describe('roots agree with scipy.optimize.brentq', () => {
  it.each([
    ['x exp(x) = 1', 0, 2, [0.567143290409784]],
    ['exp(x) = 3x', 0, 3, [0.6190612867359448, 1.5121345516578426]],
    ['ln(x) + x = 5', 1, 5, [3.6934413589606496]],
    ['1/sqrt(f) = -2 log10(0.001/3.7 + 2.51/(1e5 sqrt(f)))', 0.005, 0.1, [0.022174535944515083]],
  ])('%s', (eq, a, b, want) => near(xs(solve(eq, a, b)), want));
});

it('finds touching roots and close pairs off the sample grid', () => {
  const o = solve('abs(sin(x))', 0.5, 10);
  near(xs(o), [Math.PI, 2 * Math.PI, 3 * Math.PI], 1e-7);
  expect(o.roots.every((r: any) => r.kind === 'touching')).toBe(true);
  near(xs(solve('cos(x) = 1', -7, 7.3)), [-2 * Math.PI, 0, 2 * Math.PI], 1e-7);
  near(xs(solve('1e-12 sin(x)^2', 1, 4)), [Math.PI], 1e-7);
  near(xs(solve('(x-0.3)(x-0.3005) + 0 sin(x)', -5, 5)), [0.3, 0.3005]);
  near(xs(solve('(x-1)(x-1.001)', -5, 5.3)), [1, 1.001]);
});

it('ignores near misses, poles, and jumps', () => {
  for (const eq of [
    '(x-0.3)^2 + 1e-4 + 0 sin(x)',
    'x^2 + 0.001',
    '1/(x-0.123)',
    'sign(x-0.3)',
    'floor(x) - 0.5',
  ])
    expect(solve(eq, -5, 5.3).count).toBe(0);
  expect(solve('1/(x-0.123)', -5, 5).note).toContain('pole or jump');
});

it('finds roots on edges', () => {
  near(xs(solve('sqrt(4 - x^2)', -5, 5.3)), [-2, 2], 1e-7);
  near(xs(solve('x^2 - 4', 2, 9)), [2]);
  near(xs(solve('sin(x)', 0, 1)), [0]);
  near(xs(solve('cbrt(x - 0.3)', -5, 5)), [0.3]);
});

it('handles scale and comparisons inside if()', () => {
  near(xs(solve('sin(x) + 1e6 = 1e6', 1, 4)), [Math.PI], 1e-8);
  near(xs(solve('if(x > 1, x - 3, x + 2)', -5, 5)), [-2, 3]);
  near(xs(solve('x^13 = x', -2, 2.1)), [-1, 0, 1]);
});

it('reports identities and caps long lists', () => {
  expect(solve('x = x', 0, 1).solution).toBe('Equal over a stretch');
  const o = solve('sin(x)', 0, 1000);
  expect(o.count).toBe(50);
  expect(o.note).toContain('Stopped');
});

it('refuses bad input', () => {
  expect(refusal(formula, { equation: 'x = 1 = 2', from: 0, to: 1 })).toContain('single =');
  expect(refusal(formula, { equation: 'x =', from: 0, to: 1 })).toContain('both sides');
  expect(refusal(formula, { equation: 'x = 1', from: 0, to: 2, guess: 5 })).toContain('inside');
  expect(
    refusal(formula, { equation: 'x = a', from: 0, to: 2, constants: '__proto__ = 1' }),
  ).toContain("can't");
  expect(refusal(formula, { equation: 'x = a', from: 0, to: 2, constants: 'a=1; a=2' })).toContain(
    'twice',
  );
});

describe('polynomials are solved exactly', () => {
  const exact = (eq: string, a: number, b: number) => {
    const o = solve(eq, a, b, { samples: 50 });
    expect(o.complete, eq).toBe(true);
    return o;
  };
  const close = (got: number[], want: number[], eq = '') => {
    expect(got, eq).toHaveLength(want.length);
    for (let i = 0; i < want.length; i++)
      expect(Math.abs(got[i] - want[i]), eq).toBeLessThanOrEqual(1e-14 * Math.abs(want[i]));
  };

  it('keeps close roots apart over a wide range', () => {
    expect(xs(exact('x^3 - x', -1e6, 1e6))).toEqual([-1, 0, 1]);
    expect(xs(exact('x^3 - x', -1e12, 1e12))).toEqual([-1, 0, 1]);
    close(xs(exact('(x - 1)(x - 1.000000001)(x + 0.3)', -1e12, 1e12)), [-0.3, 1, 1.000000001]);
  });

  it('handles extreme coefficients', () => {
    close(xs(exact('1e-200 x^2 = 4e-200', -1e12, 1e12)), [-2, 2]);
    close(xs(exact('1e150 (x^2 - 9x)', -10, 10)), [0, 9]);
    close(xs(exact('x^2 - 1e-40', -1e12, 1e12)), [-1e-20, 1e-20]);
    close(xs(exact('1e-11 x^2 - 1e11', -1e12, 1e12)), [-1e11, 1e11]);
    close(xs(exact('(x - 1e-100)(x - 5)', -1e12, 1e12)), [1e-100, 5]);
    expect(exact('x^2 + 1e-30', -1e12, 1e12).count).toBe(0);
  });

  it('counts repeated roots and roots on both edges', () => {
    const o = exact('-3 (x+11)^3 (x-5)^2 (x-6)', -11, 6);
    expect(xs(o)).toEqual([-11, 5, 6]);
    expect(o.roots.map((r: any) => r.kind)).toEqual(['endpoint', 'touching', 'endpoint']);
    expect(xs(exact('x^2 - 0.2x + 0.01', 0.1, 3))).toEqual([0.1]);
    expect(xs(exact('x^4 - 4x^2 + 4', -2, 2))).toEqual([-Math.SQRT2, Math.SQRT2]);
    expect(xs(exact('x/3 = 1/7', 0, 1))).toEqual([3 / 7]);
  });

  it('finds every root of random polynomials', () => {
    let seed = 20270101;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
    const pick = <T>(a: T[]) => a[int(0, a.length - 1)];
    const val = (lo: number, hi: number) =>
      Number(`${pick(['', '-'])}${(1 + 9 * rnd()).toFixed(2)}e${int(lo, hi)}`);
    let skipped = 0;
    for (let t = 0; t < 240; t++) {
      const mode = t % 4;
      const center = val(-2, 5);
      const roots = new Map<number, number>();
      for (let left = int(1, 8); left > 0; ) {
        const r =
          mode === 0
            ? int(-15, 15)
            : mode === 1
              ? val(-6, 6)
              : mode === 2
                ? Number((center * (1 + int(-40, 40) * 1e-5)).toPrecision(10))
                : val(-40, 40);
        if (roots.has(r)) continue;
        const k = rnd() < 0.3 ? Math.min(left, int(2, 4)) : 1;
        roots.set(r, k);
        left -= k;
      }
      const scale = pick(['1', '-3', '1e-120', '2.5e100', '-7e-25', '1/3']);
      const eq = `(${scale})${[...roots]
        .map(([r, k]) => `(x${r < 0 ? '+' : '-'}${Math.abs(r)})${k > 1 ? `^${k}` : ''}`)
        .join('')}`;
      const all = [...roots.keys()].sort((a, b) => a - b);
      let [a, b] = pick([
        [-1e12, 1e12],
        [-1e6, 1e6],
        [-20, 20],
        [0, 1e9],
      ]);
      const [first, last] = [all[0], all[all.length - 1]];
      if (
        t % 3 === 0 &&
        last - first > 1e-3 * (1 + Math.abs(first)) &&
        Math.max(-first, last) <= 1e12
      )
        [a, b] = [first, last];
      const want = all.filter((r) => r >= a && r <= b);
      // Coefficients hundreds of digits long may exceed the work limit.
      const o = mode === 3 ? solve(eq, a, b, { samples: 50 }) : exact(eq, a, b);
      if (!o.complete) {
        skipped++;
        continue;
      }
      close(xs(o), want, eq);
      expect(
        o.roots.map((r: any) => r.kind === 'touching'),
        eq,
      ).toEqual(want.map((r) => roots.get(r)! % 2 === 0));
    }
    expect(skipped).toBeLessThan(12);
  });

  it('finds the roots of random expanded cubics', () => {
    let seed = 99;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    for (let t = 0; t < 60; t++) {
      const [p, q, r] = [0, 1, 2].map((i) => (i - 1) * 20 + Math.floor(rnd() * 15) - 7);
      const k = [1, -2, 1e-30, 3e40, 5e-100][t % 5];
      const c = [-p * q * r, p * q + p * r + q * r, -(p + q + r), 1];
      const eq = `(${k})*((${c[3]})x^3 + (${c[2]})x^2 + (${c[1]})x + (${c[0]}))`;
      close(xs(exact(eq, -1e10, 1e10)), [p, q, r], eq);
    }
  });
});

it('evaluates constants in the chosen angle unit', () => {
  const deg = { angles: 'degrees' };
  near(xs(solve('sin(x)=k', 0, 100, { ...deg, constants: 'k=sin(30)' })), [30], 1e-7);
  near(xs(solve('x = k', 0, 100, { ...deg, constants: 'k = asin(0.5)' })), [30], 1e-7);
  near(xs(solve('x = j', 0, 100, { ...deg, constants: 'k = tan(45); j = 45 k' })), [45], 1e-7);
  near(xs(solve('x = k', 0, 100, { ...deg, constants: 'k = atan2(1, 1), j = 2' })), [45], 1e-7);
  near(xs(solve('x = k', 0, 2, { constants: 'k = max(asin(1), 0)' })), [Math.PI / 2], 1e-9);
  near(xs(solve('x = b', 0, 9, { constants: 'a = max(1, 2), b = min([a], 5) * 2' })), [4]);
  expect(refusal(formula, { equation: 'x', from: 0, to: 1, constants: 'a = (1; b = 2' })).toContain(
    ')',
  );
});
