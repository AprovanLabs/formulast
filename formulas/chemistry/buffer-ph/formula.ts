import { check, defineFormula, f, steps } from 'formulast';

export default defineFormula({
  title: 'Buffer pH',
  summary: 'Estimates the pH of a buffer with the Henderson–Hasselbalch equation.',
  about:
    'A buffer pairs a weak acid with its conjugate base and resists changes in pH. Enter both as concentrations or as amounts in the same unit, since only their ratio matters. The estimate is reliable when the ratio lies between about 0.1 and 10 and both are well above the Ka. Give a target pH to see the ratio that reaches it.',
  tags: [
    'buffer',
    'henderson hasselbalch',
    'henderson-hasselbalch',
    'pka',
    'ph',
    'conjugate base',
    'acid',
    'what ph will a buffer have',
  ],
  equation: 'pH = pKa + log₁₀([A⁻] ÷ [HA])\n[A⁻] ÷ [HA] = 10^(pH − pKa)',
  inputs: {
    pka: f.number({ label: 'pKa of the weak acid', min: 0, max: 14, step: 0.1 }),
    acid: f.number({
      label: 'Weak acid [HA]',
      min: 1e-9,
      max: 1e6,
      help: 'Concentration or amount, in any unit shared with the base.',
    }),
    base: f.number({ label: 'Conjugate base [A⁻]', min: 1e-9, max: 1e6 }),
    target: f.optional(f.number({ label: 'Target pH', min: 0, max: 14 })),
  },
  outputs: {
    ph: f.number({ label: 'Buffer pH', decimals: 2 }),
    ratio: f.number({ label: 'Base to acid ratio' }),
    baseShare: f.percent({ label: 'Share in base form', decimals: 1 }),
    range: f.text({ label: 'Useful buffering range' }),
    targetRatio: f.optional(f.number({ label: 'Ratio for the target pH' })),
    targetShare: f.optional(f.percent({ label: 'Base share for the target pH', decimals: 1 })),
    curve: f.table({
      label: 'pH by composition',
      columns: {
        share: f.percent({ label: 'Share in base form', decimals: 0 }),
        ph: f.number({ label: 'pH', decimals: 2 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'share',
    y: ['ph'],
    scale: 'fit',
    title: 'pH across the buffer’s range',
  },
  compute: ({ pka, acid, base, target }) => {
    const ratio = base / acid;
    const ph = pka + Math.log10(ratio);
    check(ph > -1 && ph < 15, 'That mixture falls outside the range where this equation applies.');
    const t = target === null ? null : 10 ** (target - pka);
    return {
      ph,
      ratio,
      baseShare: (100 * base) / (acid + base),
      range: `pH ${(pka - 1).toFixed(1)} to ${(pka + 1).toFixed(1)}${Math.abs(ph - pka) > 1 ? ' (this mix is outside it)' : ''}`,
      targetRatio: t,
      targetShare: t === null ? null : (100 * t) / (1 + t),
      curve: steps(5, 95, 19).map((share) => ({
        share,
        ph: pka + Math.log10(share / (100 - share)),
      })),
    };
  },
  examples: [
    {
      title: 'Generic buffer with extra base',
      inputs: { pka: 4.76, acid: 0.1, base: 0.15, target: 5 },
      outputs: { ph: 4.93609, ratio: 1.5, baseShare: 60, targetRatio: 1.7378 },
      tolerance: 0.00001,
    },
    {
      title: 'Equal parts near neutral',
      inputs: { pka: 7.2, acid: 0.05, base: 0.05 },
      outputs: { ph: 7.2, range: 'pH 6.2 to 8.2', targetRatio: null },
    },
  ],
});
