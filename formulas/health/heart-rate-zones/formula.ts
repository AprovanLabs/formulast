import { check, defineFormula, f } from 'formulast';

const ZONES = [
  ['1', 'Very light', 50],
  ['2', 'Light', 60],
  ['3', 'Moderate', 70],
  ['4', 'Hard', 80],
  ['5', 'Maximum', 90],
] as const;

export default defineFormula({
  title: 'Heart rate zones',
  summary: 'Splits your heart rate range into five training zones from easy to maximal effort.',
  about:
    'Training zones mark bands of effort between 50% and 100% of your capacity. Give a resting heart rate to use the Karvonen method, which works on the reserve between resting and maximum. Leave it blank to use plain percentages of maximum. A measured maximum is best, since age-based estimates are often off by 10 beats a minute or more. Coaches draw zone boundaries differently, so match the system your plan uses.',
  tags: [
    'karvonen',
    'max heart rate',
    'zone 2',
    'cardio',
    'training zones',
    'heart rate reserve',
    'running',
    'bpm',
    'what are my heart rate zones',
  ],
  equation:
    'Karvonen: target = resting + intensity × (maximum − resting)\nPlain: target = intensity × maximum\nTanaka maximum = 208 − 0.7 × age\nClassic maximum = 220 − age',
  sources: [
    {
      title: 'Tanaka, Monahan and Seals (2001), Age-predicted maximal heart rate revisited',
      url: 'https://doi.org/10.1016/S0735-1097(00)01054-8',
    },
    { title: 'Karvonen, Kentala and Mustala (1957), Ann Med Exp Biol Fenn 35:307–315' },
  ],
  caution:
    'A general fitness guide. Medication and heart conditions change heart rate, so ask a doctor before starting hard training.',
  inputs: {
    age: f.integer({ label: 'Age', unit: 'years', min: 15, max: 100 }),
    resting: f.optional(
      f.number({
        label: 'Resting heart rate',
        unit: 'bpm',
        min: 30,
        max: 120,
        help: 'Taken just after waking. Leave blank to use percentages of maximum.',
      }),
    ),
    measuredMax: f.optional(
      f.number({
        label: 'Measured maximum heart rate',
        unit: 'bpm',
        min: 100,
        max: 230,
        advanced: true,
        help: 'Overrides the estimate from age.',
      }),
    ),
    estimate: f.choice({
      label: 'Estimate maximum with',
      default: 'tanaka',
      advanced: true,
      when: { measuredMax: null },
      options: { tanaka: 'Tanaka (208 − 0.7 × age)', classic: 'Classic (220 − age)' },
    }),
  },
  outputs: {
    zoneTwo: f.text({ label: 'Zone 2, easy endurance' }),
    maxRate: f.number({ label: 'Maximum heart rate', unit: 'bpm', decimals: 0 }),
    method: f.text({ label: 'Method' }),
    zones: f.table({
      label: 'Zones',
      columns: {
        zone: f.text({ label: 'Zone' }),
        effort: f.text({ label: 'Effort' }),
        intensity: f.text({ label: 'Intensity' }),
        low: f.integer({ label: 'From', unit: 'bpm' }),
        high: f.integer({ label: 'To', unit: 'bpm' }),
      },
    }),
  },
  compute: ({ age, resting, measuredMax, estimate }) => {
    const maxRate = measuredMax ?? (estimate === 'tanaka' ? 208 - 0.7 * age : 220 - age);
    check(
      resting === null || resting < maxRate - 20,
      'Resting heart rate should be well below the maximum.',
      'resting',
    );
    const base = resting ?? 0;
    const at = (p: number) => Math.round(base + ((maxRate - base) * p) / 100);
    const zones = ZONES.map(([zone, effort, p]) => ({
      zone,
      effort,
      intensity: `${p}–${p + 10}%`,
      low: at(p),
      high: at(p + 10),
    }));
    return {
      zoneTwo: `${zones[1].low}–${zones[1].high} bpm`,
      maxRate,
      method: resting === null ? 'Percentage of maximum' : 'Karvonen (heart rate reserve)',
      zones,
    };
  },
  examples: [
    {
      title: 'With resting heart rate',
      inputs: { age: 35, resting: 60 },
      outputs: {
        zoneTwo: '134–146 bpm',
        maxRate: 183.5,
        zones: [{ low: 122 }, { low: 134 }, { low: 146 }, { low: 159 }, { low: 171, high: 184 }],
      },
    },
    {
      title: 'Percentage of maximum',
      inputs: { age: 30, estimate: 'classic' },
      outputs: {
        zoneTwo: '114–133 bpm',
        maxRate: 190,
        zones: [{ low: 95 }, { low: 114 }, { low: 133 }, { low: 152 }, { low: 171, high: 190 }],
      },
    },
    {
      title: 'Measured maximum',
      inputs: { age: 50, resting: 70, measuredMax: 180 },
      outputs: { maxRate: 180, zones: [{ low: 125 }, {}, {}, {}, { high: 180 }] },
    },
  ],
  refusals: [{ inputs: { age: 40, resting: 110, measuredMax: 120 }, message: 'well below' }],
});
