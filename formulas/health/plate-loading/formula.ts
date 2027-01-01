import { check, defineFormula, f, round } from 'formulast';
import { mass, massUnits } from '../_shared/body';

const SETS = {
  kg: { bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
  lb: { bar: 45, plates: [45, 35, 25, 10, 5, 2.5] },
};
const SCALE = 4; // work in steps of 0.25

export default defineFormula({
  title: 'Barbell plate loading',
  summary: 'Works out which weight plates to load on each side of a barbell.',
  about:
    'Finds the fewest plates per side that reach your target, favoring heavier ones, or the closest weight below it when the plates can’t make it exactly. By default it assumes a 20 kg bar with metric plates from 25 to 1.25 kg, or a 45 lb bar with plates from 45 to 2.5 lb, and as many of each as needed. Enter your own plate sizes, in steps of 0.25, to match your gym. Load the heaviest plates first, nearest the middle.',
  tags: [
    'barbell',
    'weight plates',
    'plate calculator',
    'gym',
    'weightlifting',
    'powerlifting',
    'strength',
    '1rm',
    'which plates go on the bar',
  ],
  equation: 'per side = (target − bar − collars) ÷ 2',
  caution: 'Load both sides evenly and use collars. Choose weights you can control safely.',
  inputs: {
    units: massUnits(),
    target: f.number({ label: 'Target weight', ...mass, min: 1, max: 1200 }),
    bar: f.optional(
      f.number({
        label: 'Bar weight',
        unit: 'kg',
        min: 0,
        max: 150,
        help: 'Blank means 20 kg.',
        follows: { units: { lb: { unit: 'lb', help: 'Blank means 45 lb.' } } },
      }),
    ),
    plates: f.list({
      label: 'Available plate sizes',
      of: f.number({ label: 'Plate', ...mass, min: 0.25, max: 100 }),
      max: 12,
      default: [],
      advanced: true,
      help: 'Blank uses a standard gym set in kg.',
      follows: { units: { lb: { help: 'Blank uses a standard gym set in lb.' } } },
    }),
    collars: f.number({
      label: 'Collars, both together',
      ...mass,
      min: 0,
      max: 20,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    perSide: f.text({ label: 'Plates on each side' }),
    loaded: f.number({ label: 'Total on the bar', ...mass, decimals: 2 }),
    shortBy: f.number({ label: 'Short of target', ...mass, decimals: 2 }),
    barWeight: f.number({ label: 'Bar and collars', ...mass, decimals: 2 }),
    stack: f.table({
      label: 'Each side, inside out',
      columns: {
        plate: f.number({ label: 'Plate', ...mass }),
        count: f.integer({ label: 'Count' }),
      },
    }),
  },
  compute: ({ units, target, bar, plates, collars }) => {
    const base = (bar ?? SETS[units].bar) + collars;
    check(
      target >= base,
      `The bar and collars already weigh ${round(base, 2)} ${units}.`,
      'target',
    );
    check(
      plates.every((p) => Number.isInteger(p * SCALE)),
      'Use plate sizes in steps of 0.25.',
      'plates',
    );
    const sizes = [
      ...new Set((plates.length ? plates : SETS[units].plates).map((p) => p * SCALE)),
    ].sort((a, b) => b - a);
    const goal = Math.floor(((target - base) / 2) * SCALE + 1e-6);
    // Fewest plates for every reachable amount, preferring heavier plates on ties.
    const fewest = new Int32Array(goal + 1).fill(-1);
    const last = new Int32Array(goal + 1);
    fewest[0] = 0;
    for (let a = 1; a <= goal; a++)
      for (const s of sizes) {
        if (s > a || fewest[a - s] < 0) continue;
        if (fewest[a] < 0 || fewest[a - s] + 1 < fewest[a]) {
          fewest[a] = fewest[a - s] + 1;
          last[a] = s;
        }
      }
    let reach = goal;
    while (fewest[reach] < 0) reach--;
    const counts = new Map<number, number>();
    for (let a = reach; a > 0; a -= last[a]) counts.set(last[a], (counts.get(last[a]) ?? 0) + 1);
    const stack = sizes
      .filter((s) => counts.has(s))
      .map((s) => ({ plate: s / SCALE, count: counts.get(s)! }));
    const loaded = base + (2 * reach) / SCALE;
    return {
      perSide: stack.length
        ? `${stack.map((s) => (s.count > 1 ? `${s.count} × ${s.plate}` : `${s.plate}`)).join(' + ')} ${units}`
        : 'Empty bar',
      loaded,
      shortBy: Math.max(0, round(target - loaded, 6)),
      barWeight: base,
      stack,
    };
  },
  examples: [
    {
      title: '100 kg',
      inputs: { target: 100 },
      outputs: { perSide: '25 + 15 kg', loaded: 100, shortBy: 0 },
    },
    {
      title: 'Three plates in pounds',
      inputs: { units: 'lb', target: 315 },
      outputs: { perSide: '3 × 45 lb', stack: [{ plate: 45, count: 3 }] },
    },
    {
      title: 'Home gym, rounded down',
      inputs: { target: 63, plates: [20, 10, 5, 2.5] },
      outputs: { perSide: '20 kg', loaded: 60, shortBy: 3 },
    },
    {
      title: 'Competition collars',
      inputs: { target: 142.5, collars: 5 },
      outputs: { perSide: '2 × 25 + 5 + 2.5 + 1.25 kg', loaded: 142.5 },
    },
  ],
  refusals: [{ inputs: { target: 15 }, message: 'already weigh' }],
});
