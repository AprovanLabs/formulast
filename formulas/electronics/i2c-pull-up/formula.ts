import { check, defineFormula, f } from 'formulast';
import { atLeastE, eng, nearestE } from '../_shared/circuits';

const MODES = {
  standard: { rise: 1000, cap: 400, sink: 3 },
  fast: { rise: 300, cap: 400, sink: 3 },
  plus: { rise: 120, cap: 550, sink: 20 },
};
const K = 0.8473;

export default defineFormula({
  title: 'I2C pull-up resistor',
  summary:
    'Finds the allowed range of pull-up resistance for an I2C bus from its voltage, capacitance, and speed.',
  about:
    'I2C devices only pull the lines low, so a resistor on SDA and another on SCL bring them back high. Too small a resistor asks devices to sink more current than they can; too large a one makes the rising edge too slow. The limits come from the I2C specification. Bus capacitance is the sum of every pin, often 5 to 10 pF each, plus wiring. The suggestion is the E24 value nearest the geometric middle of the range. Move lower for crisper edges or higher to save power. Pull-ups already fitted on breakout boards act in parallel with yours. At 2 V and below the specification rates drivers at 2 mA, so enter your devices’ real sink current if it differs.',
  tags: [
    'i2c',
    'i2c pullup',
    'pull-up resistor',
    'sda scl',
    'twi',
    'open drain',
    'bus capacitance',
    'rise time',
    'what pull-up resistor for i2c',
  ],
  equation:
    'R min = (V cc − V OL) ÷ I OL\nR max = t r ÷ (0.8473 × C b)\nt r = 0.8473 × R × C b (30% to 70% of V cc)',
  sources: [
    {
      title: 'Texas Instruments SLVA689, I2C Bus Pullup Resistor Calculation',
      url: 'https://www.ti.com/lit/an/slva689/slva689.pdf',
    },
    {
      title: 'NXP UM10204, I2C-bus specification and user manual',
      url: 'https://www.nxp.com/docs/en/user-guide/UM10204.pdf',
    },
  ],
  inputs: {
    voltage: f.number({ label: 'Bus voltage', unit: 'V', min: 1, max: 15 }),
    capacitance: f.number({
      label: 'Bus capacitance',
      unit: 'pF',
      min: 1,
      max: 10000,
      help: 'All pins on one line plus the wiring between them.',
    }),
    mode: f.choice({
      label: 'Speed',
      default: 'fast',
      options: {
        standard: 'Standard, 100 kbit/s',
        fast: 'Fast, 400 kbit/s',
        plus: 'Fast-mode Plus, 1 Mbit/s',
      },
    }),
    chosen: f.optional(
      f.number({
        label: 'Resistor to check',
        unit: 'Ω',
        min: 10,
        max: 1e7,
        help: 'Optional. Checks your own value instead of the suggestion.',
      }),
    ),
    sink: f.optional(
      f.number({
        label: 'Sink current',
        unit: 'mA',
        min: 0.1,
        max: 100,
        advanced: true,
        help: 'Blank uses 3 mA, 20 mA for Fast-mode Plus, or 2 mA at 2 V and below.',
      }),
    ),
    low: f.optional(
      f.number({
        label: 'Low-level output voltage',
        unit: 'V',
        min: 0,
        max: 5,
        advanced: true,
        help: 'Blank uses 0.4 V, or 20% of the bus voltage at 2 V and below.',
      }),
    ),
    rise: f.optional(
      f.number({
        label: 'Maximum rise time',
        unit: 'ns',
        min: 1,
        max: 100000,
        advanced: true,
        help: 'Blank uses 1000, 300, or 120 ns by speed.',
      }),
    ),
  },
  outputs: {
    range: f.text({ label: 'Allowed pull-up range' }),
    min: f.number({ label: 'Minimum resistance', unit: 'Ω', decimals: 0 }),
    max: f.number({ label: 'Maximum resistance', unit: 'Ω', decimals: 0 }),
    resistor: f.optional(f.number({ label: 'Resistor used', unit: 'Ω' })),
    riseTime: f.optional(f.number({ label: 'Rise time with it', unit: 'ns', decimals: 0 })),
    current: f.optional(f.number({ label: 'Current per line held low', unit: 'mA', decimals: 2 })),
    power: f.optional(f.number({ label: 'Power per line held low', unit: 'mW', decimals: 2 })),
    maxCap: f.number({ label: 'Most capacitance at this speed', unit: 'pF', decimals: 0 }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (x) => {
    const m = MODES[x.mode];
    const lowV = x.voltage <= 2;
    const vol = x.low ?? (lowV ? 0.2 * x.voltage : 0.4);
    check(vol < x.voltage, 'The low-level voltage must be below the bus voltage.', 'low');
    const iol = x.sink ?? (lowV ? 2 : m.sink);
    const tr = x.rise ?? m.rise;
    const min = (x.voltage - vol) / (iol / 1000);
    // ns ÷ pF is kΩ.
    const max = (1000 * tr) / (K * x.capacitance);

    let resistor = x.chosen;
    if (resistor === null && min <= max) {
      resistor = nearestE('e24', Math.sqrt(min * max));
      if (resistor < min) resistor = atLeastE('e24', min);
      if (resistor > max) resistor = null;
    }
    const notes: string[] = [];
    if (min > max)
      notes.push(
        'No resistor meets both limits. Lower the capacitance, slow the bus, or use stronger drivers.',
      );
    else if (resistor === null) notes.push('The range is too narrow to hold an E24 value.');
    else if (resistor < min)
      notes.push('This resistor is below the minimum and may overload the drivers.');
    else if (resistor > max)
      notes.push('This resistor is above the maximum, so edges rise too slowly.');
    if (x.capacitance > m.cap)
      notes.push(`The specification allows at most ${m.cap} pF at this speed.`);
    const amps = resistor === null ? null : (x.voltage - vol) / resistor;
    return {
      range: min > max ? 'No workable value' : `${eng(min, 'Ω')} to ${eng(max, 'Ω')}`,
      min,
      max,
      resistor,
      riseTime: resistor === null ? null : (K * resistor * x.capacitance) / 1000,
      current: amps === null ? null : amps * 1000,
      power: amps === null ? null : amps * x.voltage * 1000,
      maxCap: (1000 * tr) / (K * min),
      note: notes.length ? notes.join(' ') : null,
    };
  },
  examples: [
    {
      title: 'TI example: 3.3 V, 200 pF, fast mode',
      inputs: { voltage: 3.3, capacitance: 200 },
      outputs: { min: 966.666667, max: 1770.32928, resistor: 1300, riseTime: 220.298 },
    },
    {
      title: '5 V standard mode with 4.7 kΩ',
      inputs: { voltage: 5, capacitance: 100, mode: 'standard', chosen: 4700 },
      outputs: { min: 1533.33333, max: 11802.1952, riseTime: 398.231, current: 0.978723404 },
    },
    {
      title: 'Fast-mode Plus at 300 pF',
      inputs: { voltage: 3.3, capacitance: 300, mode: 'plus' },
      outputs: { min: 145, max: 472.087808 },
    },
    {
      title: '1.8 V bus',
      inputs: { voltage: 1.8, capacitance: 100 },
      outputs: { min: 720, max: 3540.65856 },
    },
    {
      title: 'Too much capacitance for 3 mA drivers',
      inputs: { voltage: 3.3, capacitance: 400 },
      outputs: { max: 885.164641, resistor: null, range: 'No workable value' },
    },
  ],
});
