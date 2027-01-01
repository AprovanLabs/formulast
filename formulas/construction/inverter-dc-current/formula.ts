import { check, defineFormula, f } from 'formulast';
import { must } from '../_shared/measures';

// Common DC fuse and breaker ratings in amps.
const FUSES = [
  10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300,
  350, 400, 450, 500, 600, 700, 800, 1000, 1200,
];

export default defineFormula({
  title: 'Inverter DC current',
  summary: 'Works out the current an inverter draws from its battery and a suggested fuse rating.',
  about:
    'An inverter draws the most current when the battery is nearly empty, so the maximum is figured at the low-voltage cutoff, by default 10.5 V for each 12 V of nominal voltage. The fuse is the next common size at or above 125% of that current, which allows for continuous loads. The battery cable has to carry at least the fuse current and keep voltage drop low. Use the inverter’s continuous rating to size the circuit, or a typical load to estimate battery drain.',
  tags: [
    'inverter',
    'dc current',
    'inverter fuse',
    'dc fuse',
    'off grid',
    'amps from watts',
    '12v',
    'rv solar',
    'what size fuse for inverter',
  ],
  equation:
    'DC current = AC power ÷ (battery voltage × efficiency)\nfuse ≥ DC current at low voltage × 1.25\nbattery draw = AC power ÷ efficiency',
  sources: [
    {
      title: 'AltE Store, Recommended Inverter Cable, Breaker & Fuse Sizing',
      url: 'https://www.altestore.com/pages/recommended-inverter-cable-breaker-fuse-sizing',
    },
  ],
  caution:
    'Follow the inverter manual where it differs. Use a DC-rated fuse or breaker with enough interrupt capacity for the battery, and a cable rated for at least the fuse current.',
  inputs: {
    power: f.number({ label: 'AC load or inverter rating', unit: 'W', min: 1, max: 100000 }),
    system: f.choice({
      label: 'Battery system',
      default: 'v12',
      options: { v12: '12 V', v24: '24 V', v48: '48 V', custom: 'Custom' },
    }),
    nominal: f.optional(
      f.number({
        label: 'Nominal battery voltage',
        unit: 'V',
        min: 6,
        max: 1000,
        when: { system: 'custom' },
      }),
    ),
    cutoff: f.optional(
      f.number({
        label: 'Low-voltage cutoff',
        unit: 'V',
        min: 4,
        max: 1000,
        help: 'Optional. Defaults to 87.5% of nominal, such as 10.5 V on a 12 V system.',
      }),
    ),
    efficiency: f.percent({ label: 'Inverter efficiency', min: 50, max: 100, default: 85 }),
    margin: f.percent({
      label: 'Fuse sizing factor',
      min: 100,
      max: 200,
      default: 125,
      advanced: true,
    }),
  },
  outputs: {
    current: f.number({ label: 'Maximum DC current', unit: 'A', decimals: 1 }),
    fuse: f.optional(f.number({ label: 'Suggested fuse or breaker', unit: 'A', decimals: 0 })),
    fuseMin: f.number({ label: 'Minimum fuse rating', unit: 'A', decimals: 1 }),
    typical: f.number({ label: 'DC current at nominal voltage', unit: 'A', decimals: 1 }),
    draw: f.number({ label: 'Power drawn from the battery', unit: 'W', decimals: 0 }),
    low: f.number({ label: 'Low voltage used', unit: 'V', decimals: 1 }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const v =
      i.system === 'custom'
        ? must(i.nominal, 'nominal', 'nominal battery voltage')
        : Number(i.system.slice(1));
    const low = i.cutoff ?? v * 0.875;
    check(low <= v, 'The low-voltage cutoff should not be above the nominal voltage.', 'cutoff');
    const draw = i.power / (i.efficiency / 100);
    const amps = draw / low;
    const min = (amps * i.margin) / 100;
    const fuse = FUSES.find((x) => x >= min - 1e-9) ?? null;
    return {
      current: amps,
      fuse,
      fuseMin: min,
      typical: draw / v,
      draw,
      low,
      note:
        fuse === null
          ? 'Above 1,200 A. A higher battery voltage is usually the practical answer.'
          : amps > 250
            ? 'Very high current. A higher battery voltage would cut it.'
            : null,
    };
  },
  examples: [
    {
      title: '1,000 W on 12 V',
      inputs: { power: 1000 },
      outputs: { current: 112.0448, fuse: 150, fuseMin: 140.056, typical: 98.0392 },
      tolerance: 0.0001,
    },
    {
      title: '3,000 W on 24 V',
      inputs: { power: 3000, system: 'v24' },
      outputs: { current: 168.0672, fuse: 225, low: 21 },
      tolerance: 0.0001,
    },
    {
      title: '2,000 W on 48 V',
      inputs: { power: 2000, system: 'v48', efficiency: 90 },
      outputs: { current: 52.9101, fuse: 70, typical: 46.2963 },
      tolerance: 0.0001,
    },
    {
      title: 'Custom 36 V system',
      inputs: { power: 1440, system: 'custom', nominal: 36, cutoff: 32, efficiency: 90 },
      outputs: { current: 50, fuse: 70, draw: 1600 },
    },
  ],
  refusals: [{ inputs: { power: 500, cutoff: 14 }, message: 'cutoff' }],
});
