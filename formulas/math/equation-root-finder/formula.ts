import { check, defineFormula, f, plural, refuse } from 'formulast';
import {
  angleInput,
  bound,
  checkRange,
  clip,
  curve,
  findRoots,
  grid,
  LIMIT,
  Meter,
  num,
  paramsInput,
  price,
  type Root,
  readParams,
  scaleOf,
  unknownOf,
} from '../_shared/w2-expressions-numerics';
import { solvePoly } from './poly';

const MOST = 50;
const KINDS = { crossing: 'Crosses zero', touching: 'Touches zero', endpoint: 'At an edge' };

/** Splits at the one `=` outside parentheses. */
function sides(src: string): [string, string] {
  const t = src.trim();
  let depth = 0;
  const at: number[] = [];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0) {
      if ('<>≤≥≠'.includes(c) || (c === '!' && t[i + 1] === '='))
        refuse('This solves equations. Join the two sides with =.', 'equation');
      if (c === '=') {
        at.push(i);
        if (t[i + 1] === '=') i++;
      }
    }
  }
  check(at.length <= 1, 'Use a single = sign.', 'equation');
  if (!at.length) return [t, '0'];
  const left = t.slice(0, at[0]).trim();
  const right = t.slice(at[0]).replace(/^==?/, '').trim();
  check(left && right, 'Write something on both sides of the = sign.', 'equation');
  return [left, right];
}

const lineNames = ['root1', 'root2', 'root3', 'root4', 'root5'] as const;

