import { check, defineFormula, f } from 'formulast';

function tire(text: string, field: string) {
  const m =
    /^\s*(?:P|LT)?\s*(\d{3})\s*\/\s*(\d{2}(?:\.\d)?)\s*[-/ ]?\s*(?:Z?R|D|B|-)?\s*F?\s*(\d{2}(?:\.\d)?)\s*(?:C|LT)?\s*$/i.exec(
      text,
    );
  check(m, 'Write the size like 205/55R16: width, aspect ratio, and rim diameter.', field);
  const [width, aspect, rim] = [+m[1], +m[2], +m[3]];
  check(
    width >= 100 && width <= 500 && aspect >= 20 && aspect <= 95 && rim >= 10 && rim <= 30,
    'That size is outside the usual range for car and light truck tires.',
    field,
  );
  const wall = (width * aspect) / 100;
  const rimMm = rim * 25.4;
  const diameter = rimMm + 2 * wall;
  return { width, wall, rimMm, diameter, circumference: Math.PI * diameter };
}

export default defineFormula({
  title: 'Tire size comparison',
  summary:
    'Compares two tire sizes and shows the change in diameter and the effect on the speedometer.',
  about:
    'In a size such as 205/55R16, the tire is 205 mm wide, the sidewall is 55% of that width, and it fits a 16-inch rim. Dimensions here are nominal geometry. A common guideline is to stay within about 3% of the original diameter. Larger tires make the speedometer read low.',
  tags: [
    'tire size',
    'tyre size',
    'wheel size',
    'speedometer error',
    'plus sizing',
    'tire diameter',
    'aspect ratio',
    'rim',
    'will these tires fit',
  ],
  equation:
    'sidewall = width × aspect ratio ÷ 100\ndiameter = rim × 25.4 + 2 × sidewall\ntrue speed = indicated speed × new diameter ÷ old diameter',
  caution:
    'Nominal sizes only. Check load rating, clearance, and the vehicle maker’s approved sizes before changing tires.',
  inputs: {
    original: f.text({ label: 'Current tire size', maxLength: 20, help: 'For example 205/55R16.' }),
    replacement: f.text({ label: 'New tire size', maxLength: 20 }),
    speed: f.number({
      label: 'Speedometer reading',
      min: 0,
      max: 400,
      default: 60,
      help: 'In mph or km/h. The true speed uses the same unit.',
    }),
  },
  outputs: {
    diameterChange: f.percent({ label: 'Change in diameter', decimals: 2 }),
    trueSpeed: f.number({ label: 'True speed at that reading', decimals: 1 }),
    verdict: f.text({ label: 'Fit guideline' }),
    clearance: f.number({ label: 'Change in ride height', unit: 'mm', decimals: 1 }),
    comparison: f.table({
      label: 'Dimensions',
      columns: {
        measure: f.text({ label: 'Measure' }),
        current: f.number({ label: 'Current', decimals: 1 }),
        next: f.number({ label: 'New', decimals: 1 }),
        change: f.number({ label: 'Change', decimals: 1 }),
      },
    }),
  },
  compute: ({ original, replacement, speed }) => {
    const a = tire(original, 'original');
    const b = tire(replacement, 'replacement');
    const k = b.diameter / a.diameter;
    const diameterChange = (k - 1) * 100;
    const row = (measure: string, fn: (t: typeof a) => number) => ({
      measure,
      current: fn(a),
      next: fn(b),
      change: fn(b) - fn(a),
    });
    return {
      diameterChange,
      trueSpeed: speed * k,
      verdict:
        Math.abs(diameterChange) <= 3
          ? 'Within the usual 3% guideline'
          : 'Beyond the usual 3% guideline',
      clearance: (b.diameter - a.diameter) / 2,
      comparison: [
        row('Diameter (mm)', (t) => t.diameter),
        row('Diameter (in)', (t) => t.diameter / 25.4),
        row('Width (mm)', (t) => t.width),
        row('Sidewall (mm)', (t) => t.wall),
        row('Rim (mm)', (t) => t.rimMm),
        row('Circumference (mm)', (t) => t.circumference),
        row('Revolutions per km', (t) => 1e6 / t.circumference),
        row('Revolutions per mile', (t) => 1609344 / t.circumference),
      ],
    };
  },
  examples: [
    {
      title: 'Plus one sizing',
      inputs: { original: '205/55R16', replacement: '225/45R17', speed: 100 },
      outputs: {
        diameterChange: 0.379807,
        trueSpeed: 100.379807,
        comparison: [
          { current: 631.9, next: 634.3 },
          {},
          {},
          {},
          {},
          {},
          { current: 503.7346 },
          {},
        ],
      },
      tolerance: 0.0001,
    },
    {
      title: 'Larger truck tires',
      inputs: { original: 'P265/70R17', replacement: 'LT285/75R17', speed: 60 },
      outputs: { trueSpeed: 64.22272, verdict: 'Beyond the usual 3% guideline', clearance: 28.25 },
    },
  ],
  refusals: [
    { inputs: { original: '31x10.5R15', replacement: '225/45R17' }, message: '205/55R16' },
  ],
});
