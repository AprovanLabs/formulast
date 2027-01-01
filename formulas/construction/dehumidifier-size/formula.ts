import { defineFormula, f, formatNumber } from 'formulast';
import {
  costOf,
  GAL,
  labels,
  M,
  measure,
  must,
  price,
  SQFT,
  unitsInput,
} from '../_shared/measures';

const CAP = measure('L/day', 'pints/day', GAL / 8);
// ENERGY STAR range in pints per day for rooms under 2,000 ft².
const DAMP = {
  moderate: ['Moderately damp (50–75% RH)', 20, 30],
  very: ['Very damp (75–90% RH)', 25, 40],
  wet: ['Wet (90–100% RH)', 30, 50],
} as const;
// ENERGY STAR's rough match of pre-2020 and current portable ratings, pints per day.
const OLD = [
  [0, 0],
  [30, 20],
  [40, 25],
  [50, 30],
  [55, 32.5],
  [60, 35],
  [70, 42.5],
  [90, 55],
] as const;

function current(old: number) {
  for (let k = 1; k < OLD.length; k++) {
    const [x0, y0] = OLD[k - 1];
    const [x1, y1] = OLD[k];
    if (old <= x1 || k === OLD.length - 1) return y0 + ((old - x0) * (y1 - y0)) / (x1 - x0);
  }
  return old;
}

export default defineFormula({
  title: 'Dehumidifier size',
  summary:
    'Estimates the dehumidifier capacity a room needs from its size and dampness, or converts an old rating.',
  about:
    'ENERGY STAR gives a capacity range for each dampness level in rooms under 2,000 ft² (186 m²) and a minimum above that. To suggest one number, this places the room in proportion to its area: the bottom of the range up to 500 ft² and the top at 2,000 ft². Beyond that it grows in proportion to area. That placement is a rule of thumb added here. Sizing up is safer than sizing down. Figures use the US test at 65 °F (18 °C); units sold elsewhere are often rated in warmer air and show higher numbers. Fix leaks and drainage first.',
  tags: [
    'dehumidifier',
    'pints per day',
    'humidity',
    'basement',
    'damp',
    'mold prevention',
    'moisture',
    'what size dehumidifier',
  ],
  equation:
    'capacity = low + (high − low) × (area − 500 ft²) ÷ 1500 ft²\nabove 2,000 ft²: capacity = high × area ÷ 2000 ft²\nkWh per day = liters per day ÷ energy factor',
  sources: [
    {
      title: 'ENERGY STAR, Dehumidifiers',
      url: 'https://www.energystar.gov/products/dehumidifiers',
    },
    {
      title: 'ENERGY STAR, Dehumidifier Testing and Capacity',
      url: 'https://www.energystar.gov/products/dehumidifier_testing_and_capacity',
    },
  ],
  inputs: {
    units: unitsInput('m², L', 'ft², pints'),
    mode: f.choice({
      label: 'Size by',
      default: 'room',
      options: { room: 'Room size and dampness', old: 'An older unit’s rating' },
    }),
    area: M.area.opt('Floor area', 2, 1000, { when: { mode: 'room' }, us: [20, 10000] }),
    damp: f.choice({
      label: 'Condition without a dehumidifier',
      default: 'moderate',
      options: labels(DAMP),
      when: { mode: 'room' },
      help: 'Wet includes sweating walls, seepage, or laundry drying indoors.',
    }),
    old: CAP.opt('Pre-2020 rating of the old unit', 2, 70, { when: { mode: 'old' }, us: [5, 150] }),
    temp: M.temp.def('Typical room temperature', 18, 65, 0, 40, { us: [35, 100] }),
    ief: f.number({
      label: 'Energy factor',
      unit: 'L/kWh',
      min: 0.5,
      max: 10,
      step: 0.1,
      default: 1.8,
      advanced: true,
      help: 'Liters removed per kWh, from the spec sheet.',
    }),
    priceEach: price('Price per kWh'),
  },
  outputs: {
    capacity: CAP.out('Suggested capacity', 1, { decimals: 0 }),
    range: f.optional(f.text({ label: 'ENERGY STAR range' })),
    advice: f.text({ label: 'Advice' }),
    energy: f.number({ label: 'Energy at full output', unit: 'kWh/day', decimals: 1 }),
    cost: f.optional(f.money({ label: 'Cost per day at full output' })),
  },
  compute: (i) => {
    const u = i.units;
    const show = (p: number) => CAP.show(p * CAP.k, u);
    const n = (p: number) => formatNumber(show(p), { decimals: 0 });
    const unit = u === 'imperial' ? 'pints/day' : 'L/day';
    let pints: number;
    let range: string | null = null;
    const notes: string[] = [];
    if (i.mode === 'old') {
      pints = current(CAP.si(must(i.old, 'old', 'old rating'), u) / CAP.k);
      notes.push('Rough match only; the maker may give a closer one.');
    } else {
      const sqft = M.area.si(must(i.area, 'area', 'floor area'), u) / SQFT;
      const [, lo, hi] = DAMP[i.damp];
      if (sqft <= 2000 + 1e-6) {
        pints = lo + (hi - lo) * Math.min(1, Math.max(0, (sqft - 500) / 1500));
        range = `${n(lo)}–${n(hi)} ${unit}`;
      } else {
        pints = (hi * sqft) / 2000;
        range = `${n(hi)} ${unit} or more`;
        notes.push('A space this large may suit several units or a whole-home system.');
      }
      if (i.damp === 'wet') notes.push('Find and fix the source of the water.');
    }
    if (M.temp.si(i.temp, u) < (65 - 32) / 1.8 - 1e-6)
      notes.push('Choose a model rated for low temperatures, or a desiccant unit.');
    const energy = (pints * CAP.k) / i.ief;
    return {
      capacity: show(pints),
      range,
      advice: notes.join(' ') || 'If in doubt, choose the next size up.',
      energy,
      cost: costOf(i.priceEach, energy),
    };
  },
  examples: [
    {
      title: '100 m² moderately damp basement',
      inputs: { area: 100, temp: 20 },
      outputs: { capacity: 11.2818, energy: 6.2676 },
      tolerance: 0.0001,
    },
    {
      title: '1,250 ft² very damp room',
      inputs: { units: 'imperial', area: 1250, damp: 'very', priceEach: 0.2 },
      outputs: { capacity: 32.5, range: '25–40 pints/day', energy: 8.5434, cost: 1.7087 },
      tolerance: 0.0001,
    },
    {
      title: 'Replacing an old 50-pint unit',
      inputs: { units: 'imperial', mode: 'old', old: 50 },
      outputs: { capacity: 30 },
    },
    {
      title: 'Replacing an old 65-pint unit',
      inputs: { units: 'imperial', mode: 'old', old: 65 },
      outputs: { capacity: 38.75 },
    },
  ],
  refusals: [{ inputs: {}, message: 'floor area' }],
});
