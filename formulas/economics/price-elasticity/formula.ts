import { check, defineFormula, f } from 'formulast';
import { money, near, num, pct, text } from '../_shared/fields';

const driver = (what: string) => ({
  kind: {
    cross: { label: `Other good’s price ${what}` },
    income: { label: `Income ${what}` },
  },
});

export default defineFormula({
  title: 'Price elasticity',
  summary:
    'Measures how strongly quantity responds to a change in price, another good’s price, or income.',
  about:
    'Elasticity is the percent change in quantity divided by the percent change in whatever moved it. The midpoint method measures both changes against their averages, so the answer is the same in either direction. The simple method measures against the starting values. For a point on a curve, give the slope of the curve at that point. Demand elasticity keeps its negative sign here; many textbooks quote its size alone. The result assumes nothing else changed between the two observations.',
  tags: [
    'price elasticity of demand',
    'ped',
    'cross price elasticity',
    'income elasticity',
    'elasticity of supply',
    'midpoint method',
    'arc elasticity',
    'point elasticity',
    'how elastic is demand',
  ],
  equation:
    'E = %ΔQ ÷ %ΔX\nmidpoint: %Δ = (v₂ − v₁) ÷ ((v₁ + v₂) ÷ 2)\nsimple: %Δ = (v₂ − v₁) ÷ v₁\npoint: E = (dQ/dX) × X ÷ Q',
  sources: [
    {
      title: 'OpenStax Principles of Economics 3e, 5.1 Price Elasticity of Demand and Supply',
      url: 'https://openstax.org/books/principles-economics-3e/pages/5-1-price-elasticity-of-demand-and-price-elasticity-of-supply',
    },
  ],
  inputs: {
    kind: f.choice({
      label: 'Kind of elasticity',
      default: 'demand',
      options: {
        demand: 'Price elasticity of demand',
        supply: 'Price elasticity of supply',
        cross: 'Cross-price elasticity',
        income: 'Income elasticity',
      },
    }),
    method: f.choice({
      label: 'Method',
      default: 'midpoint',
      options: {
        midpoint: 'Midpoint (arc)',
        simple: 'Change from the start',
        point: 'At one point on a curve',
      },
    }),
    before: f.money({
      label: 'Starting price',
      min: 1e-6,
      max: 1e12,
      follows: {
        kind: {
          cross: { label: 'Other good’s starting price' },
          income: { label: 'Starting income' },
        },
      },
    }),
    quantityBefore: f.number({ label: 'Starting quantity', min: 1e-6, max: 1e12 }),
    after: f.optional(
      f.money({
        label: 'Price after',
        min: 1e-6,
        max: 1e12,
        when: { method: ['midpoint', 'simple'] },
        follows: driver('after'),
      }),
    ),
    quantityAfter: f.optional(
      f.number({
        label: 'Quantity after',
        min: 0,
        max: 1e12,
        when: { method: ['midpoint', 'simple'] },
      }),
    ),
    slope: f.optional(
      f.number({
        label: 'Change in quantity per unit of price',
        help: 'The slope dQ/dP of the curve. For Qd = 100 − 2P, enter −2.',
        min: -1e9,
        max: 1e9,
        when: { method: 'point' },
        follows: {
          kind: {
            cross: { label: 'Quantity change per unit of other price' },
            income: { label: 'Quantity change per unit of income' },
          },
        },
      }),
    ),
  },
  outputs: {
    elasticity: num('Elasticity', 3),
    reading: text('Interpretation'),
    magnitude: f.optional(num('Size without sign', 3)),
    driverChange: f.optional(
      f.percent({
        label: 'Change in price',
        follows: {
          kind: {
            cross: { label: 'Change in other good’s price' },
            income: { label: 'Change in income' },
          },
        },
      }),
    ),
    quantityChange: f.optional(pct('Change in quantity')),
    revenueBefore: f.optional(money('Revenue before')),
    revenueAfter: f.optional(money('Revenue after')),
  },
  compute: ({ kind, method, before, after, quantityBefore, quantityAfter, slope }) => {
    let e: number;
    let dx: number | null = null;
    let dq: number | null = null;
    if (method === 'point') {
      check(slope !== null, 'Enter the slope of the curve.', 'slope');
      e = (slope * before) / quantityBefore;
    } else {
      check(after !== null, 'Enter the value after the change.', 'after');
      check(quantityAfter !== null, 'Enter the quantity after the change.', 'quantityAfter');
      check(after !== before, 'The value after must differ from the starting value.', 'after');
      const base = (x: number, y: number) => (method === 'midpoint' ? (x + y) / 2 : x);
      dx = (after - before) / base(before, after);
      dq = (quantityAfter - quantityBefore) / base(quantityBefore, quantityAfter);
      e = dq / dx;
    }
    const size = Math.abs(e);
    const grade = near(size, 1)
      ? 'Unit elastic'
      : size > 1
        ? 'Elastic'
        : size === 0
          ? 'Perfectly inelastic'
          : 'Inelastic';
    let reading: string;
    if (kind === 'demand')
      reading = e > 0 ? 'Quantity moves with price, unlike ordinary demand' : grade;
    else if (kind === 'supply')
      reading = e < 0 ? 'Quantity moves against price, unlike ordinary supply' : grade;
    else if (kind === 'cross')
      reading = e > 0 ? 'Substitutes' : e < 0 ? 'Complements' : 'Unrelated goods';
    else
      reading =
        e < 0
          ? 'Inferior good'
          : e === 0
            ? 'Unaffected by income'
            : near(e, 1)
              ? 'Normal good, unit elastic'
              : e > 1
                ? 'Normal good, luxury'
                : 'Normal good, necessity';
    const own = kind === 'demand' || kind === 'supply';
    const rev = kind === 'demand' && method !== 'point';
    return {
      elasticity: e,
      reading,
      magnitude: own ? size : null,
      driverChange: dx === null ? null : dx * 100,
      quantityChange: dq === null ? null : dq * 100,
      revenueBefore: rev ? before * quantityBefore : null,
      revenueAfter: rev ? after! * quantityAfter! : null,
    };
  },
  examples: [
    {
      title: 'Textbook price cut from $70 to $60',
      inputs: { before: 70, quantityBefore: 2800, after: 60, quantityAfter: 3000 },
      outputs: {
        elasticity: -0.44828,
        magnitude: 0.44828,
        reading: 'Inelastic',
        driverChange: -15.3846,
        quantityChange: 6.8966,
        revenueBefore: 196000,
        revenueAfter: 180000,
      },
      tolerance: 0.001,
    },
    {
      title: 'Simple percentage change',
      inputs: { method: 'simple', before: 10, quantityBefore: 100, after: 12, quantityAfter: 70 },
      outputs: { elasticity: -1.5, reading: 'Elastic', revenueAfter: 840 },
    },
    {
      title: 'At a point on Qd = 100 − 2P',
      inputs: { method: 'point', before: 25, quantityBefore: 50, slope: -2 },
      outputs: { elasticity: -1, reading: 'Unit elastic', driverChange: null },
    },
    {
      title: 'Two substitutes',
      inputs: {
        kind: 'cross',
        method: 'simple',
        before: 4,
        quantityBefore: 200,
        after: 5,
        quantityAfter: 220,
      },
      outputs: { elasticity: 0.4, reading: 'Substitutes', magnitude: null },
    },
    {
      title: 'An inferior good',
      inputs: {
        kind: 'income',
        before: 45000,
        quantityBefore: 110,
        after: 55000,
        quantityAfter: 90,
      },
      outputs: { elasticity: -1, reading: 'Inferior good' },
    },
    {
      title: 'Elastic supply',
      inputs: {
        kind: 'supply',
        method: 'simple',
        before: 20,
        quantityBefore: 500,
        after: 22,
        quantityAfter: 600,
      },
      outputs: { elasticity: 2, reading: 'Elastic' },
    },
  ],
  refusals: [
    {
      inputs: { before: 10, quantityBefore: 5, after: 10, quantityAfter: 4 },
      message: 'must differ',
    },
  ],
});
