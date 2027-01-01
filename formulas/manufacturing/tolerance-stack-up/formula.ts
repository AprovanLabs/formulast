import { check, defineFormula, f, sum } from 'formulast';
import { normCdf, normSf } from '../_shared/dist';
import { num, pct } from '../_shared/fields';

const v = (label: string) => f.number({ label, decimals: 4 });

export default defineFormula({
  title: 'Tolerance stack-up',
  summary:
    'Adds up a chain of dimensions to find the worst-case and statistical range of a gap or assembly.',
  about:
    'List each dimension along one axis and say whether it opens or closes the gap. The worst-case result assumes every part lands at its limit together, which guarantees fit but is costly to hold. The root sum square (RSS) result assumes independent, centered, normally distributed parts whose tolerances each span the same number of standard deviations, usually three. Unequal tolerances are first shifted to the middle of their range. The modified RSS applies a safety multiplier, 1.5 being a common choice from Bender, to allow for processes that drift off center, capped at the worst case. Enter Minus as the amount below nominal, so −0.1 on a drawing is 0.1 here. A negative entry puts that limit on the other side of nominal: a fit of −0.02/−0.05 is Plus −0.02 and Minus 0.05. Use one unit of length throughout.',
  tags: [
    'tolerance stack up',
    'tolerance analysis',
    'stack up',
    'rss tolerance',
    'worst case tolerance',
    'dimensional chain',
    'gap analysis',
  ],
  equation:
    'mean = Σ direction × (nominal + (plus − minus) ÷ 2)\ntᵢ = (plus + minus) ÷ 2\nworst case = ± Σ tᵢ\nRSS = ± √Σ tᵢ²\nσ of the stack = RSS ÷ k',
  sources: [
    {
      title:
        'Bender, “Benderizing tolerances: a simple practical probability method of handling tolerances for limit-stack-ups,” Graphic Science, 1962',
    },
  ],
  inputs: {
    dims: f.table({
      label: 'Dimensions',
      help: 'Enter Minus as a positive amount below nominal: ±0.1 is 0.1 and 0.1, or leave Minus empty. Use a negative value only for an offset fit, so −0.02/−0.05 is Plus −0.02, Minus 0.05.',
      min: 1,
      max: 100,
      columns: {
        name: f.text({ label: 'Name', maxLength: 60 }),
        nominal: f.number({ label: 'Nominal', min: -1e6, max: 1e6 }),
        plus: f.number({ label: 'Plus', min: -1e5, max: 1e5 }),
        minus: f.optional(f.number({ label: 'Minus', min: -1e5, max: 1e5 })),
        dir: f.choice({
          label: 'Effect',
          default: 'add',
          options: { add: 'Adds', sub: 'Subtracts' },
        }),
      },
    }),
    min: f.optional(f.number({ label: 'Smallest acceptable result', min: -1e8, max: 1e8 })),
    max: f.optional(f.number({ label: 'Largest acceptable result', min: -1e8, max: 1e8 })),
    k: f.number({
      label: 'Standard deviations per tolerance',
      unit: 'σ',
      min: 1,
      max: 6,
      default: 3,
      advanced: true,
    }),
    factor: f.number({
      label: 'RSS safety multiplier',
      min: 1,
      max: 3,
      default: 1.5,
      advanced: true,
    }),
  },
  outputs: {
    mean: v('Mean result'),
    nominal: v('Nominal result'),
    wc: v('Worst-case tolerance ±'),
    wcMin: v('Worst-case minimum'),
    wcMax: v('Worst-case maximum'),
    rss: v('RSS tolerance ±'),
    rssMin: v('RSS minimum'),
    rssMax: v('RSS maximum'),
    modified: v('Modified RSS tolerance ±'),
    outside: f.optional(num('Expected assemblies out of limits', 'ppm', 1)),
    verdict: f.optional(f.text({ label: 'Check' })),
    shares: f.table({
      label: 'Contributions',
      columns: {
        name: f.text({ label: 'Name' }),
        center: v('Midpoint'),
        tol: v('± Tolerance'),
        wcShare: pct('Worst-case share'),
        rssShare: pct('RSS share'),
      },
    }),
  },
  compute: ({ dims, min, max, k, factor }) => {
    check(
      min === null || max === null || max > min,
      'The largest result must exceed the smallest.',
      'max',
    );
    const rows = dims.map((d) => {
      const name = d.name || 'a dimension';
      check(
        d.minus !== null || d.plus >= 0,
        `Enter a positive tolerance for ${name}, or fill in Minus for an offset fit.`,
        'dims',
      );
      const minus = d.minus ?? d.plus;
      check(
        !(d.plus > 0 && minus < 0 && Math.abs(d.plus + minus) < 1e-12),
        `The tolerances for ${name} cancel to zero. Enter Minus as a positive amount, such as ${d.plus}.`,
        'dims',
      );
      check(
        d.plus + minus > 0 || (d.plus === 0 && minus === 0),
        d.plus + minus === 0
          ? `The tolerances for ${name} cancel to zero. For a fixed size, set both to 0.`
          : `The tolerance range for ${name} is upside down. Minus is the amount below nominal.`,
        'dims',
      );
      const s = d.dir === 'add' ? 1 : -1;
      return {
        name: d.name,
        nom: s * d.nominal,
        s,
        center: d.nominal + (d.plus - minus) / 2,
        tol: (d.plus + minus) / 2,
      };
    });
    const mean = sum(rows.map((r) => r.s * r.center));
    const wc = sum(rows.map((r) => r.tol));
    const ss = sum(rows.map((r) => r.tol * r.tol));
    const rss = Math.sqrt(ss);
    const sd = rss / k;
    const limited = min !== null || max !== null;
    const fits = (t: number) =>
      (min === null || mean - t >= min - 1e-12) && (max === null || mean + t <= max + 1e-12);
    let out = 0;
    if (sd > 0)
      out =
        (min === null ? 0 : normCdf((min - mean) / sd)) +
        (max === null ? 0 : normSf((max - mean) / sd));
    else out = fits(0) ? 0 : 1;
    return {
      mean,
      nominal: sum(rows.map((r) => r.nom)),
      wc,
      wcMin: mean - wc,
      wcMax: mean + wc,
      rss,
      rssMin: mean - rss,
      rssMax: mean + rss,
      modified: Math.min(wc, rss * factor),
      outside: limited ? 1e6 * Math.min(1, out) : null,
      verdict: !limited
        ? null
        : fits(wc)
          ? 'Fits even in the worst case'
          : fits(rss)
            ? 'Fits statistically, but not in the worst case'
            : 'Does not fit within the RSS range',
      shares: rows.map((r) => ({
        name: r.name,
        center: r.center,
        tol: r.tol,
        wcShare: wc ? (100 * r.tol) / wc : 0,
        rssShare: ss ? (100 * r.tol * r.tol) / ss : 0,
      })),
    };
  },
  examples: [
    {
      title: 'End play in a housing',
      inputs: {
        dims: [
          { name: 'Housing', nominal: 50, plus: 0.1 },
          { name: 'Gear', nominal: 20, plus: 0.05, dir: 'sub' },
          { name: 'Bearing', nominal: 15, plus: 0.08, dir: 'sub' },
          { name: 'Spacer', nominal: 14.5, plus: 0.05, dir: 'sub' },
        ],
        min: 0.4,
        max: 0.7,
      },
      outputs: {
        nominal: 0.5,
        mean: 0.5,
        wc: 0.28,
        rss: 0.1462873884,
        wcMin: 0.22,
        wcMax: 0.78,
        rssMin: 0.3537126116,
        rssMax: 0.6462873884,
        outside: 20165.79309,
      },
    },
    {
      title: 'One-sided tolerances',
      inputs: {
        dims: [
          { name: 'Frame', nominal: 100, plus: 0.2, minus: 0 },
          { name: 'Block', nominal: 60, plus: 0, minus: 0.1, dir: 'sub' },
          { name: 'Plate', nominal: 39, plus: 0.05, dir: 'sub' },
        ],
        min: 1.05,
      },
      outputs: {
        nominal: 1,
        mean: 1.15,
        wc: 0.2,
        rss: 0.1224744871,
        wcMin: 0.95,
        rssMax: 1.272474487,
        outside: 7152.939218,
      },
    },
    {
      title: 'Offset fit on a shaft',
      inputs: {
        dims: [
          { name: 'Bore', nominal: 25, plus: 0.021, minus: 0 },
          { name: 'Shaft', nominal: 25, plus: -0.02, minus: 0.041, dir: 'sub' },
        ],
      },
      outputs: { mean: 0.041, wc: 0.021, wcMin: 0.02, wcMax: 0.062 },
    },
  ],
  refusals: [
    {
      inputs: {
        dims: [
          { name: 'A', nominal: 50, plus: 0.1, minus: -0.1 },
          { name: 'B', nominal: 49, plus: 0.1, minus: -0.1, dir: 'sub' },
        ],
        min: 0.9,
      },
      message: 'cancel to zero',
    },
    {
      inputs: { dims: [{ name: 'A', nominal: 1, plus: -0.1 }] },
      message: 'positive tolerance',
    },
    {
      inputs: { dims: [{ name: 'A', nominal: 1, plus: -0.5, minus: 0.1 }] },
      message: 'upside down',
    },
  ],
});
