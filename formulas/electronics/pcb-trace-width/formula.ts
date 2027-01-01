import { defineFormula, f } from 'formulast';

const MIL = 0.0254;

export default defineFormula({
  title: 'PCB trace width',
  summary: 'Estimates the copper trace width that carries a current within a set temperature rise.',
  about:
    'Uses the curve fit to the IPC-2221 charts that most trace calculators share. Inner layers get half the current of outer ones for the same copper, a conservative legacy assumption that the newer IPC-2152 relaxes. The charts behind the fit cover up to 35 A, 10 to 100 °C rise, 0.5 to 3 oz copper, and widths up to 400 mil. Add margin for vias, nearby heat, and enclosed boards.',
  tags: [
    'pcb',
    'trace width',
    'track width',
    'ipc-2221',
    'ipc 2221',
    'copper weight',
    'current capacity',
    'circuit board',
    'how wide should my trace be',
  ],
  equation:
    'I = k × ΔT^0.44 × A^0.725 (A in mil²)\nk = 0.048 outer, 0.024 inner\nwidth = A ÷ thickness (1 oz/ft² = 1.378 mil)',
  sources: [{ title: 'IPC-2221, Generic Standard on Printed Board Design, section 6.2' }],
  inputs: {
    current: f.number({ label: 'Current', unit: 'A', min: 0.01, max: 35 }),
    rise: f.number({
      label: 'Allowed temperature rise',
      unit: '°C',
      min: 1,
      max: 100,
      default: 10,
    }),
    copper: f.number({
      label: 'Copper weight',
      unit: 'oz/ft²',
      min: 0.25,
      max: 6,
      step: 0.5,
      default: 1,
      help: '1 oz/ft² is about 35 µm thick.',
    }),
    layer: f.choice({
      label: 'Layer',
      default: 'outer',
      options: { outer: 'Outer layer', inner: 'Inner layer' },
    }),
    length: f.number({
      label: 'Trace length',
      unit: 'mm',
      min: 0.1,
      max: 5000,
      default: 50,
      advanced: true,
    }),
    ambient: f.number({
      label: 'Ambient temperature',
      unit: '°C',
      min: -40,
      max: 150,
      default: 25,
      advanced: true,
    }),
  },
  outputs: {
    width: f.number({ label: 'Minimum trace width', unit: 'mm', decimals: 3 }),
    widthMil: f.number({ label: 'Width in mil', unit: 'mil', decimals: 1 }),
    area: f.number({ label: 'Copper cross-section', unit: 'mil²', decimals: 1 }),
    resistance: f.number({ label: 'Trace resistance', unit: 'mΩ', decimals: 2 }),
    drop: f.number({ label: 'Voltage drop', unit: 'mV', decimals: 2 }),
    loss: f.number({ label: 'Power loss', unit: 'mW', decimals: 2 }),
    note: f.text({ label: 'Range check' }),
  },
  compute: ({ current, rise, copper, layer, length, ambient }) => {
    const k = layer === 'outer' ? 0.048 : 0.024;
    const area = (current / (k * rise ** 0.44)) ** (1 / 0.725);
    const widthMil = area / (copper * 1.378);
    const rho = (1 / 58) * (1 + 0.00393 * (ambient + rise - 20));
    const r = (rho * (length / 1000)) / (area * MIL * MIL);
    const outside = rise < 10 || copper < 0.5 || copper > 3 || widthMil > 400;
    return {
      width: widthMil * MIL,
      widthMil,
      area,
      resistance: r * 1000,
      drop: r * current * 1000,
      loss: r * current * current * 1000,
      note: outside
        ? 'Outside the IPC-2221 chart range, so this is extrapolated.'
        : 'Within the IPC-2221 chart range.',
    };
  },
  examples: [
    {
      title: '2 A on 1 oz outer copper',
      inputs: { current: 2 },
      outputs: { area: 42.3930671, width: 0.781410672 },
    },
    {
      title: 'Inner layer, 2 oz',
      inputs: { current: 3, rise: 20, copper: 2, layer: 'inner' },
      outputs: { widthMil: 45.9642144 },
    },
  ],
});
