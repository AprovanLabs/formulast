import { defineFormula, f } from 'formulast';
import { materialInputs, materialValue } from '../_shared/materials';

const ALPHA = {
  steel: ['Steel', 12],
  stainless: ['Stainless steel', 17],
  aluminum: ['Aluminum', 23],
  copper: ['Copper', 17],
  brass: ['Brass', 19],
  concrete: ['Concrete', 12],
  glass: ['Window glass', 9],
  borosilicate: ['Borosilicate glass', 3.3],
  pvc: ['PVC', 52],
  invar: ['Invar', 1.2],
} as const;

export default defineFormula({
  title: 'Thermal expansion',
  summary: 'Finds how much a solid grows or shrinks as its temperature changes.',
  about:
    'Most solids lengthen in proportion to their length and the rise in temperature. The coefficients listed are typical values near room temperature and vary with the exact alloy or grade. Area and volume changes assume the material expands equally in every direction and is free to move. A negative result means contraction.',
  tags: [
    'thermal expansion',
    'expansion coefficient',
    'expansion gap',
    'contraction',
    'temperature',
    'heat',
    'how much will it expand',
  ],
  equation: 'ΔL = α·L·ΔT\nΔA ≈ 2·α·A·ΔT\nΔV ≈ 3·α·V·ΔT',
  inputs: {
    length: f.number({ label: 'Original length', unit: 'm', min: 1e-6, max: 1e6 }),
    change: f.number({
      label: 'Temperature change',
      unit: '°C',
      min: -1000,
      max: 2000,
      help: 'Negative for cooling.',
    }),
    ...materialInputs(ALPHA, 'steel', 'µm/(m·K)', 'Custom expansion coefficient', -100, 500),
  },
  outputs: {
    growth: f.number({ label: 'Change in length', unit: 'mm' }),
    final: f.number({ label: 'Final length', unit: 'm', decimals: 5 }),
    inches: f.number({ label: 'Change in inches', unit: 'in' }),
    linear: f.percent({ label: 'Length change', decimals: 4 }),
    area: f.percent({ label: 'Area change', decimals: 4 }),
    volume: f.percent({ label: 'Volume change', decimals: 4 }),
  },
  compute: ({ length, change, material, custom }) => {
    const strain = materialValue(ALPHA, material, custom) * 1e-6 * change;
    const d = length * strain;
    return {
      growth: d * 1000,
      final: length + d,
      inches: d / 0.0254,
      linear: strain * 100,
      area: strain * 200,
      volume: strain * 300,
    };
  },
  examples: [
    {
      title: 'Steel rail in summer',
      inputs: { length: 25, change: 40 },
      outputs: { growth: 12, final: 25.012 },
    },
    {
      title: 'Aluminum bar',
      inputs: { length: 1, change: 100, material: 'aluminum' },
      outputs: { growth: 2.3, area: 0.46, volume: 0.69 },
    },
    {
      title: 'Copper pipe cooling',
      inputs: { length: 10, change: -20, material: 'copper' },
      outputs: { growth: -3.4 },
    },
    {
      title: 'Custom material',
      inputs: { length: 2, change: 50, material: 'custom', custom: 30 },
      outputs: { growth: 3, linear: 0.15 },
    },
  ],
});
