import { check, defineFormula, f, formatNumber, gcd } from 'formulast';

const term = (label: string, help?: string) =>
  f.optional(f.number({ label, help, min: -1e12, max: 1e12 }));

/** Writes a:b in lowest whole terms when both fit in six decimal places. */
function simplify(a: number, b: number): string {
  for (let k = 1; k <= 1e6; k *= 10) {
    const x = Math.round(a * k);
    const y = Math.round(b * k);
    if (Math.abs(x) > 1e15 || Math.abs(y) > 1e15) break;
    const fits = (v: number, r: number) =>
      Math.abs(v * k - r) <= 1e-9 * Math.max(1e-3, Math.abs(r)) + (r ? 1e-9 : 0);
    if (fits(a, x) && fits(b, y)) {
      const g = gcd(x, y);
      if (!g) break;
      return `${x / g}:${y / g}`;
    }
  }
  return `${formatNumber(a / b)}:1`;
}

export default defineFormula({
  title: 'Ratio and proportion',
  summary: 'Solves for the missing term in A:B = C:D and reduces the ratio to its simplest form.',
  about:
    'Fill in three of the four terms and leave the unknown one blank. This is the rule of three, used for scaling maps, mixing, and pricing. Give only A and B to simplify a single ratio. An optional total is split in the same proportion, which helps when dividing a batch or a sum of money.',
  tags: [
    'ratio',
    'proportion',
    'rule of three',
    'cross multiplication',
    'simplify ratio',
    'scale',
    'split by ratio',
    'how to solve a proportion',
  ],
  equation: 'A ÷ B = C ÷ D, so A × D = B × C\nshare of A = total × A ÷ (A + B)',
  inputs: {
    a: term('A', 'In A : B = C : D, leave one term blank.'),
    b: term('B'),
    c: term('C'),
    d: term('D'),
    total: f.optional(f.number({ label: 'Total to split in this ratio', min: 0, max: 1e12 })),
  },
  outputs: {
    answer: f.number({ label: 'Missing value', help: 'With only A and B given, this is A ÷ B.' }),
    proportion: f.text({ label: 'Proportion' }),
    simplified: f.text({ label: 'Simplest ratio' }),
    decimal: f.number({ label: 'A ÷ B' }),
    shareA: f.optional(f.percent({ label: 'A’s share of the total' })),
    partA: f.optional(f.number({ label: 'A’s part of the total' })),
    partB: f.optional(f.number({ label: 'B’s part of the total' })),
  },
  compute: ({ a, b, c, d, total }) => {
    const v = [a, b, c, d];
    const names = ['A', 'B', 'C', 'D'];
    const missing = v.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0);
    const single = missing.length === 2 && c === null && d === null;
    check(
      single || missing.length === 1,
      'Fill in three of the four terms, or only A and B to simplify one ratio.',
    );
    const n = v.map((x) => x ?? 0);
    let answer: number;
    if (single) {
      check(Math.abs(n[1]) >= 1e-9, 'B cannot be zero.', 'b');
      answer = n[0] / n[1];
    } else {
      const i = missing[0];
      // Terms 0 and 3 multiply together, as do 1 and 2.
      const partner = 3 - i;
      const [p, q] = i === 0 || i === 3 ? [1, 2] : [0, 3];
      check(
        Math.abs(n[partner]) >= 1e-9,
        `${names[partner]} cannot be zero when solving for ${names[i]}.`,
        names[partner].toLowerCase(),
      );
      answer = (n[p] * n[q]) / n[partner];
      n[i] = answer;
    }
    const [A, B, C, D] = n;
    check(
      Math.abs(B) >= 1e-9,
      'B works out to zero, so there is no ratio. Change one of the terms.',
    );
    const divisible = A >= 0 && B > 0;
    check(
      total === null || divisible,
      'Splitting a total needs a ratio with no negative terms.',
      'total',
    );
    const s = divisible ? A / (A + B) : null;
    const show = (x: number) => formatNumber(x);
    return {
      answer,
      proportion: single
        ? `${show(A)} : ${show(B)}`
        : `${show(A)} : ${show(B)} = ${show(C)} : ${show(D)}`,
      simplified: simplify(A, B),
      decimal: A / B,
      shareA: s === null ? null : s * 100,
      partA: total === null || s === null ? null : total * s,
      partB: total === null || s === null ? null : total * (1 - s),
    };
  },
  examples: [
    {
      title: 'Finding the fourth term',
      inputs: { a: 3, b: 4, c: 7.5 },
      outputs: { answer: 10, simplified: '3:4', decimal: 0.75 },
    },
    {
      title: 'Solving for A',
      inputs: { b: 8, c: 15, d: 20 },
      outputs: { answer: 6, simplified: '3:4' },
    },
    { title: 'Solving for C', inputs: { a: 2, b: 5, d: 35 }, outputs: { answer: 14 } },
    {
      title: 'Splitting a mix 1:3',
      inputs: { a: 250, b: 750, total: 60 },
      outputs: { simplified: '1:3', shareA: 25, partA: 15, partB: 45 },
    },
    { title: 'Decimal terms', inputs: { a: 1.5, b: 2.25 }, outputs: { simplified: '2:3' } },
    { title: 'Screen shape', inputs: { a: 1920, b: 1080 }, outputs: { simplified: '16:9' } },
  ],
  refusals: [{ inputs: { a: 0, b: 4, c: 3 }, message: 'cannot be zero' }],
});
