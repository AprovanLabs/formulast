import { check, defineFormula, f } from 'formulast';
import { exactly } from '../_shared/common';
import { num, opt, out, pct, solved } from '../_shared/fields';

const RANGES = {
  ma420: [4, 20, 'mA'],
  ma020: [0, 20, 'mA'],
  v010: [0, 10, 'V'],
  v15: [1, 5, 'V'],
  v210: [2, 10, 'V'],
} as const;
const sig = {
  signal: { v010: { unit: 'V' }, v15: { unit: 'V' }, v210: { unit: 'V' } },
};

export default defineFormula({
  title: '4-20 mA scaling',
  summary:
    'Converts between a 4-20 mA or voltage signal and the measured value, with a five-point check.',
  about:
    'Transmitters map their measuring range onto a standard analog signal. Give either the signal or the process value to get the other. Square-root scaling applies to differential pressure flowmeters, where flow follows the square root of the pressure drop. For 4-20 mA loops the status follows NAMUR NE 43, which treats 3.8 to 20.5 mA as measurement and 3.6 mA or less, or 21 mA or more, as a device failure. A reversed range, with the upper value below the lower, is accepted for linear scaling.',
  tags: [
    '4-20ma',
    '4-20 ma',
    'current loop',
    'analog scaling',
    'transmitter',
    'plc scaling',
    'instrumentation',
    'process control',
    'namur ne 43',
    'how to scale 4-20ma',
  ],
  equation:
    'x = (signal − low) ÷ (high − low)\nlinear: value = LRV + x × (URV − LRV)\nsquare root: value = LRV + √x × (URV − LRV)',
  sources: [
    {
      title: 'SensorsONE, Measurement to linear 4-20mA converter',
      url: 'https://www.sensorsone.com/measurement-to-linear-4-20ma-converter/',
    },
    {
      title:
        'NAMUR NE 43, Standardization of the signal level for the failure information of digital transmitters',
    },
  ],
  inputs: {
    signal: f.choice({
      label: 'Signal range',
      options: { ma420: '4-20 mA', ma020: '0-20 mA', v010: '0-10 V', v15: '1-5 V', v210: '2-10 V' },
      default: 'ma420',
    }),
    low: num('Value at 0% (LRV)', '', -1e9, 1e9),
    high: num('Value at 100% (URV)', '', -1e9, 1e9),
    reading: opt('Signal', 'mA', 0, 100, { follows: sig }),
    value: opt('Process value', '', -1e9, 1e9),
    curve: f.choice({
      label: 'Scaling',
      options: { linear: 'Linear', root: 'Square root (DP flow)' },
      default: 'linear',
      advanced: true,
    }),
  },
  solve: { inputs: ['reading', 'value'], count: 1 },
  headline: 'solved',
  outputs: {
    measured: out('Process value'),
    level: out('Signal', 'mA', { decimals: 3, follows: sig }),
    span: pct('Percent of measuring span', 2),
    status: f.text({ label: 'Status' }),
    perUnit: f.optional(out('Process units per signal unit')),
    points: f.table({
      label: 'Five-point check',
      columns: {
        pct: pct('Span', 0),
        sig: out('Signal', 'mA', { decimals: 2, follows: sig }),
        val: out('Process value'),
      },
    }),
    solved,
  },
  compute: ({ signal, low, high, reading, value, curve }) => {
    exactly(1, [reading, value], 'Enter either the signal or the process value.');
    check(low !== high, 'The upper and lower range values must differ.', 'high');
    const root = curve === 'root';
    check(
      !root || high > low,
      'Square-root scaling needs the upper value above the lower.',
      'high',
    );
    const [a, b] = RANGES[signal];
    const range = high - low;
    const toX = (y: number) => (root ? y * y : y);
    let x: number;
    let y: number;
    if (reading !== null) {
      x = (reading - a) / (b - a);
      y = root ? Math.sqrt(Math.max(0, x)) : x;
    } else {
      y = (value! - low) / range;
      check(!root || y >= 0, 'Square-root scaling can’t go below the lower range value.', 'value');
      x = toX(y);
    }
    const level = reading ?? a + x * (b - a);
    check(level >= -1e-9, 'That value maps to a negative signal.', 'value');
    let status = x < -1e-9 ? 'Below range' : x > 1 + 1e-9 ? 'Above range' : 'In range';
    if (signal === 'ma420') {
      if (level <= 3.6) status = 'Failure signal, low (NAMUR NE 43)';
      else if (level >= 21) status = 'Failure signal, high (NAMUR NE 43)';
      else if (level < 3.8) status = 'Under range, below 3.8 mA';
      else if (level > 20.5) status = 'Over range, above 20.5 mA';
    }
    return {
      measured: value ?? low + y * range,
      level,
      span: y * 100,
      status,
      perUnit: root ? null : range / (b - a),
      points: [0, 0.25, 0.5, 0.75, 1].map((p) => ({
        pct: p * 100,
        sig: a + toX(p) * (b - a),
        val: low + p * range,
      })),
      solved: reading !== null ? 'measured' : 'level',
    };
  },
  examples: [
    {
      title: '12.8 mA on a 0-10 bar transmitter',
      inputs: { low: 0, high: 10, reading: 12.8 },
      outputs: { measured: 5.5, span: 55, perUnit: 0.625, status: 'In range' },
    },
    {
      title: 'Current for 75 °C on −50 to 200 °C',
      inputs: { low: -50, high: 200, value: 75 },
      outputs: { level: 12, span: 50 },
    },
    {
      title: 'DP flow with square-root extraction',
      inputs: { low: 0, high: 400, reading: 8, curve: 'root' },
      outputs: {
        measured: 200,
        points: [{ sig: 4 }, { sig: 5 }, { sig: 8 }, { sig: 13 }, { sig: 20 }],
      },
    },
    {
      title: 'Broken wire',
      inputs: { low: 0, high: 100, reading: 0 },
      outputs: { status: 'Failure signal, low (NAMUR NE 43)', measured: -25 },
    },
    {
      title: '0-10 V signal',
      inputs: { signal: 'v010', low: 0, high: 1500, value: 600 },
      outputs: { level: 4 },
    },
    {
      title: '1-5 V signal',
      inputs: { signal: 'v15', low: 0, high: 100, reading: 2 },
      outputs: { measured: 25 },
    },
    {
      title: '2-10 V signal',
      inputs: { signal: 'v210', low: 0, high: 80, reading: 6 },
      outputs: { measured: 40 },
    },
  ],
  refusals: [{ inputs: { low: 5, high: 5, reading: 10 }, message: 'differ' }],
});
