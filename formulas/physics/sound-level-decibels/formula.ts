import { defineFormula, f, sum } from 'formulast';

const LIKE: [number, string][] = [
  [20, 'Quieter than a whisper'],
  [40, 'Like a quiet library'],
  [55, 'Like a quiet office'],
  [70, 'Like normal conversation'],
  [85, 'Like busy traffic'],
  [100, 'Like a lawn mower'],
  [115, 'Like a loud concert'],
  [130, 'Near the threshold of pain'],
];

export default defineFormula({
  title: 'Sound level in decibels',
  summary: 'Adds sound levels in decibels and estimates the level at another distance.',
  about:
    'Decibels are logarithmic, so two equal sources together are 3 dB louder than one. The sum assumes unrelated sources. Moving away from a small source in open air takes off 6 dB for each doubling of distance; indoors and near the ground the drop is usually smaller. A rise of 10 dB sounds roughly twice as loud. The safe listening time follows the NIOSH limit of 85 dBA for eight hours, halving for every 3 dB more.',
  tags: [
    'decibels',
    'db',
    'sound level',
    'noise',
    'loudness',
    'inverse square law',
    'sound',
    'spl',
    'how loud is it',
  ],
  equation:
    'L total = 10·log₁₀(Σ 10^(Lᵢ ÷ 10))\nL₂ = L₁ − 20·log₁₀(r₂ ÷ r₁)\nallowed time = 8 h ÷ 2^((L − 85) ÷ 3)',
  sources: [
    {
      title: 'NIOSH, Criteria for a Recommended Standard: Occupational Noise Exposure (1998)',
      url: 'https://www.cdc.gov/niosh/docs/98-126/',
    },
  ],
  caution:
    'An estimate for general guidance. Use a calibrated meter and follow workplace rules to protect hearing.',
  inputs: {
    levels: f.list({
      label: 'Sound levels',
      of: f.number({ label: 'Level', unit: 'dB', min: 0, max: 200 }),
      min: 1,
      max: 100,
    }),
    from: f.number({ label: 'Measured at distance', unit: 'm', min: 0.01, max: 1e6, default: 1 }),
    to: f.number({ label: 'Heard at distance', unit: 'm', min: 0.01, max: 1e6, default: 1 }),
  },
  outputs: {
    heard: f.number({ label: 'Level where heard', unit: 'dB', decimals: 1 }),
    combined: f.number({ label: 'Combined level where measured', unit: 'dB', decimals: 1 }),
    change: f.number({ label: 'Change from distance', unit: 'dB', decimals: 1 }),
    pressure: f.number({ label: 'Sound pressure', unit: 'Pa' }),
    comparison: f.text({ label: 'Roughly' }),
    exposure: f.text({ label: 'Daily exposure limit' }),
  },
  compute: ({ levels, from, to }) => {
    const combined = 10 * Math.log10(sum(levels.map((l) => 10 ** (l / 10))));
    const change = -20 * Math.log10(to / from);
    const heard = combined + change;
    const minutes = 480 / 2 ** ((heard - 85) / 3);
    return {
      heard,
      combined,
      change,
      pressure: 2e-5 * 10 ** (heard / 20),
      comparison: LIKE.find(([top]) => heard < top)?.[1] ?? 'Beyond the threshold of pain',
      exposure:
        heard < 85
          ? 'Below the 85 dB limit for 8 hours'
          : minutes >= 60
            ? `${(minutes / 60).toFixed(1)} hours`
            : minutes >= 1
              ? `${Math.round(minutes)} minutes`
              : `${Math.max(0, Math.round(minutes * 60))} seconds`,
    };
  },
  examples: [
    {
      title: 'Workshop machines across the yard',
      inputs: { levels: [85, 80, 75], from: 1, to: 4 },
      outputs: { combined: 86.5113, heard: 74.4701 },
      tolerance: 0.0001,
    },
    {
      title: 'Two equal sources',
      inputs: { levels: [80, 80], to: 1 },
      outputs: { combined: 83.0103 },
      tolerance: 0.0001,
    },
    {
      title: 'Eight times farther away',
      inputs: { levels: [90], from: 2, to: 16 },
      outputs: { heard: 71.9382, change: -18.0618 },
      tolerance: 0.0001,
    },
    {
      title: 'Loud single source',
      inputs: { levels: [94], to: 1 },
      outputs: { exposure: '1.0 hours' },
    },
  ],
});
