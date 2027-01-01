import { defineFormula, f } from 'formulast';
import { CODATA, celsius, R } from '../_shared/chem';

export default defineFormula({
  title: 'Osmotic pressure',
  summary: 'Estimates the pressure needed to stop water flowing into a solution across a membrane.',
  about:
    'When a membrane lets water through but holds back dissolved particles, water tends to flow toward the more concentrated side. Osmotic pressure is the push that would stop that flow. The van ’t Hoff equation treats the solution as ideal and dilute. Use 1 particle per formula unit for sugar and 2 for table salt; real salt solutions behave as if the factor were slightly lower.',
  tags: [
    'osmotic pressure',
    'osmosis',
    'vant hoff',
    'osmolarity',
    'colligative properties',
    'membrane',
    'solution',
    'what is the osmotic pressure',
  ],
  equation: 'Π = i·c·R·T\nh = Π ÷ (ρ·g)',
  sources: [CODATA],
  inputs: {
    concentration: f.number({ label: 'Concentration', unit: 'mol/L', min: 0, max: 20 }),
    particles: f.number({
      label: 'Particles per formula unit (i)',
      min: 1,
      max: 10,
      default: 1,
      help: '1 for sugar, 2 for table salt.',
    }),
    temperature: celsius(),
  },
  outputs: {
    kpa: f.number({ label: 'Osmotic pressure', unit: 'kPa' }),
    atm: f.number({ label: 'In atmospheres', unit: 'atm' }),
    bar: f.number({ label: 'In bar', unit: 'bar' }),
    osmolarity: f.number({ label: 'Osmolarity', unit: 'osmol/L' }),
    column: f.number({ label: 'Equivalent height of water', unit: 'm' }),
  },
  compute: ({ concentration, particles, temperature }) => {
    const osmolarity = concentration * particles;
    const kpa = osmolarity * R * (temperature + 273.15);
    return {
      kpa,
      atm: kpa / 101.325,
      bar: kpa / 100,
      osmolarity,
      column: (kpa * 1000) / (1000 * 9.80665),
    };
  },
  examples: [
    {
      title: 'Dilute salt water at 37 °C',
      inputs: { concentration: 0.15, particles: 2, temperature: 37 },
      outputs: { kpa: 773.619, atm: 7.63503, osmolarity: 0.3 },
      tolerance: 0.001,
    },
    {
      title: 'Sugar solution at 25 °C',
      inputs: { concentration: 0.1, particles: 1, temperature: 25 },
      outputs: { bar: 2.47896, kpa: 247.896 },
      tolerance: 0.001,
    },
  ],
});
