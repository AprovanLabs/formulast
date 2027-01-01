import { defineFormula, f, solve, steps } from 'formulast';
import { maybe, num, out, pct } from '../_shared/fields';

/** Unit step response of ωn² / (s² + 2ζωn s + ωn²). */
function response(z: number, w: number) {
  if (Math.abs(z - 1) < 1e-6) return (t: number) => 1 - (1 + w * t) * Math.exp(-w * t);
  if (z < 1) {
    const q = Math.sqrt(1 - z * z);
    const wd = w * q;
    return (t: number) =>
      1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z / q) * Math.sin(wd * t));
  }
  const q = Math.sqrt(z * z - 1);
  const s1 = -w / (z + q);
  const s2 = -w * (z + q);
  return (t: number) => 1 - (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s2 - s1);
}

export default defineFormula({
  title: 'Second-order response',
  summary: 'Finds overshoot, rise time, peak time, and settling time of a second-order system.',
  about:
    'Describes how a standard second-order system with no zeros, such as a servo loop or an RLC filter, follows a step. Damping below 1 overshoots; around 0.7 is a common compromise between speed and overshoot. Rise time runs from 10% to 90% of the final value. Settling time is found exactly as the last moment the response is outside the band, so it differs somewhat from the 4/ζωn rule of thumb. Bandwidth is where the frequency response falls 3 dB.',
  tags: [
    'second order system',
    'damping ratio',
    'overshoot',
    'settling time',
    'rise time',
    'natural frequency',
    'step response',
    'control systems',
    'process control',
    'how much overshoot',
  ],
  equation:
    'G(s) = ωn² ÷ (s² + 2ζωn s + ωn²)\novershoot = e^(−ζπ/√(1 − ζ²))\ntp = π ÷ (ωn √(1 − ζ²))\nωd = ωn √(1 − ζ²)\nωbw = ωn √(1 − 2ζ² + √(4ζ⁴ − 4ζ² + 2))',
  sources: [{ title: 'Nise, Control Systems Engineering, chapter 4' }],
  inputs: {
    zeta: num('Damping ratio ζ', '', 0.05, 10, { step: 0.05 }),
    wn: num('Natural frequency ωn', 'rad/s', 1e-4, 1e9),
    band: f.choice({
      label: 'Settling band',
      options: { two: '±2%', five: '±5%' },
      default: 'two',
    }),
  },
  outputs: {
    overshoot: pct('Overshoot', 2),
    settling: out('Settling time', 's'),
    rise: out('Rise time, 10–90%', 's'),
    peak: maybe('Peak time', 's'),
    kind: f.text({ label: 'Damping' }),
    damped: maybe('Damped frequency ωd', 'rad/s'),
    bandwidth: out('Bandwidth (−3 dB)', 'rad/s'),
    hz: out('Natural frequency in hertz', 'Hz'),
    curve: f.table({
      label: 'Step response',
      columns: { t: out('Time', 's'), y: out('Response', '', { decimals: 4 }) },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 't', y: ['y'], title: 'Unit step response' },
  compute: ({ zeta: z, wn: w, band }) => {
    const y = response(z, w);
    const tol = band === 'two' ? 0.02 : 0.05;
    const under = z < 1 - 1e-6;
    const q = under ? Math.sqrt(1 - z * z) : 0;
    const tp = under ? Math.PI / (w * q) : 0;
    const slow = z > 1 ? w / (z + Math.sqrt(z * z - 1)) : z * w;
    const far = under ? tp : 20 / slow;
    const rise = solve((t) => y(t) - 0.9, 0, far)! - solve((t) => y(t) - 0.1, 0, far)!;
    let settling: number;
    if (under) {
      // Extremes fall at multiples of tp; find the last one outside the band.
      const decay = (z * Math.PI) / q;
      const k = Math.floor(-Math.log(tol) / decay);
      const sign = k % 2 === 0 ? 1 : -1; // approaching 1 from below when k is even
      settling = solve((t) => sign * (y(t) - 1) + tol, k * tp, (k + 1) * tp) ?? (k + 1) * tp;
    } else settling = solve((t) => y(t) - (1 - tol), 0, 30 / slow)!;
    const c = 1 - 2 * z * z;
    const bw = w * Math.sqrt(c + Math.sqrt(c * c + 1));
    const end = Math.max(settling * 1.3, under ? 2 * tp : 0);
    return {
      overshoot: under ? 100 * Math.exp((-z * Math.PI) / q) : 0,
      settling,
      rise,
      peak: under ? tp : null,
      kind: under ? 'Underdamped' : z <= 1 + 1e-6 ? 'Critically damped' : 'Overdamped',
      damped: under ? w * q : null,
      bandwidth: bw,
      hz: w / (2 * Math.PI),
      curve: steps(0, end, 121).map((t) => ({ t, y: y(t) })),
    };
  },
  examples: [
    {
      title: 'ζ = 0.5, ωn = 4 rad/s',
      inputs: { zeta: 0.5, wn: 4 },
      outputs: {
        overshoot: 16.3033535,
        peak: 0.906899682,
        rise: 0.409393237,
        settling: 2.01908724,
        bandwidth: 5.0880786,
      },
      tolerance: 1e-4,
    },
    {
      title: 'Critically damped',
      inputs: { zeta: 1, wn: 2 },
      outputs: { overshoot: 0, rise: 1.67895428, settling: 2.91696085, bandwidth: 1.28718851 },
      tolerance: 1e-4,
    },
    {
      title: 'Overdamped, 5% band',
      inputs: { zeta: 2, wn: 10, band: 'five' },
      outputs: { rise: 0.822923518, settling: 1.14582799, bandwidth: 2.66585468 },
      tolerance: 1e-4,
    },
    {
      title: 'Lightly damped',
      inputs: { zeta: 0.2, wn: 1 },
      outputs: { overshoot: 52.6620599, settling: 19.6019037 },
      tolerance: 1e-4,
    },
    {
      title: 'No excursion past 5%',
      inputs: { zeta: 0.8, wn: 1, band: 'five' },
      outputs: { settling: 3.38535039 },
      tolerance: 1e-4,
    },
  ],
});
