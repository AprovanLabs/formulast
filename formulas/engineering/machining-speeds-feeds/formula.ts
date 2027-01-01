import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Machining speeds and feeds',
  summary:
    'Turns cutting speed and chip load into spindle rpm and table feed for milling or drilling.',
  about:
    'Tool makers publish a cutting speed for each material and a chip load per tooth. This converts them into the numbers a machine takes. If the spindle can’t reach the ideal rpm, set a limit and the feed drops to keep the same chip load. As a rough start for carbide in aluminum try 200 to 300 m/min, and in mild steel 100 to 150 m/min; high-speed steel runs at about a third of that.',
  tags: [
    'speeds and feeds',
    'cnc',
    'milling',
    'chip load',
    'spindle speed',
    'feed rate',
    'sfm',
    'machining',
    'rpm',
    'what spindle speed should i use',
  ],
  equation:
    'rpm = 1000 × Vc ÷ (π × D)  (m/min, mm)\nrpm = 12 × SFM ÷ (π × D)  (ft/min, in)\nfeed = rpm × teeth × chip load',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric (mm, m/min)', imperial: 'Inch (in, SFM)' },
    }),
    diameter: f.number({
      label: 'Tool diameter',
      min: 0.005,
      max: 1000,
      unit: 'mm',
      step: 0.5,
      follows: { units: { imperial: { unit: 'in', step: 0.0625 } } },
    }),
    cuttingSpeed: f.number({
      label: 'Cutting speed',
      min: 0.5,
      max: 20000,
      unit: 'm/min',
      follows: { units: { imperial: { label: 'Cutting speed (SFM)', unit: 'ft/min' } } },
    }),
    chipLoad: f.number({
      label: 'Chip load per tooth',
      min: 0.0001,
      max: 5,
      unit: 'mm',
      step: 0.01,
      follows: { units: { imperial: { unit: 'in', step: 0.0005 } } },
    }),
    flutes: f.integer({ label: 'Flutes (teeth)', min: 1, max: 100, default: 2 }),
    maxRpm: f.optional(f.number({ label: 'Spindle limit', unit: 'rpm', min: 10, max: 500000 })),
  },
  outputs: {
    rpm: f.number({ label: 'Spindle speed', unit: 'rpm', decimals: 0 }),
    feed: f.number({ label: 'Feed rate', unit: 'mm/min', decimals: 1 }),
    feedImperial: f.number({ label: 'Feed rate in in/min', unit: 'in/min', decimals: 2 }),
    ideal: f.number({ label: 'Ideal spindle speed', unit: 'rpm', decimals: 0 }),
    surface: f.number({ label: 'Actual cutting speed', unit: 'm/min', decimals: 1 }),
    sfm: f.number({ label: 'Actual cutting speed in SFM', unit: 'ft/min', decimals: 0 }),
  },
  compute: ({ units, diameter, cuttingSpeed, chipLoad, flutes, maxRpm }) => {
    const inch = units === 'imperial';
    const d = inch ? diameter * 25.4 : diameter;
    const vc = inch ? cuttingSpeed * 0.3048 : cuttingSpeed;
    const fz = inch ? chipLoad * 25.4 : chipLoad;
    const ideal = (vc * 1000) / (Math.PI * d);
    const rpm = maxRpm === null ? ideal : Math.min(ideal, maxRpm);
    const feed = rpm * flutes * fz;
    const surface = (rpm * Math.PI * d) / 1000;
    return { rpm, feed, feedImperial: feed / 25.4, ideal, surface, sfm: surface / 0.3048 };
  },
  examples: [
    {
      title: '10 mm end mill in aluminum',
      inputs: { diameter: 10, cuttingSpeed: 250, chipLoad: 0.05, flutes: 3 },
      outputs: { rpm: 7957.74715, feed: 1193.66207 },
    },
    {
      title: 'Half-inch cutter, limited spindle',
      inputs: {
        units: 'imperial',
        diameter: 0.5,
        cuttingSpeed: 600,
        chipLoad: 0.002,
        flutes: 4,
        maxRpm: 4000,
      },
      outputs: { ideal: 4583.66236, rpm: 4000, feedImperial: 32, sfm: 523.598776 },
    },
  ],
});
