import { check, defineFormula, f, sum } from 'formulast';
import { need } from '../_shared/flight';

const metric = (unit: string) => ({ units: { metric: { unit } } });
type Corner = { arm: number; weight: number };

/** Forward and aft limits of the envelope at one weight. */
function limitsAt(env: Corner[], w: number): [number, number] {
  const hits: number[] = [];
  env.forEach((p, i) => {
    const q = env[(i + 1) % env.length];
    const [lo, hi] = [Math.min(p.weight, q.weight), Math.max(p.weight, q.weight)];
    if (w < lo || w > hi) return;
    if (hi === lo) hits.push(p.arm, q.arm);
    else hits.push(p.arm + ((q.arm - p.arm) * (w - p.weight)) / (q.weight - p.weight));
  });
  return [Math.min(...hits), Math.max(...hits)];
}

export default defineFormula({
  title: 'Weight and balance',
  summary:
    'Totals an aircraft’s load and checks its weight and center of gravity against the envelope.',
  about:
    'List the empty aircraft and everything aboard with each item’s arm, the distance aft of the datum. Trace the corners of the center of gravity envelope from the flight manual in order around its edge. The highest corner is taken as the maximum weight. Add the fuel burned to see where the balance ends up on landing. Avgas weighs about 6 lb per US gallon. This checks only the overall envelope, so watch baggage and seat limits separately.',
  tags: [
    'center of gravity',
    'cg',
    'aircraft loading',
    'moment',
    'cg envelope',
    'useful load',
    'is my plane within limits',
  ],
  equation: 'moment = weight × arm\nCG = total moment ÷ total weight',
  sources: [
    {
      title: 'FAA, Aircraft Weight and Balance Handbook (FAA-H-8083-1)',
      url: 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation',
    },
  ],
  caution:
    'Use the empty weight, arms, and limits from your own aircraft’s records. The examples are illustrations and fit no particular airplane.',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'us',
      options: { us: 'Pounds and inches', metric: 'Kilograms and meters' },
    }),
    load: f.table({
      label: 'Load',
      min: 1,
      max: 40,
      columns: {
        item: f.text({ label: 'Item', maxLength: 40, default: 'Item' }),
        weight: f.number({ label: 'Weight', unit: 'lb', min: 0, max: 2e6, follows: metric('kg') }),
        arm: f.number({ label: 'Arm', unit: 'in', min: -1e4, max: 1e4, follows: metric('m') }),
      },
    }),
    envelope: f.table({
      label: 'Envelope corners',
      min: 3,
      max: 20,
      help: 'In order around the edge of the envelope.',
      columns: {
        arm: f.number({ label: 'CG arm', unit: 'in', min: -1e4, max: 1e4, follows: metric('m') }),
        weight: f.number({ label: 'Weight', unit: 'lb', min: 0, max: 2e6, follows: metric('kg') }),
      },
    }),
    burn: f.number({
      label: 'Fuel burned in flight',
      unit: 'lb',
      min: 0,
      max: 1e6,
      default: 0,
      follows: metric('kg'),
    }),
    fuelArm: f.optional(
      f.number({
        label: 'Fuel arm',
        unit: 'in',
        min: -1e4,
        max: 1e4,
        follows: metric('m'),
        help: 'The arm of the fuel tanks. Required when fuel is burned.',
      }),
    ),
  },
  outputs: {
    status: f.text({ label: 'Loading' }),
    cg: f.number({ label: 'Center of gravity', unit: 'in', decimals: 2, follows: metric('m') }),
    weight: f.number({ label: 'Total weight', unit: 'lb', decimals: 1, follows: metric('kg') }),
    moment: f.number({
      label: 'Total moment',
      unit: 'lb·in',
      decimals: 0,
      follows: { units: { metric: { unit: 'kg·m', decimals: 1 } } },
    }),
    forward: f.number({
      label: 'Forward limit at this weight',
      unit: 'in',
      decimals: 2,
      follows: metric('m'),
    }),
    aft: f.number({
      label: 'Aft limit at this weight',
      unit: 'in',
      decimals: 2,
      follows: metric('m'),
    }),
    spare: f.number({
      label: 'Weight below maximum',
      unit: 'lb',
      decimals: 1,
      follows: metric('kg'),
      help: 'Negative means overweight.',
    }),
    landingStatus: f.optional(f.text({ label: 'Landing' })),
    landingCg: f.optional(
      f.number({
        label: 'Landing center of gravity',
        unit: 'in',
        decimals: 2,
        follows: metric('m'),
      }),
    ),
    landingWeight: f.optional(
      f.number({ label: 'Landing weight', unit: 'lb', decimals: 1, follows: metric('kg') }),
    ),
    moments: f.table({
      label: 'Moments',
      columns: {
        item: f.text({ label: 'Item' }),
        moment: f.number({
          label: 'Moment',
          unit: 'lb·in',
          decimals: 0,
          follows: { units: { metric: { unit: 'kg·m', decimals: 1 } } },
        }),
      },
    }),
  },
  compute: ({ load, envelope, burn, fuelArm }) => {
    const ws = envelope.map((c) => c.weight);
    const [low, high] = [Math.min(...ws), Math.max(...ws)];
    const area = sum(
      envelope.map((p, i) => {
        const q = envelope[(i + 1) % envelope.length];
        return p.arm * q.weight - q.arm * p.weight;
      }),
    );
    check(
      high > low && Math.abs(area) > 1e-9,
      'The envelope corners must enclose an area.',
      'envelope',
    );
    const weight = sum(load.map((r) => r.weight));
    check(weight > 0, 'Enter at least one weight above zero.', 'load');
    check(burn < weight, 'Fuel burned must be less than the total weight.', 'burn');
    const moment = sum(load.map((r) => r.weight * r.arm));
    const judge = (w: number, m: number) => {
      const cg = m / w;
      const [forward, aft] = limitsAt(envelope, Math.min(high, Math.max(low, w)));
      const eps = 1e-9 * Math.max(1, Math.abs(cg));
      const status =
        w > high
          ? 'Overweight'
          : w < low
            ? 'Below the envelope'
            : cg < forward - eps
              ? 'Too far forward'
              : cg > aft + eps
                ? 'Too far aft'
                : 'Within limits';
      return { status, cg, forward, aft };
    };
    const land =
      burn > 0
        ? judge(
            weight - burn,
            moment - burn * need(fuelArm, 'fuelArm', 'the arm of the fuel tanks'),
          )
        : null;
    return {
      ...judge(weight, moment),
      weight,
      moment,
      spare: high - weight,
      landingStatus: land?.status ?? null,
      landingCg: land?.cg ?? null,
      landingWeight: land ? weight - burn : null,
      moments: load.map((r) => ({ item: r.item, moment: r.weight * r.arm })),
    };
  },
  examples: [
    {
      title: 'Four-seat trainer',
      inputs: {
        load: [
          { item: 'Empty aircraft', weight: 1454, arm: 39.1 },
          { item: 'Front seats', weight: 340, arm: 37 },
          { item: 'Rear seat', weight: 170, arm: 73 },
          { item: 'Fuel', weight: 240, arm: 48 },
          { item: 'Baggage', weight: 40, arm: 95 },
        ],
        envelope: [
          { arm: 35, weight: 1500 },
          { arm: 35, weight: 1950 },
          { arm: 38.5, weight: 2300 },
          { arm: 47.3, weight: 2300 },
          { arm: 47.3, weight: 1500 },
        ],
        burn: 120,
        fuelArm: 48,
      },
      outputs: {
        status: 'Within limits',
        weight: 2244,
        moment: 97161.4,
        cg: 43.2983,
        forward: 37.94,
        aft: 47.3,
        spare: 56,
        landingWeight: 2124,
        landingCg: 43.03267,
        landingStatus: 'Within limits',
      },
      tolerance: 0.001,
    },
    {
      title: 'FAA handbook example',
      inputs: {
        load: [
          { item: 'Empty aircraft', weight: 2100, arm: 78.3 },
          { item: 'Front seats', weight: 340, arm: 85 },
          { item: 'Rear seats', weight: 350, arm: 121 },
          { item: 'Fuel', weight: 450, arm: 75 },
          { item: 'Baggage', weight: 80, arm: 150 },
        ],
        envelope: [
          { arm: 78, weight: 2000 },
          { arm: 78, weight: 3400 },
          { arm: 86, weight: 3400 },
          { arm: 86, weight: 2000 },
        ],
      },
      outputs: { status: 'Within limits', weight: 3320, moment: 281430, cg: 84.8, spare: 80 },
      tolerance: 0.05,
    },
    {
      title: 'Too far aft, in metric units',
      inputs: {
        units: 'metric',
        load: [
          { item: 'Empty aircraft', weight: 500, arm: 1 },
          { item: 'Rear load', weight: 100, arm: 2.5 },
        ],
        envelope: [
          { arm: 0.9, weight: 400 },
          { arm: 0.9, weight: 750 },
          { arm: 1.2, weight: 750 },
          { arm: 1.2, weight: 400 },
        ],
      },
      outputs: { status: 'Too far aft', cg: 1.25, moment: 750 },
    },
  ],
  refusals: [
    {
      inputs: {
        load: [{ weight: 100, arm: 10 }],
        envelope: [
          { arm: 5, weight: 50 },
          { arm: 5, weight: 200 },
          { arm: 15, weight: 200 },
          { arm: 15, weight: 50 },
        ],
        burn: 10,
      },
      message: 'fuel tanks',
    },
    {
      inputs: {
        load: [{ weight: 100, arm: 1 }],
        envelope: [
          { arm: 1, weight: 1 },
          { arm: 1, weight: 2 },
          { arm: 1, weight: 3 },
        ],
      },
      message: 'enclose',
    },
  ],
});
