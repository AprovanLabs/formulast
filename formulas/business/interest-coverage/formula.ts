import { defineFormula, f } from 'formulast';
import { MAX, money, owed, pct, signed, times } from '../_shared/fields';

export default defineFormula({
  title: 'Interest coverage ratio',
  summary: 'Shows how many times operating profit covers a company’s interest bill.',
  about:
    'Interest coverage, also called times interest earned, divides earnings before interest and taxes by interest expense. It tells lenders how far profit could fall before interest payments are at risk. Below about 1.5 is widely treated as strained. Adding depreciation and amortization gives the looser EBITDA-based coverage that many loan agreements use.',
  tags: [
    'interest coverage',
    'times interest earned',
    'tie ratio',
    'solvency',
    'leverage',
    'covenant',
    'ebit',
    'financial ratios',
    'can it afford its interest',
  ],
  equation:
    'interest coverage = EBIT ÷ interest expense\nEBITDA coverage = (EBIT + D&A) ÷ interest expense\ncushion = 1 − interest ÷ EBIT',
  inputs: {
    ebit: signed('EBIT (operating profit)'),
    interest: owed('Interest expense'),
    da: f.optional(f.money({ label: 'Depreciation and amortization', min: 0, max: MAX })),
  },
  outputs: {
    coverage: times('Interest coverage'),
    ebitdaCoverage: f.optional(times('EBITDA coverage')),
    cushion: f.optional(pct('Fall in EBIT before cover is lost')),
    surplus: money('EBIT left after interest'),
    reading: f.text({ label: 'Reading' }),
  },
  compute: ({ ebit, interest, da }) => {
    const coverage = ebit / interest;
    return {
      coverage,
      ebitdaCoverage: da === null ? null : (ebit + da) / interest,
      cushion: coverage > 1 ? (1 - 1 / coverage) * 100 : null,
      surplus: ebit - interest,
      reading:
        coverage < 1
          ? 'Operating profit does not cover interest.'
          : coverage < 1.5
            ? 'Thin cover.'
            : coverage < 3
              ? 'Moderate cover.'
              : 'Comfortable cover.',
    };
  },
  examples: [
    {
      title: 'Healthy borrower',
      inputs: { ebit: 900000, interest: 200000, da: 300000 },
      outputs: { coverage: 4.5, ebitdaCoverage: 6, cushion: 77.77777778, surplus: 700000 },
    },
    {
      title: 'Not covered',
      inputs: { ebit: 80000, interest: 100000, da: null },
      outputs: { coverage: 0.8, cushion: null, ebitdaCoverage: null },
    },
  ],
});