export default defineFormula({
  title: 'Equation root finder',
  summary: 'Finds every real solution of a one-variable equation inside a range you choose.',
  about:
    'Type an equation such as cos(x) = x, or just an expression that should equal zero. The single unknown is detected for you, so t or rate work as well as x. The solver samples the range, narrows each sign change with Brent’s method, and checks valleys of the difference for roots that only touch zero and for close pairs. Poles and jumps are skipped. For polynomials up to degree 12 the roots are counted and isolated in exact arithmetic, so the list is complete. Numbers in them are read as the decimals typed. For other equations a root hidden between samples can be missed; narrow the range or add samples. An optional starting guess runs a secant search from there.',
  tags: [
    'solve for x',
    'root finding',
    'equation solver',
    'find zeros',
    'brent method',
    'numerical solver',
    'how to solve an equation',
    'what value of x',
    'transcendental equation',
  ],
  equation: 'f(x) = left side − right side\nroot: f(x) = 0\nresidual = |f(x)| at the root',
  sources: [
    { title: 'R. P. Brent, Algorithms for Minimization without Derivatives (1973), chapters 4–5' },
    {
      title: 'G. E. Collins and R. Loos, Real zeros of polynomials, in Computer Algebra (1983)',
    },
    { title: 'J. C. F. Sturm, Mémoire sur la résolution des équations numériques (1835)' },
  ],
  inputs: {
    equation: f.text({
      label: 'Equation',
      maxLength: 300,
      help: 'For example x^3 - 2x = 5. Without an = sign, the expression is set equal to 0.',
    }),
    from: bound('Search from'),
    to: bound('Search to'),
    guess: f.optional(
      f.number({
        label: 'Starting guess',
        min: -LIMIT,
        max: LIMIT,
        help: 'Also search outward from this value, and lead with the root nearest it.',
      }),
    ),
    samples: f.integer({
      label: 'Samples',
      min: 50,
      max: 2000,
      default: 600,
      advanced: true,
      help: 'More samples catch roots that lie close together.',
    }),
    constants: paramsInput(),
    angles: angleInput(),
  },
  outputs: {
    solution: f.text({ label: 'Solution' }),
    root: f.optional(f.number({ label: 'Root' })),
    residual: f.optional(
      f.number({ label: 'Residual', help: 'How far apart the two sides are at this root.' }),
    ),
    method: f.optional(f.text({ label: 'Method' })),
    count: f.integer({ label: 'Roots found' }),
    complete: f.boolean({
      label: 'All roots proven found',
      help: 'Yes when the equation is a polynomial whose roots were fully isolated.',
    }),
    note: f.optional(f.text({ label: 'Note' })),
    roots: f.table({
      label: 'Roots',
      max: MOST + 1,
      columns: {
        x: f.number({ label: 'Root' }),
        residual: f.number({ label: 'Residual' }),
        kind: f.choice({ label: 'Kind', options: KINDS }),
        method: f.text({ label: 'Method' }),
        steps: f.integer({ label: 'Steps' }),
      },
    }),
    variable: f.hidden(f.text({ label: 'Variable' })),
    evaluations: f.hidden(f.integer({ label: 'Evaluations' })),
    curve: f.hidden(
      f.table({
        label: 'Difference between sides',
        max: 300,
        columns: {
          x: f.number({ label: 'x' }),
          gap: f.optional(f.number({ label: 'Left − right' })),
        },
      }),
    ),
    root1: f.hidden(f.optional(f.number({ label: 'Root 1' }))),
    root2: f.hidden(f.optional(f.number({ label: 'Root 2' }))),
    root3: f.hidden(f.optional(f.number({ label: 'Root 3' }))),
    root4: f.hidden(f.optional(f.number({ label: 'Root 4' }))),
    root5: f.hidden(f.optional(f.number({ label: 'Root 5' }))),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'x',
    y: ['gap'],
    scale: 'fit',
    title: 'Difference between the two sides',
    lines: [{ y: 0 }, ...lineNames.map((x) => ({ x }))],
  },
  compute: ({ equation, from, to, guess, samples, constants, angles }) => {
    checkRange(from, to, 'to');
    if (guess !== null)
      check(guess >= from && guess <= to, 'Put the starting guess inside the range.', 'guess');
    const deg = angles === 'degrees';
    const params = readParams(constants, deg);
    const [l, r] = sides(equation);
    const v = unknownOf([l, r], params, 'equation');
    const meter = new Meter(42000);
    const L = curve(l, v, params, meter, 'equation', deg);
    const R = curve(r, v, params, meter, 'equation', deg);
    const fn = (x: number) => L.fn(x) - R.fn(x);
    const cost = price(L) + price(R);
    const span = to - from;

    const n = Math.max(40, Math.min(samples, Math.floor(16000 / cost)));
    const xs = grid(from, to, n);
    const ys = xs.map(fn);
    const finite = ys.filter(Number.isFinite);
    check(finite.length > 0, `The equation has no real value for ${v} in this range.`, 'from');

    const notes: string[] = [];
    let roots: Root[] = [];
    let complete = false;
    let flat = false;

    const poly = solvePoly(L, R, from, to);
    if (poly) {
      complete = true;
      flat = poly.flat;
      for (const e of poly.roots) {
        const fx = fn(e.x);
        roots.push({
          x: e.x,
          fx: Number.isFinite(fx) ? fx : 0,
          kind:
            e.times % 2 === 0 ? 'touching' : e.x === from || e.x === to ? 'endpoint' : 'crossing',
          method: 'Polynomial isolation',
          steps: 0,
          done: true,
        });
      }
    } else {
      const scan = findRoots(fn, xs, ys, {
        most: MOST,
        meter,
        reserve: 1500,
        noise: (x) => Math.max(Math.abs(L.fn(x)), Math.abs(R.fn(x))),
      });
      roots = scan.roots;
      flat = scan.flat;
      if (scan.cut || meter.spent)
        notes.push(
          roots.length >= MOST
            ? `Stopped after ${MOST} roots. Narrow the range to see the rest.`
            : 'The search reached its work limit, so some roots may be missing. Narrow the range.',
        );
      else if (n < samples) notes.push(`Used ${n} samples to keep this long expression fast.`);
      if (scan.breaks.length) {
        const where = scan.breaks
          .slice(0, 4)
          .map((b) => num(b.x, 6))
          .join(', ');
        notes.push(
          `Skipped ${plural(scan.breaks.length, 'sign change')} at a pole or jump (${v} ≈ ${where}${scan.breaks.length > 4 ? ', …' : ''}).`,
        );
      }
      if (finite.length < ys.length)
        notes.push(`The equation is undefined over part of this range.`);
    }
    if (flat)
      notes.push(
        'Both sides match over a whole stretch (or differ by too little to represent), so that stretch has no single root.',
      );

    // Secant search from the guess, falling back to a bracket around it.
    if (guess !== null && !complete) {
      const g = secant(fn, guess, from, to);
      if (g) {
        const near = roots.find((q) => Math.abs(q.x - g.x) <= 1e-7 * span);
        if (near) Object.assign(near, { method: g.method, steps: g.steps });
        else {
          roots.push(g);
          roots.sort((p, q) => p.x - q.x);
        }
      }
    }

    const lead =
      guess === null
        ? roots[0]
        : roots.reduce<Root | undefined>(
            (best, q) => (!best || Math.abs(q.x - guess) < Math.abs(best.x - guess) ? q : best),
            undefined,
          );
    if (!roots.length && !flat && !complete)
      notes.push('No root turned up. Try a wider range or more samples.');

    // Chart data from the samples already taken.
    const scale = scaleOf(ys);
    const wild = finite.some((y) => Math.abs(y) > 20 * scale) && scale > 0;
    const every = Math.ceil(n / 200);
    const chart: { x: number; gap: number | null }[] = [];
    for (let i = 0; i <= n; i += every) {
      const y = ys[i];
      const ok = Number.isFinite(y) && Math.abs(y) < 1e100 && !(wild && Math.abs(y) > 4 * scale);
      chart.push({ x: xs[i], gap: ok ? y : null });
    }
    if (chart[chart.length - 1].x !== to) {
      const y = ys[n];
      chart.push({
        x: to,
        gap: Number.isFinite(y) && Math.abs(y) < (wild ? 4 * scale : 1e100) ? y : null,
      });
    }
    const marks = roots.slice(0, 5).map((q) => q.x);
    const shown = roots.slice(0, 6).map((q) => num(q.x, 8));
    return {
      solution: roots.length
        ? `${v} = ${shown.join(', ')}${roots.length > 6 ? `, … (${roots.length} roots)` : ''}`
        : flat
          ? 'Equal over a stretch'
          : 'No root found',
      root: lead ? lead.x : null,
      residual: lead ? Math.abs(lead.fx) : null,
      method: lead ? lead.method : null,
      count: roots.length,
      complete,
      note: notes.length ? clip(notes.join(' '), 600) : null,
      roots: roots.map((q) => ({
        x: q.x,
        residual: Math.abs(q.fx),
        kind: q.kind,
        method: q.method,
        steps: q.steps,
      })),
      variable: v,
      evaluations: meter.calls,
      curve: chart,
      root1: marks[0] ?? null,
      root2: marks[1] ?? null,
      root3: marks[2] ?? null,
      root4: marks[3] ?? null,
      root5: marks[4] ?? null,
    };
  },
  checks: {
    'Roots lie inside the range, in order': (o, i) =>
      o.roots.every((q, k) => q.x >= i.from && q.x <= i.to && (!k || q.x > o.roots[k - 1].x)),
    'Count matches the table': (o) => o.count === o.roots.length,
    'The leading root is one of the roots': (o) =>
      o.root === null ? o.count === 0 : o.roots.some((q) => q.x === o.root),
    'Residuals are not negative': (o) => o.roots.every((q) => q.residual >= 0),
  },
  probes: [
    { equation: 'sin(x)', from: 0, to: 1000, samples: 2000 },
    { equation: 'abs(sin(x)) + 1e-3', from: 0, to: 300, samples: 2000 },
    { equation: 'cos(x) = 1', from: -100, to: 100, samples: 2000 },
    { equation: 'tan(x)', from: -100, to: 100, samples: 2000 },
    {
      equation:
        'sin(x)+sin(2x)+sin(3x)+sin(5x)+cos(7x)+cos(11x)+exp(-x/100)+atan(x)+sqrt(abs(x)) = 3',
      from: -50,
      to: 50,
      samples: 2000,
      guess: 3,
    },
    {
      equation: '(x-1)*(x-2)*(x-3)*(x-4)*(x-5)*(x-6)*(x-7)*(x-8)*(x-9)*(x-10)*(x-11)*(x-12)',
      from: 0,
      to: 13,
    },
    { equation: 'x^3', from: -1e12, to: 1e12 },
    { equation: 'x^3 - x', from: -1e6, to: 1e6 },
    { equation: '(x-0.1234567)^4 (x+98765.4321)^4 (x-3.3e-7)^3 (x+1e-200)', from: -1e12, to: 1e12 },
  ],
  examples: [
    {
      title: 'Where a sine wave meets a line',
      inputs: { equation: 'sin(x) = x/5', from: -4, to: 4 },
      outputs: {
        count: 3,
        complete: false,
        roots: [{ x: -2.595739079649799 }, { x: 0 }, { x: 2.595739079649799 }],
      },
      tolerance: 1e-10,
    },
    {
      title: 'Dottie number',
      inputs: { equation: 'cos(x) = x', from: -2, to: 2 },
      outputs: { root: 0.7390851332151607, count: 1, method: "Brent's method" },
      tolerance: 1e-10,
    },
    {
      title: 'Wallis’s cubic',
      inputs: { equation: 'x^3 - 2x = 5', from: -10, to: 10 },
      outputs: { root: 2.094551481542327, count: 1, complete: true },
      tolerance: 1e-10,
    },
    {
      title: 'A repeated root that only touches',
      inputs: { equation: '(x - 1)^2 * (x + 2) = 0', from: -5, to: 5 },
      outputs: {
        complete: true,
        roots: [
          { x: -2, kind: 'crossing' },
          { x: 1, kind: 'touching' },
        ],
      },
      tolerance: 1e-8,
    },
    {
      title: 'Touching root of a wave',
      inputs: { equation: '(sin(x) - 0.5)^2', from: 0, to: 1.5 },
      outputs: { count: 1, roots: [{ x: 0.5235987755982988, kind: 'touching' }] },
      tolerance: 1e-7,
    },
    {
      title: 'Time a thrown ball is 15 m up',
      inputs: {
        equation: 'v*t - g*t^2/2 = 15',
        from: 0,
        to: 5,
        constants: 'v = 20; g = 9.81',
        guess: 3,
      },
      outputs: {
        root: 3.0867533669704277,
        roots: [{ x: 0.9907186004097962 }, { x: 3.0867533669704277 }],
      },
      tolerance: 1e-10,
    },
    {
      title: 'Kepler’s equation from a guess',
      inputs: { equation: 'E - 0.5 sin(E) = 1', from: 0, to: 3, guess: 1.2 },
      outputs: { root: 1.4987011335178484, method: 'Secant method' },
      tolerance: 1e-10,
    },
    {
      title: 'Tangent, skipping its asymptotes',
      inputs: { equation: 'tan(x) = 0', from: -4, to: 4.5 },
      outputs: { roots: [{ x: -Math.PI }, { x: 0 }, { x: Math.PI }] },
      tolerance: 1e-10,
    },
    {
      title: 'Angles in degrees',
      inputs: { equation: 'sin(a) = 0.5', from: 0, to: 100, angles: 'degrees' },
      outputs: { root: 30, count: 1 },
      tolerance: 1e-9,
    },
  ],
  refusals: [
    { inputs: { equation: 'x < 3', from: 0, to: 5 }, message: 'Join the two sides with =' },
    { inputs: { equation: 'x + y = 3', from: 0, to: 5 }, message: 'Only one variable' },
    { inputs: { equation: 'x = 3', from: 5, to: 0 }, message: 'above its start' },
    { inputs: { equation: 'ln(x) = 1', from: -5, to: -1 }, message: 'no real value' },
  ],
});

