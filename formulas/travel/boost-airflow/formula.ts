import { check, defineFormula, f } from 'formulast';

const R = 639.6;

export default defineFormula({
  title: 'Boost airflow',
  summary:
    'Estimates the airflow, boost, and compressor pressure ratio a turbocharged engine needs for a power target.',
  about:
    'This follows Garrett’s method for picking an operating point on a compressor map. Airflow comes from flywheel horsepower, air-fuel ratio, and fuel consumption. The manifold pressure needed to push that air through the engine depends on displacement, engine speed, volumetric efficiency, and intake temperature. Pressure losses in the intercooler piping and air filter raise the ratio the compressor must deliver. You can also start from a boost level to estimate power. For twin turbos, halve the airflow per compressor. The method assumes a four-stroke gasoline engine.',
  tags: [
    'turbo sizing',
    'boost calculator',
    'pressure ratio',
    'airflow',
    'compressor map',
    'how much boost do i need',
    'how much hp from boost',
    'mass air flow',
    'turbocharger',
    'supercharger',
  ],
  equation:
    'airflow (lb/min) = hp × A/F × BSFC ÷ 60\nMAP (psia) = airflow × 639.6 × (460 + °F) ÷ (VE × rpm/2 × in³)\nboost = MAP − ambient\npressure ratio = (MAP + piping loss) ÷ (ambient − inlet loss)',
  sources: [
    {
      title: 'Garrett Motion, Turbo Tech 103 (Expert): Compressor mapping',
      url: 'https://www.garrettmotion.com/wp-content/uploads/2019/10/GAM_Turbo-Tech-103_Expert-1.pdf',
    },
  ],
  caution:
    'An estimate for early planning. Confirm turbo choice and safe boost limits with the turbo maker and a qualified tuner.',
  headline: { mode: { boost: 'powerOut' } },
  inputs: {
    mode: f.choice({
      label: 'Start from',
      default: 'power',
      options: { power: 'A power target', boost: 'A boost level' },
    }),
    power: f.optional(
      f.number({
        label: 'Target flywheel horsepower',
        unit: 'hp',
        min: 20,
        max: 5000,
        when: { mode: 'power' },
      }),
    ),
    boost: f.optional(
      f.number({
        label: 'Boost on the gauge',
        unit: 'psi',
        min: 0,
        max: 100,
        when: { mode: 'boost' },
      }),
    ),
    units: f.choice({
      label: 'Displacement unit',
      default: 'l',
      options: { l: 'Liters', ci: 'Cubic inches' },
    }),
    displacement: f.number({
      label: 'Engine displacement',
      unit: 'L',
      min: 0.3,
      max: 1000,
      step: 0.1,
      follows: { units: { ci: { unit: 'in³', step: 1 } } },
    }),
    rpm: f.number({ label: 'Engine speed at peak power', unit: 'rpm', min: 1000, max: 15000 }),
    ve: f.percent({
      label: 'Volumetric efficiency',
      min: 50,
      max: 130,
      default: 92,
      help: 'About 95 to 99% for modern four-valve heads and 88 to 95% for two-valve heads.',
    }),
    temp: f.number({
      label: 'Intake manifold temperature',
      unit: '°F',
      min: 0,
      max: 400,
      default: 130,
      help: 'Typically 100 to 130 °F with an intercooler and 175 to 300 °F without.',
    }),
    afr: f.number({
      label: 'Air-fuel ratio',
      min: 8,
      max: 16,
      step: 0.1,
      default: 12,
      advanced: true,
    }),
    bsfc: f.number({
      label: 'BSFC',
      unit: 'lb/hp·h',
      min: 0.35,
      max: 1,
      step: 0.01,
      default: 0.55,
      advanced: true,
      help: 'Usually 0.50 to 0.60 for turbocharged gasoline engines.',
    }),
    ambient: f.number({
      label: 'Ambient pressure',
      unit: 'psia',
      min: 8,
      max: 16,
      step: 0.1,
      default: 14.7,
      advanced: true,
      help: '14.7 at sea level, about 12.4 at 5,000 ft.',
    }),
    pipingLoss: f.number({
      label: 'Loss from compressor to manifold',
      unit: 'psi',
      min: 0,
      max: 10,
      step: 0.1,
      default: 2,
      advanced: true,
    }),
    inletLoss: f.number({
      label: 'Loss before the compressor',
      unit: 'psi',
      min: 0,
      max: 5,
      step: 0.1,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    boostOut: f.number({ label: 'Boost', unit: 'psi', decimals: 1 }),
    powerOut: f.number({ label: 'Flywheel horsepower', unit: 'hp', decimals: 0 }),
    airflow: f.number({ label: 'Airflow', unit: 'lb/min', decimals: 1 }),
    pressureRatio: f.number({ label: 'Compressor pressure ratio', decimals: 2 }),
    map: f.number({ label: 'Manifold absolute pressure', unit: 'psia', decimals: 1 }),
    discharge: f.number({ label: 'Compressor outlet pressure', unit: 'psia', decimals: 1 }),
    boostBar: f.number({ label: 'Boost in bar', unit: 'bar', decimals: 2 }),
    airflowKg: f.number({ label: 'Airflow in kg/s', unit: 'kg/s', decimals: 3 }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const ci = i.units === 'l' ? (i.displacement * 1000) / 16.387064 : i.displacement;
    check(
      ci >= 15 && ci <= 1500,
      i.units === 'l'
        ? 'Enter a displacement from 0.3 to 24 liters.'
        : 'Enter a displacement from 15 to 1,000 cubic inches.',
      'displacement',
    );
    const perHp = (i.afr * i.bsfc) / 60;
    const psiPerFlow = (R * (460 + i.temp)) / ((i.ve / 100) * (i.rpm / 2) * ci);
    let flow: number;
    if (i.mode === 'power') {
      check(i.power !== null, 'Enter the target horsepower.', 'power');
      flow = i.power * perHp;
    } else {
      check(i.boost !== null, 'Enter the boost level.', 'boost');
      flow = (i.boost + i.ambient) / psiPerFlow;
    }
    const map = flow * psiPerFlow;
    const boost = map - i.ambient;
    const discharge = map + i.pipingLoss;
    const pr = discharge / (i.ambient - i.inletLoss);
    return {
      boostOut: boost,
      powerOut: flow / perHp,
      airflow: flow,
      pressureRatio: pr,
      map,
      discharge,
      boostBar: boost * 0.0689475729,
      airflowKg: (flow * 0.45359237) / 60,
      note:
        boost < 0
          ? 'This target needs no boost.'
          : pr > 4
            ? 'A pressure ratio above 4 is near or past the limit of a single turbo.'
            : null,
    };
  },
  examples: [
    {
      title: '400 hp from a 2.0-liter four',
      inputs: { power: 400, displacement: 2, rpm: 7200 },
      outputs: { airflow: 44, map: 41.1, boostOut: 26.4, discharge: 43.1, pressureRatio: 3.14 },
      tolerance: 0.06,
    },
    {
      title: '400 hp from a 5.0-liter V8',
      inputs: { power: 400, displacement: 4.942, rpm: 6000, ve: 85 },
      outputs: { map: 21.6, boostOut: 6.9, pressureRatio: 1.72 },
      tolerance: 0.06,
    },
    {
      title: '600 hp at altitude',
      inputs: { power: 600, units: 'ci', displacement: 350, rpm: 6500, ve: 90, ambient: 12.4 },
      outputs: { airflow: 66.0, map: 24.32822857, pressureRatio: 2.309493734 },
    },
    {
      title: 'Power from 15.3 psi',
      inputs: { mode: 'boost', boost: 15.3, displacement: 2.5, rpm: 7000, ve: 95, temp: 120 },
      outputs: { airflow: 41.02185683, powerOut: 372.9259712, map: 30 },
    },
  ],
  refusals: [{ inputs: { displacement: 2, rpm: 7000 }, message: 'target horsepower' }],
});
