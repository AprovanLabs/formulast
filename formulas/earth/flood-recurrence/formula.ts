import { check, defineFormula, f, steps } from 'formulast';

const risk = (p: number, n: number) => -Math.expm1(n * Math.log1p(-p));

export default defineFormula({
  title: 'Flood recurrence',
  summary:
    'Finds the chance that a flood of a given return period happens at least once over a span of years.',
  about:
    'A 100-year flood is one with a 1% chance of being equaled or exceeded in any year. Over a 30-year mortgage that adds up to about a 26% chance. The same arithmetic applies to storms, rainfall, and other events rated by return period. It assumes each year is independent and that the odds stay constant. Development upstream and a changing climate can raise the real risk over time.',
  tags: [
    'flood recurrence',
    '100-year flood',
    'return period',
    'recurrence interval',
    'annual exceedance probability',
    'flood risk',
    'chance of flooding',
    'design life risk',
  ],
  equation: 'p = 1 ÷ T\nR = 1 − (1 − p)ⁿ\nT needed = 1 ÷ (1 − (1 − R)^(1/n))',
  sources: [
    {
      title: 'USGS Water Science School, Floods and Recurrence Intervals',
      url: 'https://www.usgs.gov/water-science-school/science/floods-and-recurrence-intervals',
    },
  ],
  caution:
    'A statistical estimate. For decisions about a specific property, check official flood maps and local floodplain managers.',
  inputs: {
    basis: f.choice({
      label: 'Flood size given as',
      default: 'period',
      options: { period: 'Return period', chance: 'Annual chance' },
    }),
    period: f.number({
      label: 'Return period',
      unit: 'years',
      min: 1.01,
      max: 1e6,
      default: 100,
      when: { basis: 'period' },
    }),
    annual: f.percent({
      label: 'Annual chance',
      min: 0.0001,
      max: 99,
      default: 1,
      when: { basis: 'chance' },
    }),
    years: f.number({ label: 'Time span', unit: 'years', min: 1, max: 10000 }),
    target: f.percent({
      label: 'Acceptable risk over the span',
      min: 0.01,
      max: 99.9,
      default: 10,
      advanced: true,
      help: 'Used to find the return period a design would need.',
    }),
  },
  outputs: {
    risk: f.percent({ label: 'Chance of at least one', decimals: 1 }),
    odds: f.text({ label: 'As odds' }),
    yearly: f.percent({ label: 'Chance in any one year' }),
    interval: f.number({ label: 'Return period', unit: 'years' }),
    expected: f.number({ label: 'Expected number of events', decimals: 2 }),
    several: f.optional(f.percent({ label: 'Chance of two or more', decimals: 1 })),
    halfway: f.number({ label: 'Years until the chance reaches 50%', unit: 'years', decimals: 1 }),
    design: f.number({
      label: 'Return period for the acceptable risk',
      unit: 'years',
      decimals: 0,
    }),
    curve: f.table({
      label: 'Risk over time',
      columns: {
        years: f.number({ label: 'Years', decimals: 0 }),
        risk: f.percent({ label: 'Chance of at least one', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'years',
    y: ['risk'],
    title: 'Chance of at least one flood',
  },
  compute: (i) => {
    const p = i.basis === 'period' ? 1 / i.period : i.annual / 100;
    check(p > 0 && p < 1, 'The annual chance must be between 0 and 100%.');
    const n = i.years;
    const r = risk(p, n);
    const one = n * p * Math.exp((n - 1) * Math.log1p(-p));
    const end = Math.max(10, Math.ceil(n * 2));
    return {
      risk: r * 100,
      odds:
        r > 0.995
          ? 'Nearly certain'
          : `About 1 in ${1 / r < 10 ? (1 / r).toFixed(1) : Math.round(1 / r)}`,
      yearly: p * 100,
      interval: 1 / p,
      expected: n * p,
      several: Number.isInteger(n) ? Math.max(0, (r - one) * 100) : null,
      halfway: Math.log(0.5) / Math.log1p(-p),
      design: 1 / -Math.expm1(Math.log1p(-i.target / 100) / n),
      curve: steps(0, end, 41).map((y) => ({ years: y, risk: risk(p, y) * 100 })),
    };
  },
  examples: [
    {
      title: '100-year flood over a 30-year mortgage',
      inputs: { years: 30 },
      outputs: { risk: 26.0299627, several: 3.61479983, design: 285.23694 },
    },
    {
      title: '500-year flood over 50 years',
      inputs: { basis: 'chance', annual: 0.2, years: 50 },
      outputs: { risk: 9.5253182, interval: 500 },
    },
    {
      title: '10-year storm over 10 years',
      inputs: { period: 10, years: 10 },
      outputs: { risk: 65.132156, several: 26.3901071 },
    },
  ],
});
