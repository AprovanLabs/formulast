import { check, defineFormula, f } from 'formulast';
import { db, lin } from '../_shared/rf';

const T0 = 290;
const KB = 1.380649e-23;

export default defineFormula({
  title: 'Cascaded noise figure',
  summary:
    'Combines the gain and noise figure of each stage in a receiver chain into one system noise figure.',
  about:
    'Friis’s formula shows why the first stage matters most: noise added later is divided by all the gain ahead of it. List stages in order from the antenna. For a passive cable or filter at room temperature, enter its loss as negative gain and leave the noise figure empty, since the two are equal. Moving a preamplifier ahead of a long cable is the usual way to improve the result. Stages are assumed matched.',
  tags: [
    'friis formula',
    'noise figure',
    'noise factor',
    'noise temperature',
    'lna',
    'receiver sensitivity',
    'noise floor',
    'system noise figure',
  ],
  equation:
    'F = F₁ + (F₂ − 1) ÷ G₁ + (F₃ − 1) ÷ (G₁G₂) + …\nTe = 290 K × (F − 1)\nnoise floor = 10 log₁₀(k × 290 K × B × 1000) + NF',
  sources: [{ title: 'H. T. Friis, Noise Figures of Radio Receivers, Proc. IRE (1944)' }],
  inputs: {
    stages: f.table({
      label: 'Stages from the antenna',
      help: 'For a passive loss, enter negative gain and leave the noise figure empty.',
      min: 1,
      max: 20,
      columns: {
        stage: f.text({ label: 'Stage', maxLength: 40, default: 'Stage' }),
        gain: f.number({ label: 'Gain', unit: 'dB', min: -60, max: 80 }),
        nf: f.optional(
          f.number({
            label: 'Noise figure',
            unit: 'dB',
            min: 0,
            max: 60,
            help: 'Empty for a passive loss.',
          }),
        ),
      },
    }),
    bandwidth: f.optional(
      f.number({ label: 'Noise bandwidth', unit: 'kHz', min: 0.001, max: 1e7 }),
    ),
    snr: f.number({
      label: 'Required SNR',
      unit: 'dB',
      min: -30,
      max: 60,
      default: 10,
      advanced: true,
    }),
  },
  outputs: {
    nf: f.number({ label: 'System noise figure', unit: 'dB', decimals: 2 }),
    gain: f.number({ label: 'Total gain', unit: 'dB', decimals: 2 }),
    temp: f.number({ label: 'Noise temperature', unit: 'K', decimals: 1 }),
    factor: f.number({ label: 'Noise factor', decimals: 3 }),
    floor: f.optional(f.number({ label: 'Noise floor at the input', unit: 'dBm', decimals: 1 })),
    sensitivity: f.optional(
      f.number({ label: 'Sensitivity at the required SNR', unit: 'dBm', decimals: 1 }),
    ),
    chain: f.table({
      label: 'Along the chain',
      columns: {
        name: f.text({ label: 'Stage' }),
        cumGain: f.number({ label: 'Total gain', unit: 'dB', decimals: 2 }),
        cumNf: f.number({ label: 'Total NF', unit: 'dB', decimals: 2 }),
        share: f.percent({ label: 'Noise share', decimals: 1 }),
      },
    }),
  },
  compute: ({ stages, bandwidth, snr }) => {
    let F = 1;
    let G = 0;
    const rows = stages.map((s) => {
      check(s.nf !== null || s.gain <= 0, `Enter a noise figure for ${s.stage}.`, 'stages');
      const added = (lin(s.nf ?? -s.gain) - 1) / lin(G);
      F += added;
      G += s.gain;
      check(Math.abs(G) <= 300, 'The total gain is out of range.', 'stages');
      return { name: s.stage, cumGain: G, cumNf: db(F), added };
    });
    const nf = db(F);
    const floor = bandwidth === null ? null : db(KB * T0 * bandwidth * 1e6) + nf;
    return {
      nf,
      gain: G,
      temp: T0 * (F - 1),
      factor: F,
      floor,
      sensitivity: floor === null ? null : floor + snr,
      chain: rows.map(({ added, ...r }) => ({ ...r, share: F > 1 ? (added / (F - 1)) * 100 : 0 })),
    };
  },
  examples: [
    {
      title: 'Mast-mounted preamplifier',
      inputs: {
        stages: [
          { stage: 'LNA', gain: 20, nf: 0.8 },
          { stage: 'Coax', gain: -3 },
          { stage: 'Receiver', gain: 30, nf: 8 },
        ],
        bandwidth: 10,
      },
      outputs: { nf: 1.199671323, gain: 47, floor: -132.7755159 },
    },
    {
      title: 'Same preamplifier after the coax',
      inputs: {
        stages: [
          { stage: 'Coax', gain: -3 },
          { stage: 'LNA', gain: 20, nf: 0.8 },
          { stage: 'Receiver', gain: 30, nf: 8 },
        ],
      },
      outputs: { nf: 3.987683449 },
    },
    {
      title: 'Two equal stages',
      inputs: {
        stages: [
          { gain: 10, nf: 3.01029995664 },
          { gain: 10, nf: 3.01029995664 },
        ],
      },
      outputs: { factor: 2.1, temp: 319, chain: [{ share: 90.90909091 }, { share: 9.090909091 }] },
    },
  ],
  refusals: [{ inputs: { stages: [{ gain: 10 }] }, message: 'noise figure' }],
});
