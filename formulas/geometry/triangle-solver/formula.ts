import { check, defineFormula, degrees, f, radians, refuse } from 'formulast';
import { angle, maybeLength, out, show } from '../_shared/geo';

const maybeAngle = (label: string) =>
  f.optional(f.number({ label, unit: '°', min: 0.001, max: 179.999 }));

/** Angle opposite x, by a half-angle formula that stays accurate for thin triangles. */
function opposite(x: number, y: number, z: number) {
  return (
    2 * Math.atan(Math.sqrt(Math.max(0, ((x - y + z) * (x + y - z)) / ((x + y + z) * (y + z - x)))))
  );
}

function fromSides(s: number[]) {
  const [a, b, c] = s.slice().sort((m, n) => m - n);
  check(
    c - b < a * (1 - 1e-12),
    'These sides can’t form a triangle. Each must be shorter than the other two combined.',
  );
  return s.map((x, i) => opposite(x, s[(i + 1) % 3], s[(i + 2) % 3]));
}

/** Heron's formula in Kahan's stable arrangement. */
function areaOf(s: number[]) {
  const [c, b, a] = s.slice().sort((m, n) => m - n);
  return Math.sqrt(Math.max(0, (a + (b + c)) * (c - (a - b)) * (c + (a - b)) * (a + (b - c)))) / 4;
}

