import { defineFormula, f } from 'formulast';

// Typical BSFC (lb/hp·h) and density (kg/L).
const FUELS = {
  gas: ['Gasoline, naturally aspirated', 0.5, 0.74],
  gasBoost: ['Gasoline, turbo or supercharged', 0.6, 0.74],
  e85: ['E85, naturally aspirated', 0.7, 0.78],
  e85Boost: ['E85, turbo or supercharged', 0.9, 0.78],
  methanol: ['Methanol, naturally aspirated', 1.0, 0.79],
} as const;
type Fuel = keyof typeof FUELS;

export default defineFormula({
  title: 'Fuel injector size',
  summary:
    'Estimates the injector flow and fuel pump capacity an engine needs for a target horsepower.',
  about:
    'Fuel demand is horsepower times brake specific fuel consumption (BSFC), shared among the injectors and scaled up so they never run fully open. Use crank horsepower, which is roughly 10 to 20% above a chassis dyno reading. Typical BSFC is 0.45 to 0.50 for naturally aspirated gasoline, 0.60 to 0.65 with boost, 0.65 to 0.70 for E85, and 0.85 to 0.90 for boosted E85. Boosted methanol engines need more than 1.0, so enter your own figure. Pick the next injector size up at your fuel pressure, and a pump that delivers the flow at that pressure.',
  tags: [
    'fuel injector size',
    'injector calculator',
    'what size injectors',
    'fuel pump size',
    'bsfc',
    'cc/min',
    'lb/hr',
    'e85 injectors',
    'duty cycle',
    'fuel system',
  ],
  equation:
    'fuel flow (lb/h) = hp × BSFC\ninjector flow = fuel flow ÷ (injectors × duty cycle)\ncc/min ≈ lb/h × 10.5\npump flow (L/h) = fuel flow × 0.4536 ÷ density',
  sources: [
    {
      title: 'Holley, How to properly size fuel injectors for your engine',
      url: 'https://www.holley.com/blog/post/how_to_properly_size_fuel_injectors_for_your_engine/',
    },
    {
      title: 'DeatschWerks, Fuel injector calculator',
      url: 'https://www.deatschwerks.com/pages/fuel-injector-calculator',
    },
  ],
  caution:
    'A starting estimate. Undersized injectors or pumps can run an engine lean and damage it, so confirm sizing and tuning with a qualified tuner.',
  inputs: {
    power: f.number({ label: 'Target crank horsepower', unit: 'hp', min: 10, max: 10000 }),
    injectors: f.integer({ label: 'Number of injectors', min: 1, max: 32, default: 8 }),
    fuel: f.choice<Fuel>({
      label: 'Fuel and induction',
      default: 'gas',
      options: Object.fromEntries(Object.entries(FUELS).map(([k, v]) => [k, v[0]])) as Record<
        Fuel,
        string
      >,
    }),
    duty: f.percent({
      label: 'Maximum duty cycle',
      min: 30,
      max: 100,
      default: 80,
      help: 'Keep it at or below 85%. Lower values leave more margin.',
    }),
    bsfc: f.optional(
      f.number({
        label: 'Custom BSFC',
        unit: 'lb/hp·h',
        min: 0.3,
        max: 2.5,
        step: 0.01,
        advanced: true,
        help: 'Overrides the typical value for the chosen fuel.',
      }),
    ),
    owned: f.optional(
      f.number({
        label: 'Flow of injectors you have',
        unit: 'cc/min',
        min: 50,
        max: 10000,
        advanced: true,
        help: 'Optional. Shows the power they support.',
      }),
    ),
  },
  outputs: {
    ccMin: f.number({ label: 'Flow per injector', unit: 'cc/min', decimals: 0 }),
    lbHr: f.number({ label: 'Flow per injector in lb/h', unit: 'lb/h', decimals: 1 }),
    total: f.number({ label: 'Total fuel flow', unit: 'lb/h', decimals: 1 }),
    pumpLph: f.number({ label: 'Minimum pump flow', unit: 'L/h', decimals: 0 }),
    pumpGph: f.number({ label: 'Minimum pump flow in gal/h', unit: 'gal/h', decimals: 1 }),
    bsfcUsed: f.number({ label: 'BSFC used', unit: 'lb/hp·h', decimals: 2 }),
    supported: f.optional(
      f.number({ label: 'Power your injectors support', unit: 'hp', decimals: 0 }),
    ),
  },
  compute: ({ power, injectors, fuel, duty, bsfc, owned }) => {
    const b = bsfc ?? FUELS[fuel][1];
    const total = power * b;
    const lbHr = total / (injectors * (duty / 100));
    const lph = (total * 0.45359237) / FUELS[fuel][2];
    return {
      ccMin: lbHr * 10.5,
      lbHr,
      total,
      pumpLph: lph,
      pumpGph: lph / 3.785411784,
      bsfcUsed: b,
      supported: owned === null ? null : ((owned / 10.5) * injectors * (duty / 100)) / b,
    };
  },
  examples: [
    {
      title: '500 hp V8 on gasoline',
      inputs: { power: 500 },
      outputs: { lbHr: 39.06, ccMin: 410.16, total: 250, pumpLph: 153.2406655 },
      tolerance: 0.01,
    },
    {
      title: 'Turbo four on E85',
      inputs: { power: 400, injectors: 4, fuel: 'e85Boost', duty: 85 },
      outputs: { lbHr: 105.8823529, pumpLph: 209.3503246 },
    },
    {
      title: 'Supercharged V8',
      inputs: { power: 700, fuel: 'gasBoost', owned: 1000 },
      outputs: { ccMin: 689.0625, supported: 1015.873016 },
    },
    {
      title: 'Custom BSFC',
      inputs: { power: 600, injectors: 6, bsfc: 0.55 },
      outputs: { lbHr: 68.75, bsfcUsed: 0.55 },
    },
  ],
});
