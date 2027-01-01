import { defineFormula, f } from 'formulast';
import { M, measure, unitsInput } from '../_shared/measures';

const GPG = 17.118061; // mg/L as CaCO3 in one grain per US gallon
const HARD = measure('mg/L', 'gpg', GPG);
const GRAIN = 0.06479891; // g

export default defineFormula({
  title: 'Water softener size',
  summary:
    'Works out the softener capacity a household needs and how many days pass between regenerations.',
  about:
    'Daily hardness load is the water used times its hardness. Dissolved iron also uses up resin, so each mg/L (ppm) of iron counts as 4 grains per gallon, about 68 mg/L. Above roughly 2 mg/L of iron, a separate iron filter is usually advised. Capacity is the hardness removed between regenerations. A softener’s advertised size is often its maximum at a heavy salt dose, and the usable capacity at an efficient setting is lower. Capacity is in grains in both unit systems, as most softeners are rated; 1,000 grains is about 65 g of calcium carbonate. One German degree is 17.8 mg/L and one French degree is 10 mg/L.',
  tags: [
    'water softener',
    'hard water',
    'water hardness',
    'grains per gallon',
    'regeneration',
    'iron in water',
    'softener capacity',
    'what size water softener',
  ],
  equation:
    'compensated hardness = hardness + 4 gpg × iron (mg/L)\ndaily load = people × water per person × compensated hardness\ncapacity needed = daily load × days between regenerations\ndays = capacity ÷ daily load',
  sources: [
    {
      title: 'Penn State Extension, Water Softening',
      url: 'https://extension.psu.edu/water-softening',
    },
    {
      title: 'Nelsen Corporation, Softener sizing',
      url: 'https://www.nelsencorp.com/tech/softener-sizing',
    },
  ],
  inputs: {
    units: unitsInput('L, mg/L', 'gal, gpg'),
    people: f.integer({ label: 'People in the household', min: 1, max: 1000 }),
    hardness: HARD.need('Water hardness', 1, 5000, {
      us: [0.1, 300],
      help: 'As calcium carbonate. mg/L equals ppm.',
      usHelp: 'Grains per gallon. Divide mg/L or ppm by 17.1.',
    }),
    iron: f.number({
      label: 'Dissolved iron',
      unit: 'mg/L',
      min: 0,
      max: 20,
      default: 0,
      step: 0.1,
    }),
    perPerson: M.liters.def('Water per person per day', 280, 75, 10, 2000, { us: [3, 500] }),
    days: f.number({
      label: 'Target days between regenerations',
      unit: 'days',
      min: 1,
      max: 30,
      default: 7,
    }),
    capacity: f.optional(
      f.number({
        label: 'Usable capacity of a softener',
        unit: 'grains',
        min: 1000,
        max: 1e7,
        help: 'Optional. Grains removed per cycle at your salt setting.',
      }),
    ),
  },
  outputs: {
    needed: f.number({ label: 'Capacity needed', unit: 'grains', decimals: 0 }),
    load: f.number({ label: 'Hardness removed per day', unit: 'grains/day', decimals: 0 }),
    water: M.liters.out('Water used per day', 0),
    compensated: HARD.out('Hardness including iron', 0, { decimals: 1 }),
    level: f.text({ label: 'Hardness class' }),
    between: f.optional(
      f.number({ label: 'Days between regenerations', unit: 'days', decimals: 1 }),
    ),
    treated: M.liters.outOpt('Water treated per cycle', 0),
    note: f.optional(f.text({ label: 'Note on iron' })),
  },
  compute: (i) => {
    const u = i.units;
    const h = HARD.si(i.hardness, u);
    const comp = h + 4 * GPG * i.iron;
    const water = i.people * M.liters.si(i.perPerson, u);
    const load = (water * comp) / 1000;
    const cap = i.capacity === null ? null : i.capacity * GRAIN;
    const g = h / GPG;
    return {
      needed: (load * i.days) / GRAIN,
      load: load / GRAIN,
      water: M.liters.show(water, u),
      compensated: HARD.show(comp, u),
      level:
        g < 1
          ? 'Soft'
          : g <= 3.5
            ? 'Slightly hard'
            : g <= 7
              ? 'Moderately hard'
              : g <= 10.5
                ? 'Hard'
                : 'Very hard',
      between: cap === null ? null : cap / load,
      treated: cap === null ? null : M.liters.show((cap * 1000) / comp, u),
      note: i.iron > 2 ? 'Iron above 2 mg/L usually calls for a separate iron filter.' : null,
    };
  },
  examples: [
    {
      title: 'Penn State example, family of four',
      inputs: { units: 'imperial', people: 4, hardness: 10, capacity: 20000 },
      outputs: { load: 3000, needed: 21000, between: 6.6667, treated: 2000, level: 'Hard' },
      tolerance: 0.001,
    },
    {
      title: 'Well water with iron',
      inputs: { units: 'imperial', people: 3, hardness: 15, iron: 1.5, days: 5 },
      outputs: { compensated: 21, load: 4725, needed: 23625, level: 'Very hard' },
    },
    {
      title: 'Metric household',
      inputs: { people: 4, hardness: 250, capacity: 30000 },
      outputs: { load: 4321.06, needed: 30247.422, between: 6.9427, treated: 7775.869 },
      tolerance: 0.001,
    },
  ],
});