export default defineFormula({
  title: 'Triangle solver',
  summary: 'Finds the missing sides and angles of any triangle from three known values.',
  about:
    'Enter any three values, including at least one side. Side a lies opposite angle A, and likewise for b and c. The solver recognizes the SSS, SAS, ASA, AAS, and SSA cases and applies the laws of sines and cosines. Two sides and an angle that isn’t between them (SSA) can fit two different triangles; the one with the smaller unknown angle is shown in full and the alternative is summarized.',
  tags: [
    'triangle',
    'law of sines',
    'law of cosines',
    'sss',
    'sas',
    'asa',
    'trigonometry',
    'missing angle',
    'area of triangle',
    'how to solve a triangle',
  ],
  equation:
    'a ÷ sin A = b ÷ sin B = c ÷ sin C = 2R\nc² = a² + b² − 2ab cos C\nA + B + C = 180°\narea = √(s(s − a)(s − b)(s − c)), s = (a + b + c)/2',
  sources: [{ title: 'W. Kahan, Miscalculating Area and Angles of a Needle-like Triangle (2014)' }],
  solve: { inputs: ['a', 'b', 'c', 'angleA', 'angleB', 'angleC'], count: 3 },
  inputs: {
    a: maybeLength('Side a'),
    b: maybeLength('Side b'),
    c: maybeLength('Side c'),
    angleA: maybeAngle('Angle A'),
    angleB: maybeAngle('Angle B'),
    angleC: maybeAngle('Angle C'),
  },
  outputs: {
    area: out('Area'),
    sideA: out('Side a'),
    sideB: out('Side b'),
    sideC: out('Side c'),
    degA: angle('Angle A'),
    degB: angle('Angle B'),
    degC: angle('Angle C'),
    perimeter: out('Perimeter'),
    kind: f.text({ label: 'Type' }),
    method: f.text({ label: 'Case' }),
    inradius: out('Inscribed circle radius'),
    circumradius: out('Circumscribed circle radius'),
    alternative: f.optional(f.text({ label: 'Other possible triangle' })),
  },
  compute: (inp) => {
    const S = [inp.a, inp.b, inp.c];
    const G = [inp.angleA, inp.angleB, inp.angleC].map((v) => (v === null ? null : radians(v)));
    const ns = S.filter((v) => v !== null).length;
    const ng = G.filter((v) => v !== null).length;
    if (ng === 3 && ns === 0)
      refuse('Three angles fix the shape but not the size. Replace one angle with a side.');
    check(
      ns + ng === 3,
      `Fill in exactly three values. ${ns + ng} ${ns + ng === 1 ? 'is' : 'are'} filled in.`,
    );
    let s = S.map((v) => v ?? 0);
    let g = G.map((v) => v ?? 0);
    let method: string;
    let alternative: string | null = null;
    if (ns === 3) {
      method = 'SSS (three sides)';
      g = fromSides(s);
    } else if (ng === 2) {
      const k = G.indexOf(null);
      const rest = Math.PI - g[0] - g[1] - g[2];
      check(rest > 1e-10, 'The two angles must add up to less than 180°.');
      g[k] = rest;
      const i = S.findIndex((v) => v !== null);
      method =
        i === k ? 'ASA (two angles and the side between)' : 'AAS (two angles and another side)';
      const d = s[i] / Math.sin(g[i]);
      s = g.map((x) => d * Math.sin(x));
    } else {
      const i = G.findIndex((v) => v !== null);
      const k = S.indexOf(null);
      if (i === k) {
        method = 'SAS (two sides and the angle between)';
        const [x, y] = [s[(i + 1) % 3], s[(i + 2) % 3]];
        s[k] = Math.sqrt((x - y) ** 2 + 4 * x * y * Math.sin(g[i] / 2) ** 2);
        g = fromSides(s);
      } else {
        method = 'SSA (two sides and an angle opposite one)';
        const j = 3 - i - k;
        let sinJ = (s[j] * Math.sin(g[i])) / s[i];
        check(
          sinJ <= 1 + 1e-12,
          'No triangle fits: the side opposite the given angle is too short.',
        );
        if (sinJ > 1 - 1e-12) sinJ = 1;
        const build = (gj: number) => {
          const gg = g.slice();
          gg[j] = gj;
          gg[k] = Math.PI - g[i] - gj;
          const ss = s.slice();
          ss[k] = (s[i] * Math.sin(gg[k])) / Math.sin(g[i]);
          return { gg, ss };
        };
        const gj = Math.asin(sinJ);
        const first = build(gj);
        check(first.gg[k] > 1e-10, 'No triangle fits these sides and that angle.');
        const other = Math.PI - gj;
        if (sinJ < 1 && g[i] + other < Math.PI - 1e-10) {
          const alt = build(other);
          const names = ['a', 'b', 'c'];
          alternative = [0, 1, 2]
            .map((m) => `${names[m]} = ${show(alt.ss[m])}`)
            .concat(
              [0, 1, 2].map((m) => `${names[m].toUpperCase()} = ${show(degrees(alt.gg[m]))}°`),
            )
            .join(', ');
        }
        s = first.ss;
        g = first.gg;
      }
    }
    const area = areaOf(s);
    const perimeter = s[0] + s[1] + s[2];
    const same = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(x, y);
    const eq = [same(s[0], s[1]), same(s[1], s[2]), same(s[0], s[2])].filter(Boolean).length;
    const top = Math.max(...g);
    const byAngle =
      Math.abs(top - Math.PI / 2) < 1e-9 ? 'right' : top > Math.PI / 2 ? 'obtuse' : 'acute';
    const kind = eq === 3 ? 'Equilateral' : `${eq ? 'Isosceles' : 'Scalene'}, ${byAngle}`;
    return {
      area,
      sideA: s[0],
      sideB: s[1],
      sideC: s[2],
      degA: degrees(g[0]),
      degB: degrees(g[1]),
      degC: degrees(g[2]),
      perimeter,
      kind,
      method,
      inradius: (2 * area) / perimeter,
      circumradius: (s[0] * s[1] * s[2]) / (4 * area),
      alternative,
    };
  },
  examples: [
    {
      title: 'Three sides',
      inputs: { a: 7, b: 8, c: 9 },
      outputs: {
        degA: 48.1896851,
        degB: 58.41186449,
        degC: 73.3984504,
        area: 26.83281573,
        inradius: 2.236067977,
        circumradius: 4.695742753,
      },
    },
    {
      title: 'Two sides and the included angle',
      inputs: { b: 5, c: 8, angleA: 60 },
      outputs: { sideA: 7, degB: 38.2132107, area: 17.32050808 },
    },
    {
      title: 'Two angles and the side between',
      inputs: { c: 10, angleA: 50, angleB: 60 },
      outputs: { degC: 70, sideA: 8.152074691, sideB: 9.216049851 },
    },
    {
      title: 'Two angles and another side',
      inputs: { a: 6, angleA: 30, angleB: 45 },
      outputs: { sideB: 8.485281374, degC: 105 },
    },
    {
      title: 'Ambiguous case',
      inputs: { a: 6, b: 8, angleA: 40 },
      outputs: { degB: 58.98696953, sideC: 9.21975356 },
    },
    {
      title: 'Classic right triangle',
      inputs: { a: 3, b: 4, c: 5 },
      outputs: { area: 6, degC: 90, kind: 'Scalene, right', inradius: 1, circumradius: 2.5 },
    },
  ],
  refusals: [
    { inputs: { a: 1, b: 2, c: 3 }, message: 'can’t form' },
    { inputs: { angleA: 60, angleB: 60, angleC: 60 }, message: 'not the size' },
    { inputs: { a: 2, b: 8, angleA: 40 }, message: 'too short' },
  ],
});
