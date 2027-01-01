import { check, defineFormula, f } from 'formulast';
import { factorText, factorZ, productText } from '../_shared/factoring';
import { abs } from '../_shared/num';
import {
  deg,
  div,
  divP,
  divZ,
  gcdZ,
  mul,
  mulP,
  mulZ,
  type P,
  polyField,
  polyText,
  primitive,
  type Q,
  readPoly,
  sub,
  terms,
  toP,
  trimP,
  wrap,
  type Z,
  ZERO,
} from '../_shared/polynomial';

/** Solves a square system exactly. */
function solveQ(m: Q[][]): Q[] {
  const n = m.length;
  for (let c = 0; c < n; c++) {
    let r = c;
    while (m[r][c].n === 0n) r++;
    [m[c], m[r]] = [m[r], m[c]];
    const piv = m[c][c];
    for (let j = c; j <= n; j++) m[c][j] = div(m[c][j], piv);
    for (let i = 0; i < n; i++) {
      const k = m[i][c];
      if (i === c || k.n === 0n) continue;
      for (let j = c; j <= n; j++) if (m[c][j].n !== 0n) m[i][j] = sub(m[i][j], mul(k, m[c][j]));
    }
  }
  return m.map((r) => r[n]);
}

const frac = (num: P, den: string) => {
  const t = wrap(num);
  return `${terms(num) === 1 && num[num.length - 1].d !== 1n && num.length === 1 ? `(${t})` : t}/${den}`;
};

