import { defineFormula, f } from 'formulast';

const len = {
  unit: 'in',
  follows: { units: { metric: { unit: 'mm', step: 0.1 } } },
};

export default defineFormula({
  title: 'Engine displacement',
  summary:
    'Works out engine displacement from bore, stroke, and cylinder count, with mean piston speed.',
  about:
    'Displacement is the volume all pistons sweep in one stroke. The bore-to-stroke ratio describes the shape: above 1 is oversquare, which favors higher revs, and below 1 is undersquare. Mean piston speed is a common gauge of mechanical stress. Many road engines stay below about 20 m/s (3,900 ft/min) at redline. Rotary engines are measured differently and are not covered.',
  tags: [
    'engine displacement',
    'cubic inches',
    'bore and stroke',
    'engine size',
    'liters to cubic inches',
    'mean piston speed',
    'cc',
    'how many cubic inches',
    'oversquare',
    'engine',
  ],
  equation:
    'displacement = π/4 × bore² × stroke × cylinders\nmean piston speed = 2 × stroke × rpm ÷ 60',
  headline: { units: { metric: 'liters' } },
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'us',
      options: { us: 'Inches', metric: 'Millimeters' },
    }),
    bore: f.number({ label: 'Bore', ...len, min: 1, max: 500, step: 0.001 }),
    stroke: f.number({ label: 'Stroke', ...len, min: 1, max: 500, step: 0.001 }),
    cylinders: f.integer({ label: 'Cylinders', min: 1, max: 32, default: 8 }),
    rpm: f.number({
      label: 'Engine speed for piston speed',
      unit: 'rpm',
      min: 100,
      max: 25000,
      default: 6000,
    }),
  },
  outputs: {
    cubicInches: f.number({ label: 'Displacement', unit: 'in³', decimals: 1 }),
    liters: f.number({ label: 'Displacement in liters', unit: 'L', decimals: 2 }),
    cc: f.number({ label: 'Displacement in cc', unit: 'cc', decimals: 0 }),
    perCylinder: f.number({ label: 'Per cylinder', unit: 'cc', decimals: 1 }),
    ratio: f.number({ label: 'Bore-to-stroke ratio', decimals: 3 }),
    shape: f.text({ label: 'Cylinder shape' }),
    pistonFpm: f.number({ label: 'Mean piston speed', unit: 'ft/min', decimals: 0 }),
    pistonMs: f.number({ label: 'Mean piston speed in m/s', unit: 'm/s', decimals: 1 }),
  },
  compute: ({ units, bore, stroke, cylinders, rpm }) => {
    const k = units === 'us' ? 25.4 : 1;
    const b = bore * k;
    const s = stroke * k;
    const one = ((Math.PI / 4) * b * b * s) / 1000;
    const cc = one * cylinders;
    const ratio = b / s;
    const ms = ((2 * s) / 1000) * (rpm / 60);
    return {
      cubicInches: cc / 16.387064,
      liters: cc / 1000,
      cc,
      perCylinder: one,
      ratio,
      shape: Math.abs(ratio - 1) < 0.005 ? 'Square' : ratio > 1 ? 'Oversquare' : 'Undersquare',
      pistonFpm: (ms * 60) / 0.3048,
      pistonMs: ms,
    };
  },
  examples: [
    {
      title: 'Classic 350 V8',
      inputs: { bore: 4, stroke: 3.48, cylinders: 8 },
      outputs: {
        cubicInches: 349.8477579,
        liters: 5.732977599,
        pistonFpm: 3480,
        shape: 'Oversquare',
      },
    },
    {
      title: 'Square 2.0-liter four',
      inputs: { units: 'metric', bore: 86, stroke: 86, cylinders: 4, rpm: 7000 },
      outputs: { cc: 1998.228857, shape: 'Square', pistonMs: 20.06666667 },
    },
    {
      title: 'Long-stroke six',
      inputs: { units: 'metric', bore: 82, stroke: 94.6, cylinders: 6 },
      outputs: { cc: 2997.505391, shape: 'Undersquare' },
    },
  ],
});
