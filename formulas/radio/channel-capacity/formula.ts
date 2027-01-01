import { check, defineFormula, f, steps } from 'formulast';
import { db, lin, need, si } from '../_shared/rf';

const cap = { find: 'capacity' };
const req = { find: 'snr' };

export default defineFormula({
  title: 'Channel capacity',
  summary:
    'Finds the Shannon limit on error-free data rate for a noisy channel, or the SNR a target rate needs.',
  about:
    'The Shannon–Hartley theorem caps the rate at which information can cross a channel with white Gaussian noise. No coding scheme beats it, and practical links fall a few decibels short. Doubling bandwidth doubles capacity at a fixed SNR, but with fixed transmit power it also admits twice the noise, so the gain is smaller. The Nyquist rate is the separate limit for a noiseless channel with a set number of signal levels.',
  tags: [
    'shannon hartley',
    'shannon limit',
    'spectral efficiency',
    'nyquist rate',
    'snr',
    'maximum data rate',
    'eb/n0',
  ],
  equation:
    'C = B log₂(1 + S/N)\nS/N needed = 2^(C ÷ B) − 1\nEb/N0 = (S/N) ÷ (C ÷ B)\nNyquist: C = 2B log₂ M',
  sources: [{ title: 'C. E. Shannon, Communication in the Presence of Noise, Proc. IRE (1949)' }],
  chart: { type: 'line', table: 'curve', x: 'snrDb', y: ['mbps'], title: 'Capacity by SNR' },
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'capacity',
      options: { capacity: 'Capacity from SNR', snr: 'SNR for a target rate' },
    }),
    bandwidth: f.number({ label: 'Bandwidth', unit: 'MHz', min: 0.000001, max: 100000 }),
    snr: f.optional(
      f.number({ label: 'Signal-to-noise ratio', unit: 'dB', min: -60, max: 100, when: cap }),
    ),
    target: f.optional(
      f.number({ label: 'Target rate', unit: 'Mbit/s', min: 0.000001, max: 1e6, when: req }),
    ),
    levels: f.optional(
      f.integer({
        label: 'Signal levels for the Nyquist rate',
        min: 2,
        max: 65536,
        advanced: true,
      }),
    ),
  },
  outputs: {
    capacity: f.number({ label: 'Capacity', unit: 'Mbit/s' }),
    needed: f.optional(f.number({ label: 'SNR needed', unit: 'dB', decimals: 2 })),
    readable: f.text({ label: 'Capacity in short' }),
    efficiency: f.number({ label: 'Spectral efficiency', unit: 'bit/s/Hz', decimals: 2 }),
    ratio: f.number({ label: 'SNR as a power ratio' }),
    ebn0: f.number({ label: 'Minimum Eb/N0', unit: 'dB', decimals: 2 }),
    nyquist: f.optional(f.number({ label: 'Nyquist rate', unit: 'Mbit/s' })),
    curve: f.table({
      label: 'Capacity by SNR',
      columns: {
        snrDb: f.number({ label: 'SNR', unit: 'dB', decimals: 0 }),
        mbps: f.number({ label: 'Capacity', unit: 'Mbit/s' }),
      },
    }),
  },
  headline: { find: { snr: 'needed' } },
  compute: (i) => {
    const B = i.bandwidth;
    let eff: number;
    let ratio: number;
    if (i.find === 'capacity') {
      ratio = lin(need(i.snr, 'snr', 'the signal-to-noise ratio'));
      eff = Math.log1p(ratio) / Math.LN2;
    } else {
      eff = need(i.target, 'target', 'the target rate') / B;
      check(
        eff <= 40 && eff >= 1e-6,
        'That rate is out of any practical range for this bandwidth.',
        'target',
      );
      ratio = Math.expm1(eff * Math.LN2);
    }
    const c = B * eff;
    const mid = Math.round(db(ratio) / 5) * 5;
    return {
      capacity: c,
      needed: i.find === 'snr' ? db(ratio) : null,
      readable: si(c * 1e6, 'bit/s'),
      efficiency: eff,
      ratio,
      ebn0: db(ratio / eff),
      nyquist: i.levels === null ? null : 2 * B * Math.log2(i.levels),
      curve: steps(mid - 20, mid + 20, 21).map((s) => ({
        snrDb: s,
        mbps: (B * Math.log1p(lin(s))) / Math.LN2,
      })),
    };
  },
  examples: [
    {
      title: '20 MHz Wi-Fi channel',
      inputs: { bandwidth: 20, snr: 25 },
      outputs: { capacity: 166.1875048, readable: '166 Mbit/s' },
    },
    {
      title: 'Telephone line',
      inputs: { bandwidth: 0.003, snr: 30, levels: 16 },
      outputs: { capacity: 0.02990167878, nyquist: 0.024 },
      tolerance: 1e-9,
    },
    {
      title: 'SNR for 100 Mbit/s in 20 MHz',
      inputs: { find: 'snr', bandwidth: 20, target: 100 },
      outputs: { needed: 14.91361694, ratio: 31, ebn0: 7.923916895 },
    },
    {
      title: 'Signal below the noise',
      inputs: { bandwidth: 1, snr: -10 },
      outputs: { efficiency: 0.1375035237, ebn0: -1.383138278 },
    },
  ],
});
