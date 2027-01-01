import { defineFormula, f } from 'formulast';
import { lin } from '../_shared/rf';

const E24 = [
  10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91,
  100,
];
function nearest(r: number) {
  const dec = 10 ** Math.floor(Math.log10(r) - 1);
  return E24.map((e) => e * dec).reduce((a, b) =>
    Math.abs(Math.log(b / r)) < Math.abs(Math.log(a / r)) ? b : a,
  );
}
const ohm = (label: string) => f.number({ label, unit: 'Ω', decimals: 2 });
const watt = (label: string) => f.optional(f.number({ label, unit: 'W', decimals: 3 }));

export default defineFormula({
  title: 'RF attenuator pad',
  summary:
    'Gives the resistor values for a matched pi or T attenuator and the power each one dissipates.',
  about:
    'A resistive pad lowers a signal by a fixed amount while presenting the same impedance at both ends. A pi pad has two shunt resistors with one series resistor between them. A T pad has two series resistors with one shunt resistor between them. Both work equally well, so pick whichever gives handier values. Above about 20 dB, stray coupling limits a single pad and two in a row behave better. Use non-inductive resistors rated well above the dissipation shown.',
  tags: [
    'attenuator',
    'pi attenuator',
    't attenuator',
    'resistive pad',
    '50 ohm attenuator',
    'pad calculator',
  ],
  equation:
    'K = 10^(dB ÷ 20)\npi: shunt = Z (K + 1) ÷ (K − 1), series = Z (K² − 1) ÷ 2K\nT: series = Z (K − 1) ÷ (K + 1), shunt = 2ZK ÷ (K² − 1)',
  inputs: {
    type: f.choice({ label: 'Layout', default: 'pi', options: { pi: 'Pi', t: 'T' } }),
    atten: f.number({ label: 'Attenuation', unit: 'dB', min: 0.1, max: 60 }),
    z: f.number({ label: 'Impedance', unit: 'Ω', min: 1, max: 10000, default: 50 }),
    power: f.optional(f.number({ label: 'Input power', unit: 'W', min: 0.000001, max: 100000 })),
  },
  outputs: {
    series: ohm('Series resistance'),
    shunt: ohm('Shunt resistance'),
    layout: f.text({ label: 'Build' }),
    seriesStd: ohm('Nearest 5% series value'),
    shuntStd: ohm('Nearest 5% shunt value'),
    actual: f.number({ label: 'Attenuation with those values', unit: 'dB', decimals: 2 }),
    swr: f.number({ label: 'SWR with those values', unit: ':1', decimals: 2 }),
    p1: watt('Dissipation in the input resistor'),
    p2: watt('Dissipation in the middle resistor'),
    p3: watt('Dissipation in the output resistor'),
    out: watt('Output power'),
  },
  compute: ({ type, atten, z, power }) => {
    const k = 10 ** (atten / 20);
    const pi = type === 'pi';
    const series = pi ? (z * (k * k - 1)) / (2 * k) : (z * (k - 1)) / (k + 1);
    const shunt = pi ? (z * (k + 1)) / (k - 1) : (2 * z * k) / (k * k - 1);
    // Solve the ladder from the load back, for 1 V at the output.
    const ladder = (rs: number, rp: number) => {
      const iL = 1 / z;
      if (pi) {
        const i3 = 1 / rp;
        const i2 = iL + i3;
        const vin = 1 + i2 * rs;
        const iin = i2 + vin / rp;
        return { vin, iin, p: [(vin * vin) / rp, i2 * i2 * rs, 1 / rp] };
      }
      const vm = 1 + iL * rs;
      const iin = iL + vm / rp;
      return { vin: vm + iin * rs, iin, p: [iin * iin * rs, (vm * vm) / rp, iL * iL * rs] };
    };
    const [s2, p2] = [nearest(series), nearest(shunt)];
    const std = ladder(s2, p2);
    const zin = std.vin / std.iin;
    const exact = ladder(series, shunt);
    const scale = power === null ? 0 : power / (exact.vin * exact.iin);
    const pw = (n: number) => (power === null ? null : exact.p[n] * scale);
    return {
      series,
      shunt,
      layout: pi
        ? 'Two shunt resistors with one series resistor between them'
        : 'Two series resistors with one shunt resistor between them',
      seriesStd: s2,
      shuntStd: p2,
      // Insertion loss between a matched source and load.
      actual: 20 * Math.log10((std.vin + std.iin * z) / 2),
      swr: Math.max(zin / z, z / zin),
      p1: pw(0),
      p2: pw(1),
      p3: pw(2),
      out: power === null ? null : power / lin(atten),
    };
  },
  examples: [
    {
      title: '10 dB pi pad',
      inputs: { atten: 10, power: 1 },
      outputs: { shunt: 96.2478, series: 71.1512, p1: 0.5194938533, out: 0.1 },
      tolerance: 0.001,
    },
    {
      title: '6 dB T pad',
      inputs: { type: 't', atten: 6 },
      outputs: { series: 16.61394246, shunt: 66.93104065, seriesStd: 16, shuntStd: 68 },
    },
    {
      title: '20 dB pi pad in 75 Ω',
      inputs: { atten: 20, z: 75, power: 10 },
      outputs: {
        shunt: 91.6666667,
        series: 371.25,
        p1: 8.181818179,
        p3: 0.08181818179,
        p2: 1.636363636,
      },
    },
    {
      title: '3 dB T pad with power',
      inputs: { type: 't', atten: 3, power: 5 },
      outputs: { p1: 0.8549867867, p3: 0.4285084624 },
    },
  ],
});
