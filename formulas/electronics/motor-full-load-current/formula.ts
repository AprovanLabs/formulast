import { defineFormula, f } from 'formulast';

const KW_PER_HP = 0.7457;

export default defineFormula({
  title: 'Motor full-load current',
  summary:
    'Estimates the current a motor draws from its shaft power, supply voltage, and efficiency.',
  about:
    'A motor’s rated power is what it delivers at the shaft. Losses inside it and, for AC motors, a power factor below one both raise the current it draws. Use the efficiency and power factor from the nameplate or datasheet when you have them; the defaults suit a mid-sized three-phase induction motor, and small single-phase motors are often much less efficient. Starting current is typically several times higher. Prefer the nameplate current when the motor is in front of you.',
  tags: [
    'motor current',
    'full load amps',
    'fla',
    'hp to amps',
    'kw to amps',
    'electric motor',
    'three phase motor',
    'motor efficiency',
    'how many amps does a motor draw',
  ],
  equation:
    'P in = P out ÷ η\nthree phase: I = P in ÷ (√3 × V × PF)\nsingle phase: I = P in ÷ (V × PF)\nDC: I = P in ÷ V\n1 hp = 0.7457 kW',
  sources: [
    {
      title: 'US Department of Energy, Determining Electric Motor Load and Efficiency',
      url: 'https://www.energy.gov/sites/prod/files/2014/04/f15/10097517.pdf',
    },
  ],
  caution:
    'An estimate. Codes such as the NEC require their own table currents for sizing motor conductors and protection. Have a qualified electrician do that work.',
  inputs: {
    supply: f.choice({
      label: 'Supply',
      default: 'three',
      options: { three: 'Three-phase AC', single: 'Single-phase AC', dc: 'DC' },
    }),
    unit: f.choice({
      label: 'Power unit',
      default: 'hp',
      options: { hp: 'Horsepower', kw: 'Kilowatts' },
    }),
    power: f.number({
      label: 'Rated output power',
      unit: 'hp',
      min: 0.01,
      max: 100000,
      follows: { unit: { kw: { unit: 'kW' } } },
    }),
    voltage: f.number({
      label: 'Line-to-line voltage',
      unit: 'V',
      min: 1,
      max: 50000,
      follows: {
        supply: { single: { label: 'Supply voltage' }, dc: { label: 'Supply voltage' } },
      },
    }),
    efficiency: f.percent({
      label: 'Efficiency',
      min: 10,
      max: 100,
      default: 90,
      follows: { supply: { single: { default: 75 }, dc: { default: 85 } } },
    }),
    powerFactor: f.number({
      label: 'Power factor',
      min: 0.2,
      max: 1,
      step: 0.01,
      default: 0.85,
      when: { supply: ['three', 'single'] },
    }),
    margin: f.percent({
      label: 'Conductor sizing margin',
      min: 100,
      max: 200,
      default: 125,
      advanced: true,
      help: 'The NEC sizes conductors for one continuous-duty motor at 125% of full-load current.',
    }),
  },
  outputs: {
    current: f.number({ label: 'Full-load current', unit: 'A', decimals: 2 }),
    sizing: f.number({ label: 'Current with sizing margin', unit: 'A', decimals: 2 }),
    input: f.number({ label: 'Electrical input power', unit: 'kW' }),
    output: f.number({ label: 'Shaft output power', unit: 'kW' }),
    apparent: f.optional(f.number({ label: 'Apparent power', unit: 'kVA' })),
    losses: f.number({ label: 'Losses in the motor', unit: 'kW' }),
  },
  compute: ({ supply, unit, power, voltage, efficiency, powerFactor, margin }) => {
    const output = unit === 'hp' ? power * KW_PER_HP : power;
    const input = output / (efficiency / 100);
    const dc = supply === 'dc';
    const apparent = dc ? input : input / powerFactor;
    const k = supply === 'three' ? Math.sqrt(3) : 1;
    const current = (apparent * 1000) / (k * voltage);
    return {
      current,
      sizing: (current * margin) / 100,
      input,
      output,
      apparent: dc ? null : apparent,
      losses: input - output,
    };
  },
  examples: [
    {
      title: '10 hp three-phase motor at 460 V',
      inputs: { power: 10, voltage: 460 },
      outputs: {
        current: 12.2344443,
        input: 8.28555556,
        output: 7.457,
        apparent: 9.74771242,
        losses: 0.828555556,
      },
    },
    {
      title: '1.1 kW single-phase pump',
      inputs: {
        supply: 'single',
        unit: 'kw',
        power: 1.1,
        voltage: 230,
        efficiency: 80,
        powerFactor: 0.9,
      },
      outputs: { current: 6.64251208 },
    },
    {
      title: '2 kW DC motor at 48 V',
      inputs: { supply: 'dc', unit: 'kw', power: 2, voltage: 48 },
      outputs: { current: 49.0196078, apparent: null },
    },
  ],
});
