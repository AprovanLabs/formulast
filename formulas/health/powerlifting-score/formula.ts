import { check, clamp, defineFormula, f } from 'formulast';
import { fromKg, KG_PER_LB, per, systemField } from '../_shared/fitness';

type Poly = { lo: number; hi: number; c: number[] };
// Coefficients from the constant term upward.
const DOTS: Record<string, Poly> = {
  male: { lo: 40, hi: 210, c: [-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093] },
  female: {
    lo: 40,
    hi: 150,
    c: [-57.96288, 13.6175032, -0.1126655495, 0.0005158568, -0.0000010706],
  },
};
const WILKS: Record<string, Poly> = {
  male: {
    lo: 40,
    hi: 201.9,
    c: [-216.0475144, 16.2606339, -0.002388645, -0.00113732, 7.01863e-6, -1.291e-8],
  },
  female: {
    lo: 26.51,
    hi: 154.53,
    c: [594.31747775582, -27.23842536447, 0.82112226871, -0.00930733913, 4.731582e-5, -9.054e-8],
  },
};
const coef = (p: Poly, kg: number) => {
  const x = clamp(kg, p.lo, p.hi);
  let s = 0;
  for (let i = p.c.length - 1; i >= 0; i--) s = s * x + p.c[i];
  return 500 / s;
};

export default defineFormula({
  title: 'Powerlifting score',
  summary:
    'Scores a powerlifting total with DOTS and Wilks points to compare lifters of different body weights.',
  about:
    'Both systems multiply the three-lift total in kilograms by a coefficient that falls as body weight rises. DOTS was introduced in 2019 and is used by several federations. The original Wilks formula is the long-standing predecessor and is still widely quoted. Body weights outside each formula’s range are scored at its nearest limit. These scores are meant for full squat, bench, and deadlift totals. The IPF uses its own GL points, which are not covered here.',
  tags: [
    'dots',
    'wilks',
    'powerlifting',
    'dots score',
    'wilks score',
    'relative strength',
    'powerlifting total',
    'what is my dots score',
    'strength',
    'squat bench deadlift',
  ],
  equation:
    'points = total (kg) × 500 ÷ polynomial(body weight in kg)\nDOTS range: 40–210 kg men, 40–150 kg women\nWilks range: 40–201.9 kg men, 26.51–154.53 kg women',
  sources: [
    {
      title: 'OpenPowerlifting, DOTS and Wilks coefficients',
      url: 'https://gitlab.com/openpowerlifting/opl-data/-/tree/main/crates/coefficients',
    },
    {
      title: 'Vanderburgh and Batterham (1999), Validation of the Wilks powerlifting formula',
      url: 'https://doi.org/10.1097/00005768-199912000-00027',
    },
  ],
  inputs: {
    units: systemField(),
    sex: f.choice({ label: 'Division', options: { male: 'Men', female: 'Women' } }),
    weight: f.number({ label: 'Body weight', ...per('kg', 'lb'), min: 25, max: 660 }),
    entry: f.choice({
      label: 'Enter',
      default: 'lifts',
      options: { lifts: 'Each lift', total: 'The total' },
    }),
    squat: f.optional(
      f.number({ label: 'Squat', ...per('kg', 'lb'), min: 0, max: 1500, when: { entry: 'lifts' } }),
    ),
    bench: f.optional(
      f.number({
        label: 'Bench press',
        ...per('kg', 'lb'),
        min: 0,
        max: 1500,
        when: { entry: 'lifts' },
      }),
    ),
    deadlift: f.optional(
      f.number({
        label: 'Deadlift',
        ...per('kg', 'lb'),
        min: 0,
        max: 1500,
        when: { entry: 'lifts' },
      }),
    ),
    total: f.optional(
      f.number({ label: 'Total', ...per('kg', 'lb'), min: 1, max: 4000, when: { entry: 'total' } }),
    ),
    target: f.optional(
      f.number({
        label: 'Target DOTS score',
        min: 50,
        max: 800,
        advanced: true,
        help: 'Shows the total needed at this body weight.',
      }),
    ),
  },
  outputs: {
    dots: f.number({ label: 'DOTS', decimals: 2 }),
    wilks: f.number({ label: 'Wilks', decimals: 2 }),
    totalOut: f.number({ label: 'Total', ...per('kg', 'lb'), decimals: 1 }),
    multiple: f.number({ label: 'Total ÷ body weight', unit: '×', decimals: 2 }),
    dotsCoef: f.number({ label: 'DOTS coefficient', decimals: 4 }),
    wilksCoef: f.number({ label: 'Wilks coefficient', decimals: 4 }),
    needed: f.optional(
      f.number({ label: 'Total for the target score', ...per('kg', 'lb'), decimals: 1 }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ units, sex, weight, entry, squat, bench, deadlift, total, target }) => {
    const k = units === 'metric' ? 1 : KG_PER_LB;
    const kg = weight * k;
    check(
      kg >= 25 && kg <= 300,
      units === 'metric'
        ? 'Enter a body weight from 25 to 300 kg.'
        : 'Enter a body weight from 56 to 660 lb.',
      'weight',
    );
    let sum: number;
    if (entry === 'total') {
      check(total !== null, 'Enter the total.', 'total');
      sum = total;
    } else {
      check(squat !== null, 'Enter the squat.', 'squat');
      check(bench !== null, 'Enter the bench press.', 'bench');
      check(deadlift !== null, 'Enter the deadlift.', 'deadlift');
      sum = squat + bench + deadlift;
      check(sum > 0, 'Enter at least one lift above zero.', 'squat');
    }
    const t = sum * k;
    check(t <= 2000, 'That total is beyond any recorded lift.');
    const d = coef(DOTS[sex], kg);
    const w = coef(WILKS[sex], kg);
    const out = (p: Poly) => kg < p.lo || kg > p.hi;
    const clipped = [out(DOTS[sex]) && 'DOTS', out(WILKS[sex]) && 'Wilks'].filter(Boolean);
    return {
      dots: t * d,
      wilks: t * w,
      totalOut: sum,
      multiple: t / kg,
      dotsCoef: d,
      wilksCoef: w,
      needed: target === null ? null : fromKg(target / d, units),
      note: clipped.length
        ? `Body weight is outside the ${clipped.join(' and ')} range and was scored at its limit.`
        : null,
    };
  },
  examples: [
    {
      title: 'Men’s 83 kg lifter',
      inputs: { sex: 'male', weight: 82.5, squat: 200, bench: 135, deadlift: 240 },
      outputs: { totalOut: 575, dots: 389.5007583, wilks: 385.196253 },
    },
    {
      title: 'Women’s total',
      inputs: { sex: 'female', weight: 60, entry: 'total', total: 500 },
      outputs: { wilks: 557.4434, dots: 554.2728123 },
      tolerance: 0.0001,
    },
    {
      title: 'Men’s reference total',
      inputs: { sex: 'male', weight: 100, entry: 'total', total: 1000, target: 400 },
      outputs: { wilks: 608.58907, dots: 615.5157646, needed: 649.8615032 },
      tolerance: 0.0001,
    },
    {
      title: 'Lifts in pounds',
      inputs: {
        units: 'imperial',
        sex: 'female',
        weight: 140,
        squat: 275,
        bench: 155,
        deadlift: 330,
      },
      outputs: { dots: 368.977108, wilks: 368.0093755 },
    },
    {
      title: 'Above the formula range',
      inputs: { sex: 'female', weight: 160, entry: 'total', total: 450 },
      outputs: { dots: 346.8404909, wilks: 345.6671508 },
    },
  ],
});
