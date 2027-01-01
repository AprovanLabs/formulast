import { check, clamp, defineFormula, f } from 'formulast';

const temp = { unit: '°C', follows: { scale: { f: { unit: '°F' } } } };
const dd = { unit: '°C-days', follows: { scale: { f: { unit: '°F-days' } } } };
const blank = (c: number, fahr: number) => ({
  unit: '°C',
  help: `Leave blank for ${c} °C.`,
  follows: { scale: { f: { unit: '°F', help: `Leave blank for ${fahr} °F.` } } },
});

export default defineFormula({
  title: 'Growing degree days',
  summary:
    'Adds up growing degree days from daily high and low temperatures to track crop development.',
  about:
    'Growing degree days measure the warmth a crop has received, which predicts growth stages better than the calendar. Each day contributes the amount by which its average temperature exceeds a base, commonly 10 °C (50 °F) for warm-season crops and 5 °C for cool-season ones. The simple method floors each day at zero. The modified method, standard for corn at 50/86 °F, first holds both temperatures between the base and an upper cutoff. Use the same method and scale as the source of your target, since Fahrenheit degree days are 1.8 times Celsius ones.',
  tags: [
    'gdd',
    'gdu',
    'heat units',
    'degree days',
    'crop maturity',
    'phenology',
    'corn',
    'agriculture',
    'garden',
    'how many degree days',
  ],
  equation:
    'simple: GDD = max((high + low) ÷ 2 − base, 0)\nmodified: hold high and low between base and cutoff, then GDD = (high + low) ÷ 2 − base\n°F GDD = °C GDD × 1.8',
  sources: [
    {
      title:
        'McMaster & Wilhelm (1997), Growing degree-days: one equation, two interpretations, Agricultural and Forest Meteorology 87',
      url: 'https://doi.org/10.1016/S0168-1923(97)00027-0',
    },
    {
      title: 'North Dakota Agricultural Weather Network, Corn Growing Degree Days',
    },
  ],
  chart: {
    type: 'line',
    table: 'daily',
    x: 'day',
    y: ['cumulative'],
    title: 'Accumulated degree days',
  },
  inputs: {
    scale: f.choice({
      label: 'Temperature scale',
      default: 'c',
      options: { c: 'Celsius', f: 'Fahrenheit' },
    }),
    days: f.table({
      label: 'Daily temperatures',
      min: 1,
      max: 366,
      columns: {
        high: f.number({ label: 'High', ...temp, min: -80, max: 140 }),
        low: f.number({ label: 'Low', ...temp, min: -80, max: 140 }),
      },
    }),
    method: f.choice({
      label: 'Method',
      default: 'simple',
      options: { simple: 'Simple average', modified: 'Modified (clamped temperatures)' },
    }),
    base: f.optional(
      f.number({
        label: 'Base temperature',
        min: -20,
        max: 100,
        ...blank(10, 50),
      }),
    ),
    cutoff: f.optional(
      f.number({
        label: 'Upper cutoff',
        min: -20,
        max: 140,
        ...blank(30, 86),
        when: { method: 'modified' },
      }),
    ),
    previous: f.number({
      label: 'Degree days already accumulated',
      ...dd,
      min: 0,
      max: 50000,
      default: 0,
      advanced: true,
    }),
    target: f.optional(
      f.number({
        label: 'Target degree days',
        ...dd,
        min: 1,
        max: 50000,
        help: 'Optional, for a growth stage or maturity.',
      }),
    ),
  },
  outputs: {
    total: f.number({ label: 'Total growing degree days', ...dd, decimals: 1 }),
    added: f.number({ label: 'Added over these days', ...dd, decimals: 1 }),
    perDay: f.number({ label: 'Average per day', ...dd, decimals: 1 }),
    remaining: f.optional(f.number({ label: 'Still needed', ...dd, decimals: 1 })),
    progress: f.optional(f.percent({ label: 'Progress to target', decimals: 0 })),
    daysToGo: f.optional(f.integer({ label: 'Days to go at this rate' })),
    daily: f.table({
      label: 'Daily values',
      max: 366,
      columns: {
        day: f.integer({ label: 'Day' }),
        gdd: f.number({ label: 'Degree days', ...dd, decimals: 1 }),
        cumulative: f.number({ label: 'Total', ...dd, decimals: 1 }),
      },
    }),
  },
  compute: ({ scale, days, method, base, cutoff, previous, target }) => {
    const b = base ?? (scale === 'c' ? 10 : 50);
    const u = cutoff ?? (scale === 'c' ? 30 : 86);
    check(
      method === 'simple' || u > b,
      'The upper cutoff must be above the base temperature.',
      'cutoff',
    );
    let total = previous;
    const daily = days.map(({ high, low }, i) => {
      check(high >= low, `Day ${i + 1}: the high is below the low.`, 'days');
      const gdd =
        method === 'simple'
          ? Math.max((high + low) / 2 - b, 0)
          : (clamp(high, b, u) + clamp(low, b, u)) / 2 - b;
      total += gdd;
      return { day: i + 1, gdd, cumulative: total };
    });
    const added = total - previous;
    const perDay = added / days.length;
    const remaining = target === null ? null : Math.max(target - total, 0);
    return {
      total,
      added,
      perDay,
      remaining,
      progress: target === null ? null : (total / target) * 100,
      daysToGo:
        remaining === null
          ? null
          : remaining === 0
            ? 0
            : perDay > 0
              ? Math.ceil(remaining / perDay - 1e-9)
              : null,
      daily,
    };
  },
  examples: [
    {
      title: 'A week in early summer',
      inputs: {
        days: [
          [23, 12],
          [25, 13],
          [27, 15],
          [22, 14],
          [19, 9],
          [24, 12],
          [26, 16],
        ].map(([high, low]) => ({ high, low })),
        previous: 400,
        target: 1200,
      },
      outputs: { added: 58.5, total: 458.5, perDay: 8.357, remaining: 741.5, daysToGo: 89 },
      tolerance: 0.001,
    },
    {
      title: 'Corn, modified 50/86 °F',
      inputs: {
        scale: 'f',
        method: 'modified',
        days: [
          [80, 60],
          [90, 55],
          [70, 45],
          [60, 40],
        ].map(([high, low]) => ({ high, low })),
      },
      outputs: { total: 55.5, daily: [{ gdd: 20 }, { gdd: 20.5 }, { gdd: 10 }, { gdd: 5 }] },
    },
    {
      title: 'Cool day, simple method',
      inputs: {
        days: [
          { high: 23, low: 12 },
          { high: 13, low: 5 },
        ],
      },
      outputs: { total: 7.5, daily: [{ gdd: 7.5 }, { gdd: 0 }] },
    },
    {
      title: 'Cool day, modified method',
      inputs: { method: 'modified', days: [{ high: 13, low: 5 }] },
      outputs: { total: 1.5 },
    },
  ],
  refusals: [{ inputs: { days: [{ high: 10, low: 20 }] }, message: 'below the low' }],
});
