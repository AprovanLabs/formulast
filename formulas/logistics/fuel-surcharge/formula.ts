import { defineFormula, f } from 'formulast';
import { up } from '../_shared/units';

const stepped = ['mile', 'percent'] as const;

export default defineFormula({
  title: 'Fuel surcharge',
  summary:
    'Works out a freight fuel surcharge per mile or as a percentage of linehaul, with a rate table.',
  about:
    'Carriers pass changes in diesel prices on to shippers through a fuel surcharge. Most schedules start at a base price and add a fixed amount for each price step above it. Truckload contracts usually pay cents per mile, and less-than-truckload carriers usually add a percentage of the linehaul charge. The direct method instead divides the price rise by the truck’s fuel economy. In the United States the index is normally the weekly diesel average from the Energy Information Administration. Take the base, step, and increment from your contract, since every schedule differs.',
  tags: [
    'fuel surcharge',
    'fsc',
    'diesel surcharge',
    'fuel surcharge table',
    'trucking',
    'ltl',
    'how to calculate fuel surcharge',
  ],
  equation:
    'steps = (fuel price − base price) ÷ step size, rounded up\nsurcharge = steps × increment per step\ndirect method: surcharge per mile = (fuel price − base price) ÷ mpg',
  sources: [
    {
      title: 'U.S. EIA: Gasoline and diesel fuel update',
      url: 'https://www.eia.gov/petroleum/gasdiesel/',
    },
  ],
  headline: { method: { percent: 'percent' } },
  inputs: {
    method: f.choice({
      label: 'Method',
      default: 'mile',
      options: {
        mile: 'Stepped, per mile',
        percent: 'Stepped, percent of linehaul',
        direct: 'Direct, from fuel economy',
      },
    }),
    price: f.money({ label: 'Current fuel price per gallon', min: 0, max: 100 }),
    base: f.money({
      label: 'Base fuel price per gallon',
      min: 0,
      max: 100,
      help: 'No surcharge applies at or below this price.',
    }),
    stepSize: f.money({
      label: 'Price step',
      min: 0.01,
      max: 10,
      default: 0.05,
      when: { method: [...stepped] },
    }),
    perStep: f.money({
      label: 'Added per mile for each step',
      min: 0.001,
      max: 10,
      default: 0.01,
      when: { method: 'mile' },
    }),
    pctStep: f.percent({
      label: 'Added for each step',
      min: 0.01,
      max: 20,
      default: 0.5,
      when: { method: 'percent' },
    }),
    rounding: f.choice({
      label: 'A partial step counts as',
      default: 'up',
      options: { up: 'A full step', down: 'No step' },
      advanced: true,
      when: { method: [...stepped] },
    }),
    mpg: f.number({
      label: 'Fuel economy',
      unit: 'mpg',
      min: 1,
      max: 50,
      default: 6,
      when: { method: 'direct' },
    }),
    miles: f.number({
      label: 'Miles',
      unit: 'mi',
      min: 0,
      max: 1000000,
      default: 500,
      when: { method: ['mile', 'direct'] },
    }),
    linehaul: f.money({
      label: 'Linehaul charge',
      min: 0,
      max: 1e9,
      default: 2000,
      when: { method: 'percent' },
    }),
  },
  outputs: {
    surcharge: f.optional(f.money({ label: 'Surcharge per mile' })),
    percent: f.optional(f.percent({ label: 'Surcharge rate', decimals: 2 })),
    total: f.money({ label: 'Total surcharge' }),
    withLinehaul: f.optional(f.money({ label: 'Linehaul plus surcharge' })),
    stepsUp: f.optional(f.integer({ label: 'Steps above the base price' })),
    schedule: f.table({
      label: 'Nearby fuel prices',
      columns: {
        from: f.money({ label: 'Fuel price' }),
        perMile: f.optional(f.money({ label: 'Per mile' })),
        rate: f.optional(f.percent({ label: 'Rate', decimals: 2 })),
        amount: f.money({ label: 'Surcharge' }),
      },
    }),
  },
  compute: (i) => {
    const pct = i.method === 'percent';
    const direct = i.method === 'direct';
    const count = (p: number) => {
      const x = Math.max(0, p - i.base) / i.stepSize;
      return i.rounding === 'up' ? up(x) : Math.max(0, Math.floor(x + 1e-9 * Math.max(1, x)));
    };
    const rate = (p: number) =>
      direct ? Math.max(0, p - i.base) / i.mpg : count(p) * (pct ? i.pctStep : i.perStep);
    const amount = (r: number) => (pct ? (r / 100) * i.linehaul : r * i.miles);
    const r = rate(i.price);
    const gap = direct ? 0.1 : i.stepSize;
    const center = direct
      ? i.price
      : i.base + Math.max(0, Math.round((i.price - i.base) / gap)) * gap;
    const schedule = [];
    for (let k = -5; k <= 5; k++) {
      const p = Math.round((center + k * gap) * 1e6) / 1e6;
      if (p < 0) continue;
      const v = rate(p);
      schedule.push({ from: p, perMile: pct ? null : v, rate: pct ? v : null, amount: amount(v) });
    }
    return {
      surcharge: pct ? null : r,
      percent: pct ? r : null,
      total: amount(r),
      withLinehaul: pct ? i.linehaul + amount(r) : null,
      stepsUp: direct ? null : count(i.price),
      schedule,
    };
  },
  examples: [
    {
      title: 'Truckload, cents per mile',
      inputs: { price: 3.85, base: 1.25, miles: 500 },
      outputs: { surcharge: 0.52, total: 260, stepsUp: 52 },
    },
    {
      title: 'LTL percentage',
      inputs: { method: 'percent', price: 3.85, base: 1.25, linehaul: 2000 },
      outputs: { percent: 26, total: 520, withLinehaul: 2520 },
    },
    {
      title: 'Direct from fuel economy',
      inputs: { method: 'direct', price: 4, base: 2.5, mpg: 6, miles: 1000 },
      outputs: { surcharge: 0.25, total: 250 },
    },
    {
      title: 'Partial steps dropped',
      inputs: { price: 3.83, base: 1.25, stepSize: 0.06, rounding: 'down', miles: 800 },
      outputs: { stepsUp: 43, surcharge: 0.43, total: 344 },
    },
    {
      title: 'Below the base price',
      inputs: { price: 1.1, base: 1.25 },
      outputs: { surcharge: 0, total: 0, stepsUp: 0 },
    },
  ],
});
