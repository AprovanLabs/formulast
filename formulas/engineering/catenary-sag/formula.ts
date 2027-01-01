import { check, defineFormula, degrees, f, solve, steps } from 'formulast';
import { G, STRUCTURAL_CAUTION } from '../_shared/common';
import { maybe, need, num, only, opt, out, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Cable sag and tension',
  summary: 'Finds the tension, sag, and length of a cable hanging between two level supports.',
  about:
    'A flexible cable hanging under its own weight takes the shape of a catenary. Halving the sag roughly doubles the tension, so a nearly straight cable carries very high loads. Give the sag at midspan to find tension, or the tension to find sag. The supports are at the same height and the load is spread evenly along the cable. Stretch, temperature change, wind, and point loads are left out; add the weight of ice to the mass per meter for a rough allowance.',
  tags: [
    'catenary',
    'cable sag',
    'cable tension',
    'sag tension',
    'overhead line',
    'span wire',
    'structural',
    'how much tension in a cable',
  ],
  equation:
    'y = a (cosh(x/a) − 1), a = H ÷ w\nsag d = a (cosh(S/2a) − 1)\nlength = 2a sinh(S/2a)\nT max = H + w d\nshallow approximation: H ≈ w S² ÷ 8d',
  sources: [{ title: 'Irvine, Cable Structures (MIT Press, 1981)' }],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    span: num('Span between supports', 'm', 0.1, 1e4),
    mass: num('Cable mass per meter', 'kg/m', 0.0001, 1e4),
    goal: f.choice({
      label: 'Known',
      options: { sag: 'Sag at midspan', tension: 'Tension at the supports' },
      default: 'sag',
    }),
    sag: only({ goal: 'sag' }, 'Sag at midspan', 'm', 0.0001, 1e4),
    tension: only({ goal: 'tension' }, 'Tension at the supports', 'kN', 1e-5, 1e7),
    strength: opt('Breaking strength', 'kN', 1e-4, 1e7, {
      advanced: true,
      help: 'Optional. Adds the safety factor.',
    }),
  },
  headline: { goal: { tension: 'drop' } },
  outputs: {
    peak: out('Tension at supports', 'kN'),
    drop: out('Sag at midspan', 'm'),
    horizontal: out('Horizontal tension', 'kN'),
    vertical: out('Vertical load on each support', 'kN'),
    length: out('Cable length', 'm', { decimals: 3 }),
    slack: out('Length beyond span', 'm', { decimals: 3 }),
    ratio: pct('Sag to span', 2),
    angle: out('Slope at supports', '°', { decimals: 2 }),
    safety: maybe('Safety factor', '', { decimals: 2 }),
    profile: f.table({
      label: 'Cable profile',
      columns: {
        x: out('Distance from support', 'm', { decimals: 2 }),
        y: out('Height below supports', 'm', { decimals: 3 }),
      },
    }),
  },
  chart: { type: 'line', table: 'profile', x: 'x', y: ['y'], title: 'Cable profile' },
  compute: ({ span, mass, goal, sag, tension, strength }) => {
    const w = (mass * G) / 1000;
    const h = span / 2;
    // u = h/a; (cosh u − 1) written stably.
    const rise = (u: number) => 2 * Math.sinh(u / 2) ** 2;
    const sagOf = (u: number) => (h / u) * rise(u);
    let u: number | null;
    if (goal === 'sag') {
      const d = need(sag, 'sag', 'the sag');
      check(
        d >= span * 1e-5 && d <= span * 5,
        'Keep the sag between 0.001% and 500% of the span.',
        'sag',
      );
      u = solve((x) => sagOf(x) - d, 1e-6, 20);
    } else {
      const t = need(tension, 'tension', 'the tension');
      const tOf = (x: number) => ((w * h) / x) * Math.cosh(x);
      // Support tension is least where u tanh u = 1.
      const least = 1.199678640257734;
      check(
        t > tOf(least),
        `No catenary on this span has so little tension. The least possible is ${(tOf(least)).toPrecision(4)} kN.`,
        'tension',
      );
      u = solve((x) => tOf(x) - t, 1e-8, least);
      check(u !== null, 'That tension is too high for this span and weight.', 'tension');
    }
    check(u !== null, 'No catenary fits these values.');
    const a = h / u;
    const d = sagOf(u);
    const H = w * a;
    const half = a * Math.sinh(u);
    const peak = H * Math.cosh(u);
    return {
      peak,
      drop: d,
      horizontal: H,
      vertical: w * half,
      length: 2 * half,
      slack: 2 * half - span,
      ratio: (100 * d) / span,
      angle: degrees(Math.atan(Math.sinh(u))),
      safety: strength === null ? null : strength / peak,
      profile: steps(0, span, 41).map((x) => ({ x, y: a * rise((x - h) / a) - d })),
    };
  },
  examples: [
    {
      title: '100 m span with 5 m sag',
      inputs: { span: 100, mass: 1.5, sag: 5 },
      outputs: { horizontal: 3.68968732, peak: 3.76323719, length: 100.663585 },
    },
    {
      title: 'Sag from a known tension',
      inputs: { span: 60, mass: 0.8, goal: 'tension', tension: 4, strength: 20 },
      outputs: { drop: 0.884388094, peak: 4, safety: 5 },
    },
    {
      title: 'Deep catenary',
      inputs: { span: 20, mass: 3, sag: 10 },
      outputs: { horizontal: 0.182038655, length: 29.916674, angle: 67.5273173 },
    },
  ],
  refusals: [
    { inputs: { span: 100, mass: 2, goal: 'tension', tension: 0.5 }, message: 'least possible' },
  ],
});
