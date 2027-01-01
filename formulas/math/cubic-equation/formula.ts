import { check, defineFormula, f } from 'formulast';
import { clean, coefficient, complex, out, quadraticRoots, show } from '../_shared/num';

export default defineFormula({
  title: 'Cubic equation',
  summary: 'Finds all three roots of ax³ + bx² + cx + d = 0, real or complex.',
  about:
    'Every cubic has at least one real root. The other two are either real or a complex pair. The solver shifts the cubic to remove its squared term, applies Cardano’s formula or the trigonometric method, and polishes each real root with Newton steps. It also reports the inflection point and any local maximum and minimum. Nearly repeated roots are the hardest case and may carry fewer correct digits.',
  tags: [
    'cubic formula',
    'cardano',
    'roots',
    'polynomial',
    'depressed cubic',
    'algebra',
    'solve for x',
    'inflection point',
    'how to solve a cubic equation',
  ],
  equation:
    'substitute x = t − b ÷ 3a → t³ + pt + q = 0\np = (3ac − b²) ÷ 3a²\nq = (2b³ − 9abc + 27a²d) ÷ 27a³\nΔ = 18abcd − 4b³d + b²c² − 4ac³ − 27a²d²',
  sources: [
    {
      title:
        'R. W. D. Nickalls, A new approach to solving the cubic: Cardan’s solution revealed, Mathematical Gazette 77 (1993)',
    },
  ],
  inputs: { a: coefficient('a'), b: coefficient('b'), c: coefficient('c'), d: coefficient('d') },
  outputs: {
    solution: f.text({ label: 'Solution' }),
    nature: f.text({ label: 'Kind of roots' }),
    realRoots: f.list({ label: 'Real roots', of: out('Root') }),
    discriminant: out('Discriminant'),
    inflectionX: out('Inflection point x'),
    inflectionY: out('Inflection point y'),
    turning: f.text({ label: 'Turning points' }),
  },
  compute: ({ a, b, c, d }) => {
    check(
      Math.abs(a) >= 1e-9,
      'Use an a with magnitude of at least 1e-9. With a = 0, use the quadratic solver.',
      'a',
    );
    const F = (x: number) => ((a * x + b) * x + c) * x + d;
    const dF = (x: number) => (3 * a * x + 2 * b) * x + c;
    const polish = (x: number) => {
      for (let i = 0; i < 4; i++) {
        const s = dF(x);
        if (s === 0) break;
        const next = x - F(x) / s;
        if (!(Math.abs(F(next)) < Math.abs(F(x)))) break;
        x = next;
      }
      return x;
    };
    const B = b / a;
    const C = c / a;
    const D = d / a;
    const shift = B / 3;
    const pScale = Math.max(Math.abs(C), (B * B) / 3);
    const p = clean(C - (B * B) / 3, pScale);
    const qScale = Math.max(Math.abs(D), Math.abs((B * C) / 3), (2 * Math.abs(B) ** 3) / 27);
    const q = clean((2 * B ** 3) / 27 - (B * C) / 3 + D, qScale);
    const terms = [
      18 * a * b * c * d,
      -4 * b ** 3 * d,
      b * b * c * c,
      -4 * a * c ** 3,
      -27 * a * a * d * d,
    ];
    const discriminant = clean(
      terms.reduce((s, t) => s + t, 0),
      Math.max(...terms.map(Math.abs)),
    );
    const xScale = Math.max(
      Math.abs(shift),
      Math.sqrt(Math.abs(p)),
      Math.cbrt(Math.abs(q)),
      1e-300,
    );
    const tidy = (x: number) => clean(x, xScale);

    const half = q / 2;
    const third = p / 3;
    const disc = clean(half * half + third ** 3, Math.max(half * half, Math.abs(third) ** 3));
    let real: number[];
    let pair: [number, number][] = [];
    let nature: string;
    if (p === 0 && q === 0) {
      real = [tidy(-shift)];
      nature = 'One triple real root';
    } else if (disc === 0) {
      const u = Math.cbrt(half);
      real = [tidy(-2 * u - shift), tidy(u - shift)].sort((m, n) => m - n);
      nature = 'Three real roots, two equal';
    } else if (disc < 0) {
      const r = 2 * Math.sqrt(-third);
      const phi = Math.acos(Math.max(-1, Math.min(1, (3 * q) / (p * r)))) / 3;
      real = [0, 1, 2].map((k) => tidy(polish(r * Math.cos(phi - (2 * Math.PI * k) / 3) - shift)));
      real.sort((m, n) => m - n);
      nature = 'Three distinct real roots';
    } else {
      const u = Math.cbrt(-half - (half < 0 ? -1 : 1) * Math.sqrt(disc));
      const t = u - third / u;
      const x = tidy(polish(t - shift));
      real = [x];
      // Deflate to x² + (B + x)x + (C + (B + x)x).
      const s = B + x;
      const k = Math.abs(x) > xScale * 1e-3 ? -D / x : C + s * x;
      const re = clean(-s / 2, xScale);
      const im = Math.sqrt(Math.max(0, k - (s * s) / 4));
      pair = [
        [re, -im],
        [re, im],
      ];
      nature = 'One real and two complex roots';
    }
    const crit = b * b - 3 * a * c;
    let turning = 'None';
    if (clean(crit, Math.max(b * b, Math.abs(3 * a * c))) > 0) {
      const [[x1], [x2]] = quadraticRoots(3 * a, 2 * b, c);
      const pt = (x: number) => `(${show(x, 6)}, ${show(clean(F(x), qScale * Math.abs(a)), 6)})`;
      turning = a > 0 ? `Max ${pt(x1)}, min ${pt(x2)}` : `Min ${pt(x1)}, max ${pt(x2)}`;
    }
    return {
      solution: `x = ${[...real.map((x) => show(x)), ...pair.map((z) => complex(...z))].join(', ')}`,
      nature,
      realRoots: real,
      discriminant,
      inflectionX: -shift || 0,
      inflectionY: clean(q * a, qScale * Math.abs(a)),
      turning,
    };
  },
  examples: [
    {
      title: 'Three real roots',
      inputs: { a: 1, b: -6, c: 11, d: -6 },
      outputs: { realRoots: [1, 2, 3], discriminant: 4, inflectionX: 2, inflectionY: 0 },
    },
    {
      title: 'One real root',
      inputs: { a: 1, b: 0, c: 0, d: -8 },
      outputs: {
        realRoots: [2],
        solution: 'x = 2, -1 - 1.732050808i, -1 + 1.732050808i',
        discriminant: -1728,
      },
    },
    {
      title: 'A repeated root',
      inputs: { a: 1, b: -3, c: 0, d: 4 },
      outputs: { realRoots: [-1, 2], discriminant: 0, nature: 'Three real roots, two equal' },
    },
    {
      title: 'Triple root',
      inputs: { a: 2, b: -6, c: 6, d: -2 },
      outputs: { realRoots: [1], turning: 'None' },
    },
    {
      title: 'Irrational roots',
      inputs: { a: 2, b: 3, c: -11, d: 4 },
      outputs: { realRoots: [-3.331254431, 0.427776048, 1.403478383], discriminant: 4825 },
    },
    {
      title: 'Negative leading coefficient',
      inputs: { a: -1, b: 2, c: -5, d: 10 },
      outputs: { realRoots: [2], solution: 'x = 2, -2.236067977i, 2.236067977i' },
    },
  ],
});
