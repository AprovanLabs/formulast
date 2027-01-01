import { defineFormula, f } from 'formulast';
import { MM_PER_IN, measure, result, unitsField } from '../_shared/shop';

const K = { mig: 0.8, stick: 0.8, fcaw: 0.8, tig: 0.6, plasma: 0.6, saw: 1, none: 1 };

export default defineFormula({
  title: 'Weld heat input',
  summary:
    'Works out arc energy and heat input per length of weld from current, voltage, and speed.',
  about:
    'Arc energy is the electrical energy delivered per length of weld. Heat input in the European sense multiplies it by a thermal efficiency factor for the process: 1.0 for submerged arc, 0.8 for MIG/MAG, flux-cored, and stick, and 0.6 for TIG and plasma. Many American codes call the unadjusted arc energy “heat input”, so US units default to no adjustment. Pick a process factor there if your procedure applies one. Both figures are shown. Use steady measured values, ideally voltage taken near the arc. Pulsed and waveform-controlled welding needs instantaneous energy from the power source. Laser and electron beam welding are not covered.',
  tags: [
    'arc energy',
    'heat input',
    'welding',
    'kj/mm',
    'kj/in',
    'wps',
    'travel speed',
    'how to calculate heat input',
  ],
  equation: 'AE (kJ per length) = V × I × 60 ÷ (1000 × speed per minute)\nHI = k × AE',
  sources: [
    {
      title: 'TWI: What is the difference between heat input and arc energy?',
      url: 'https://www.twi-global.com/technical-knowledge/faqs/faq-what-is-the-difference-between-heat-input-and-arc-energy',
    },
    { title: 'EN 1011-1 and ISO/TR 17671-1, thermal efficiency factors' },
  ],
  caution:
    'Compare against the definition and limits in your qualified welding procedure. Equal heat input alone doesn’t guarantee the same weld properties.',
  inputs: {
    units: unitsField('Metric (mm/min, kJ/mm)', 'US (in/min, kJ/in)'),
    current: f.number({ label: 'Current', unit: 'A', min: 1, max: 3000 }),
    voltage: f.number({ label: 'Voltage', unit: 'V', min: 1, max: 100 }),
    speed: measure('Travel speed', ['mm/min', 'in/min', MM_PER_IN], 10, 10000),
    method: f.choice({
      label: 'Welding process',
      default: 'mig',
      follows: { units: { us: { default: 'none' } } },
      options: {
        mig: 'MIG/MAG, GMAW (0.8)',
        stick: 'Stick, MMA/SMAW (0.8)',
        fcaw: 'Flux-cored, FCAW (0.8)',
        tig: 'TIG, GTAW (0.6)',
        plasma: 'Plasma arc (0.6)',
        saw: 'Submerged arc, SAW (1.0)',
        none: 'No adjustment (many US codes)',
      },
      help: 'The number is the thermal efficiency factor.',
    }),
    limit: f.optional(
      measure('Maximum allowed', ['kJ/mm', 'kJ/in', 1 / MM_PER_IN], 0.05, 20, {
        help: 'Compared with the heat input shown first.',
      }),
    ),
  },
  outputs: {
    heat: result('Heat input', 'kJ/mm', 'kJ/in', 3, 2),
    arc: result('Arc energy (unadjusted)', 'kJ/mm', 'kJ/in', 3, 2),
    other: result('Heat input in other units', 'kJ/in', 'kJ/mm', 2, 3),
    factor: f.number({ label: 'Efficiency factor', decimals: 1 }),
    power: f.number({ label: 'Arc power', unit: 'kW', decimals: 2 }),
    verdict: f.optional(f.text({ label: 'Against the limit' })),
    minSpeed: f.optional(result('Slowest travel speed for the limit', 'mm/min', 'in/min', 1)),
  },
  compute: ({ units, current, voltage, speed, method, limit }) => {
    const k = K[method];
    const perMin = (voltage * current * 60) / 1000;
    const arc = perMin / speed;
    const heat = k * arc;
    return {
      heat,
      arc,
      other: units === 'us' ? heat / MM_PER_IN : heat * MM_PER_IN,
      factor: k,
      power: (voltage * current) / 1000,
      verdict:
        limit === null
          ? null
          : heat <= limit * (1 + 1e-12)
            ? 'Heat input is within the limit'
            : 'Heat input is over the limit',
      minSpeed: limit === null ? null : (k * perMin) / limit,
    };
  },
  examples: [
    {
      title: 'MAG weld at 260 A',
      inputs: { current: 260, voltage: 28, speed: 350, limit: 1.5 },
      outputs: {
        heat: 0.9984,
        arc: 1.248,
        other: 25.35936,
        power: 7.28,
        minSpeed: 232.96,
        verdict: 'Heat input is within the limit',
      },
    },
    {
      title: 'TIG weld',
      inputs: { current: 160, voltage: 25, speed: 240, method: 'tig', limit: 0.5 },
      outputs: {
        heat: 0.6,
        arc: 1,
        other: 15.24,
        power: 4,
        minSpeed: 288,
        verdict: 'Heat input is over the limit',
      },
    },
    {
      title: 'US procedure without adjustment',
      inputs: { units: 'us', current: 200, voltage: 24, speed: 10 },
      outputs: { heat: 28.8, arc: 28.8, other: 1.133858268, power: 4.8 },
    },
    {
      title: 'Submerged arc',
      inputs: { current: 600, voltage: 30, speed: 500, method: 'saw' },
      outputs: { heat: 2.16, arc: 2.16, other: 54.864, power: 18 },
    },
  ],
});
