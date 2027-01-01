import { check, defineFormula, f, solve } from 'formulast';

const KW = 1e-14;

/** [H⁺] for a strong (k = Infinity) or weak monoprotic acid, from charge balance. */
function acidH(c: number, k: number) {
  const x = solve(
    (lg) => {
      const h = 10 ** lg;
      return h - KW / h - (k === Infinity ? c : (c * k) / (k + h));
    },
    -8,
    3,
  );
  return 10 ** x!;
}

export default defineFormula({
  title: 'pH and pOH',
  summary:
    'Converts between pH, pOH, and ion concentrations, or estimates pH from an acid or base.',
  about:
    'pH measures how acidic a water solution is. At 25 °C, 7 is neutral, lower is acidic, higher is basic, and pH + pOH = 14. Start from any known value, or from the concentration of an acid or base that exchanges one proton. The estimate includes the ions water itself supplies, so very dilute solutions come out near 7. It treats the solution as ideal, which drifts at high concentration.',
  tags: [
    'ph',
    'poh',
    'acidity',
    'acid',
    'base',
    'hydrogen ion',
    'ka',
    'alkalinity',
    'what is the ph',
  ],
  equation:
    'pH = −log₁₀[H⁺]\npH + pOH = 14\n[H⁺][OH⁻] = 1.0 × 10⁻¹⁴\n[H⁺] = [OH⁻] + c·Ka ÷ (Ka + [H⁺])',
  inputs: {
    known: f.choice({
      label: 'I know the',
      default: 'ph',
      options: {
        ph: 'pH',
        poh: 'pOH',
        h: '[H⁺] in mol/L',
        oh: '[OH⁻] in mol/L',
        strongAcid: 'Strong acid concentration in mol/L',
        strongBase: 'Strong base concentration in mol/L',
        weakAcid: 'Weak acid concentration in mol/L',
        weakBase: 'Weak base concentration in mol/L',
      },
    }),
    value: f.number({
      label: 'pH',
      min: -2,
      max: 16,
      follows: {
        known: {
          poh: { label: 'pOH' },
          h: { label: '[H⁺]', unit: 'mol/L', min: 1e-16, max: 10 },
          oh: { label: '[OH⁻]', unit: 'mol/L', min: 1e-16, max: 10 },
          strongAcid: { label: 'Strong acid concentration', unit: 'mol/L', min: 1e-16, max: 10 },
          strongBase: { label: 'Strong base concentration', unit: 'mol/L', min: 1e-16, max: 10 },
          weakAcid: { label: 'Weak acid concentration', unit: 'mol/L', min: 1e-16, max: 10 },
          weakBase: { label: 'Weak base concentration', unit: 'mol/L', min: 1e-16, max: 10 },
        },
      },
    }),
    constant: f.optional(
      f.number({
        label: 'Ka or Kb',
        min: 1e-14,
        max: 10,
        when: { known: ['weakAcid', 'weakBase'] },
        follows: { known: { weakAcid: { label: 'Ka' }, weakBase: { label: 'Kb' } } },
        help: 'The dissociation constant, such as 1.8e-5.',
      }),
    ),
  },
  outputs: {
    ph: f.number({ label: 'pH', decimals: 2 }),
    poh: f.number({ label: 'pOH', decimals: 2 }),
    nature: f.text({ label: 'Nature' }),
    hydrogen: f.number({ label: '[H⁺]', unit: 'mol/L' }),
    hydroxide: f.number({ label: '[OH⁻]', unit: 'mol/L' }),
    ionized: f.optional(f.percent({ label: 'Share ionized', decimals: 2 })),
  },
  compute: ({ known, value, constant }) => {
    let ph: number;
    let ionized: number | null = null;
    if (known === 'ph' || known === 'poh') ph = known === 'ph' ? value : 14 - value;
    else {
      check(
        value >= 1e-16 && value <= 10,
        'Enter a concentration between 1e-16 and 10 mol/L.',
        'value',
      );
      if (known === 'h') ph = -Math.log10(value);
      else if (known === 'oh') ph = 14 + Math.log10(value);
      else {
        const weak = known === 'weakAcid' || known === 'weakBase';
        if (weak)
          check(constant !== null, 'Enter the Ka or Kb of the weak acid or base.', 'constant');
        const k = weak ? constant! : Infinity;
        const h = acidH(value, k);
        ionized = weak ? (100 * k) / (k + h) : 100;
        ph = known.endsWith('Acid') ? -Math.log10(h) : 14 + Math.log10(h);
      }
    }
    return {
      ph,
      poh: 14 - ph,
      nature:
        Math.abs(ph - 7) < 0.05
          ? 'Neutral'
          : ph < 3
            ? 'Strongly acidic'
            : ph < 7
              ? 'Acidic'
              : ph <= 11
                ? 'Basic'
                : 'Strongly basic',
      hydrogen: 10 ** -ph,
      hydroxide: 10 ** (ph - 14),
      ionized,
    };
  },
  examples: [
    {
      title: 'Mildly acidic water',
      inputs: { known: 'ph', value: 5.5 },
      outputs: { poh: 8.5, nature: 'Acidic' },
    },
    {
      title: 'Pure water',
      inputs: { known: 'h', value: 1e-7 },
      outputs: { ph: 7, nature: 'Neutral' },
    },
    {
      title: '0.01 M strong base',
      inputs: { known: 'strongBase', value: 0.01 },
      outputs: { ph: 12, poh: 2 },
    },
    {
      title: 'Extremely dilute strong acid',
      inputs: { known: 'strongAcid', value: 1e-8 },
      outputs: { ph: 6.978294 },
      tolerance: 0.00001,
    },
    {
      title: 'Generic weak acid',
      inputs: { known: 'weakAcid', value: 0.1, constant: 1.7378e-5 },
      outputs: { ph: 2.88286 },
      tolerance: 0.0001,
    },
    {
      title: 'Generic weak base',
      inputs: { known: 'weakBase', value: 0.1, constant: 1.77828e-5 },
      outputs: { ph: 11.1221 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { known: 'weakAcid', value: 0.1 }, message: 'Ka or Kb' }],
});