/** Secant iteration from a guess, kept inside the range. */
function secant(fn: (x: number) => number, g: number, lo: number, hi: number): Root | null {
  const span = hi - lo;
  let a = g;
  let fa = fn(a);
  if (!Number.isFinite(fa)) return null;
  if (fa === 0)
    return { x: a, fx: 0, kind: 'crossing', method: 'Exact guess', steps: 0, done: true };
  let b = g + 1e-4 * span <= hi ? g + 1e-4 * span : g - 1e-4 * span;
  let fb = fn(b);
  for (let k = 1; k <= 60; k++) {
    if (!Number.isFinite(fb) || fb === fa) return null;
    const c = b - (fb * (b - a)) / (fb - fa);
    if (!(c >= lo && c <= hi)) return null;
    const fc = fn(c);
    if (!Number.isFinite(fc)) return null;
    if (fc === 0 || Math.abs(c - b) <= 1e-13 * span + 4 * Number.EPSILON * Math.abs(c)) {
      const [x, fx] = Math.abs(fc) <= Math.abs(fb) ? [c, fc] : [b, fb];
      // Confirm it is a root and not a jump.
      const d = 1e-6 * span;
      const [l, r] = [fn(x - d), fn(x + d)];
      if (!(Math.abs(fx) <= 1e-3 * Math.max(Math.abs(l), Math.abs(r)) || fx === 0)) return null;
      const kind = l < 0 !== r < 0 ? 'crossing' : 'touching';
      return { x, fx, kind, method: 'Secant method', steps: k, done: true };
    }
    [a, fa, b, fb] = [b, fb, c, fc];
  }
  return null;
}