export default defineFormula({
  title: 'Partial fractions',
  summary:
    'Splits a ratio of two polynomials into a sum of simpler fractions with exact coefficients.',
  about:
    'Partial fraction decomposition is the usual first step before integrating a rational function or inverting a Laplace transform. Enter the numerator and denominator as coefficients from the highest power down. Shared factors are cancelled and any whole polynomial part is divided out. The denominator is then factored over the integers. Each linear factor gets a constant on top, each repeated factor gets one term per power, and each irreducible quadratic or higher factor gets a numerator one degree lower. All coefficients are exact fractions. The denominator may go up to degree 8.',
  tags: [
    'partial fractions',
    'partial fraction decomposition',
    'rational function',
    'integration',
    'inverse laplace',
    'repeated roots',
    'heaviside cover up',
    'calculus',
    'how to decompose fractions',
  ],
  equation:
    'N(x) ÷ D(x) = Q(x) + Σ Aᵢⱼ(x) ÷ gᵢ(x)ʲ\nfor each factor gᵢ repeated mᵢ times and j = 1…mᵢ, with deg Aᵢⱼ < deg gᵢ',
  sources: [
    {
      title: 'OpenStax Calculus Volume 2, 3.4 Partial Fractions',
      url: 'https://openstax.org/books/calculus-volume-2/pages/3-4-partial-fractions',
    },
  ],
  inputs: {
    numerator: polyField('Numerator coefficients', 12),
    denominator: polyField('Denominator coefficients', 8),
  },
  outputs: {
    decomposition: f.text({ label: 'Decomposition' }),
    original: f.text({ label: 'Original fraction' }),
    whole: f.optional(f.text({ label: 'Polynomial part' })),
    cancelled: f.optional(f.text({ label: 'Cancelled factor' })),
    factored: f.text({
      label: 'Factored denominator',
      help: 'After any shared factor is cancelled.',
    }),
    parts: f.table({
      label: 'Terms',
      columns: { top: f.text({ label: 'Numerator' }), bottom: f.text({ label: 'Denominator' }) },
    }),
  },
  compute: ({ numerator, denominator }) => {
    const N = readPoly(numerator, 'numerator', 12);
    const D = readPoly(denominator, 'denominator', 8);
    check(deg(D) >= 1, 'The denominator needs degree 1 or more.', 'denominator');
    const [whole, rem] = divP(N, D);
    const { c, z } = primitive(D);
    check(
      z.every((v) => abs(v) <= 1000000n),
      'After clearing fractions and common factors, keep each denominator coefficient within ±1,000,000.',
      'denominator',
    );
    const original = `${wrap(N)}/${wrap(D)}`;
    const pieces: { text: string; minus: boolean }[] = [];
    if (whole.length) {
      const t = polyText(whole);
      pieces.push({ text: t.startsWith('-') ? t.slice(1) : t, minus: t.startsWith('-') });
    }
    if (!rem.length)
      return {
        decomposition: polyText(whole),
        original,
        whole: polyText(whole),
        cancelled: null,
        factored: productText(c, factorZ(z)),
        parts: [],
      };

    const g = gcdZ(primitive(rem).z, z);
    const den = divZ(z, g)!;
    let top = divP(rem, toP(g))[0].map((v) => div(v, c));
    top = trimP(top);
    const fs = factorZ(den);
    const basis: { den: string; at: number; size: number }[] = [];
    const cols: Z[] = [];
    for (const { z: h, m } of fs) {
      let pw: Z = [1n];
      for (let j = 1; j <= m; j++) {
        pw = mulZ(pw, h);
        const other = divZ(den, pw)!;
        const d = factorText({ z: h, m: j });
        basis.push({ den: d, at: cols.length, size: deg(h) });
        for (let i = 0; i < deg(h); i++) cols.push([...new Array<bigint>(i).fill(0n), ...other]);
      }
    }
    const n = deg(den);
    const sol = solveQ(
      Array.from({ length: n }, (_, r) => [
        ...cols.map((col) => ({ n: col[r] ?? 0n, d: 1n })),
        top[r] ?? ZERO,
      ]),
    );
    const parts: { top: string; bottom: string }[] = [];
    for (const b of basis) {
      const num = trimP(sol.slice(b.at, b.at + b.size));
      if (!num.length) continue;
      parts.push({ top: polyText(num), bottom: b.den.replace(/^\((.*)\)$/, '$1') });
      const minus = terms(num) === 1 && num[num.length - 1].n < 0n;
      const shown = minus ? mulP(num, [{ n: -1n, d: 1n }]) : num;
      pieces.push({ text: frac(shown, b.den), minus });
    }
    const decomposition = pieces
      .map((p, i) => (i === 0 ? (p.minus ? '-' : '') : p.minus ? ' - ' : ' + ') + p.text)
      .join('');
    return {
      decomposition,
      original,
      whole: whole.length ? polyText(whole) : null,
      cancelled: deg(g) > 0 ? polyText(toP(g)) : null,
      factored: productText(c, fs),
      parts,
    };
  },
  examples: [
    {
      title: 'Two distinct linear factors',
      inputs: { numerator: '5, 1', denominator: '1, 1, -2' },
      outputs: { decomposition: '2/(x - 1) + 3/(x + 2)' },
    },
    {
      title: 'Repeated factor',
      inputs: { numerator: '1, 3', denominator: '1, 2, 1' },
      outputs: { decomposition: '1/(x + 1) + 2/(x + 1)²' },
    },
    {
      title: 'Irreducible quadratic',
      inputs: { numerator: '2, 1, 1', denominator: '1, 0, 1, 0' },
      outputs: { decomposition: '1/x + (x + 1)/(x² + 1)' },
    },
    {
      title: 'Improper fraction',
      inputs: { numerator: '1, 0, 0, 1', denominator: '1, 0, -1' },
      outputs: { whole: 'x', decomposition: 'x + 1/(x - 1)' },
    },
    {
      title: 'Negative term',
      inputs: { numerator: '1', denominator: '1, 1, 0' },
      outputs: { decomposition: '1/x - 1/(x + 1)' },
    },
    {
      title: 'Fractional coefficients',
      inputs: { numerator: '1', denominator: '1, 0, -4' },
      outputs: { decomposition: '(1/4)/(x - 2) - (1/4)/(x + 2)' },
    },
    {
      title: 'Shared factor cancelled',
      inputs: { numerator: '1, 1', denominator: '1, 0, -1' },
      outputs: { cancelled: 'x + 1', decomposition: '1/(x - 1)' },
    },
  ],
  refusals: [{ inputs: { numerator: '1, 2', denominator: '3' }, message: 'degree 1' }],
});
