import { check, defineFormula, f } from 'formulast';
import { chi2Sf1, need, openstax } from '../_shared/common';

export default defineFormula({
  title: 'Hardy-Weinberg equilibrium',
  summary:
    'Finds allele and genotype frequencies and the carrier rate for a gene, and tests counts for equilibrium.',
  about:
    'In a large, randomly mating population free of selection, mutation, and migration, genotype shares follow p² + 2pq + q². Start from how common a recessive trait is, from a known allele frequency, or from observed genotype counts. With counts, a chi-square test with one degree of freedom checks whether they fit. The test is unreliable when an expected count is below 5. A positive inbreeding coefficient F means fewer heterozygotes than expected.',
  tags: [
    'hardy weinberg',
    'allele frequency',
    'carrier frequency',
    'genotype frequency',
    'population genetics',
    'chi square',
    'genetics',
    'p2 + 2pq + q2',
  ],
  caution:
    'For study and teaching. Real populations often break these assumptions, so don’t use this to judge anyone’s genetic risk.',
  equation:
    'p + q = 1\np² + 2pq + q² = 1\nq = √(recessive share), or (2 × aa + Aa) ÷ (2n)\nχ² = Σ (observed − expected)² ÷ expected, 1 df\nF = 1 − observed Aa ÷ expected Aa',
  sources: [openstax('19.2 Population Genetics', '19-2-population-genetics')],
  inputs: {
    from: f.choice({
      label: 'Start from',
      default: 'incidence',
      options: {
        incidence: 'Frequency of the recessive trait',
        allele: 'Allele frequency',
        counts: 'Genotype counts',
      },
    }),
    oneInN: f.optional(
      f.number({
        label: 'One recessive individual in every',
        min: 1.01,
        max: 1e9,
        when: { from: 'incidence' },
        help: 'For 1 in 2,500, enter 2500.',
      }),
    ),
    q: f.optional(
      f.number({
        label: 'Frequency of allele a (q)',
        min: 0.000001,
        max: 0.999999,
        when: { from: 'allele' },
        help: 'As a fraction between 0 and 1.',
      }),
    ),
    homA: f.optional(
      f.integer({ label: 'Homozygous dominant (AA)', min: 0, max: 1e9, when: { from: 'counts' } }),
    ),
    het: f.optional(
      f.integer({ label: 'Heterozygous (Aa)', min: 0, max: 1e9, when: { from: 'counts' } }),
    ),
    homRec: f.optional(
      f.integer({ label: 'Homozygous recessive (aa)', min: 0, max: 1e9, when: { from: 'counts' } }),
    ),
  },
  headline: { from: { counts: 'chi2', allele: 'carriers' } },
  outputs: {
    carriers: f.percent({ label: 'Carriers (Aa)', decimals: 2 }),
    oneIn: f.number({ label: 'One carrier in every', decimals: 1 }),
    p: f.number({ label: 'Frequency of A (p)', decimals: 4 }),
    qFreq: f.number({ label: 'Frequency of a (q)', decimals: 4 }),
    dominant: f.percent({ label: 'Homozygous AA', decimals: 2 }),
    recessive: f.percent({ label: 'Homozygous aa', decimals: 2 }),
    amongUnaffected: f.percent({ label: 'Carriers among those without the trait', decimals: 2 }),
    chi2: f.optional(f.number({ label: 'Chi-square statistic', decimals: 3 })),
    pValue: f.optional(f.number({ label: 'p-value' })),
    verdict: f.optional(f.text({ label: 'Conclusion' })),
    fis: f.optional(f.number({ label: 'Inbreeding coefficient F', decimals: 3 })),
    fit: f.table({
      label: 'Observed and expected',
      columns: {
        genotype: f.text({ label: 'Genotype' }),
        observed: f.number({ label: 'Observed', decimals: 0 }),
        expected: f.number({ label: 'Expected', decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    let q: number;
    let obs: number[] = [];
    if (i.from === 'incidence')
      q = Math.sqrt(1 / need(i.oneInN, 'how common the trait is', 'oneInN'));
    else if (i.from === 'allele') q = need(i.q, 'the allele frequency', 'q');
    else {
      obs = [
        need(i.homA, 'the count of AA', 'homA'),
        need(i.het, 'the count of Aa', 'het'),
        need(i.homRec, 'the count of aa', 'homRec'),
      ];
      const n = obs[0] + obs[1] + obs[2];
      check(n > 0, 'Enter at least one individual.', 'homA');
      q = (2 * obs[2] + obs[1]) / (2 * n);
      check(q > 0 && q < 1, 'Both alleles must be present in the counts.', 'het');
    }
    const p = 1 - q;
    const h = 2 * p * q;
    const base = {
      carriers: 100 * h,
      oneIn: 1 / h,
      p,
      qFreq: q,
      dominant: 100 * p * p,
      recessive: 100 * q * q,
      amongUnaffected: (200 * q) / (1 + q),
    };
    if (!obs.length)
      return { ...base, chi2: null, pValue: null, verdict: null, fis: null, fit: [] };
    const n = obs[0] + obs[1] + obs[2];
    const exp = [p * p * n, h * n, q * q * n];
    const chi2 = obs.reduce((s, o, k) => s + (o - exp[k]) ** 2 / exp[k], 0);
    const pValue = chi2Sf1(chi2);
    const small = exp.some((e) => e < 5)
      ? ' (an expected count is below 5, so treat this with care)'
      : '';
    return {
      ...base,
      chi2,
      pValue,
      verdict:
        (pValue < 0.05
          ? 'Departs from equilibrium at α = 0.05'
          : 'Consistent with equilibrium at α = 0.05') + small,
      fis: 1 - obs[1] / exp[1],
      fit: ['AA', 'Aa', 'aa'].map((genotype, k) => ({
        genotype,
        observed: obs[k],
        expected: exp[k],
      })),
    };
  },
  examples: [
    {
      title: 'Recessive trait in 1 of 2,500',
      inputs: { oneInN: 2500 },
      outputs: {
        carriers: 3.92,
        oneIn: 25.51020408,
        p: 0.98,
        qFreq: 0.02,
        dominant: 96.04,
        recessive: 0.04,
        amongUnaffected: 3.921568627,
      },
    },
    {
      title: 'Known allele frequency',
      inputs: { from: 'allele', q: 0.3 },
      outputs: {
        carriers: 42,
        oneIn: 2.380952381,
        p: 0.7,
        qFreq: 0.3,
        dominant: 49,
        recessive: 9,
        amongUnaffected: 46.15384615,
      },
    },
    {
      title: 'Counts that fit equilibrium',
      inputs: { from: 'counts', homA: 100, het: 50, homRec: 10 },
      outputs: { chi2: 1.176, pValue: 0.278 },
      tolerance: 0.001,
    },
    {
      title: 'Too few heterozygotes',
      inputs: { from: 'counts', homA: 30, het: 20, homRec: 50 },
      outputs: {
        carriers: 48,
        oneIn: 2.083333333,
        p: 0.4,
        qFreq: 0.6,
        dominant: 16,
        recessive: 36,
        amongUnaffected: 75,
        chi2: 34.02777778,
        pValue: 5.433087474e-9,
        fis: 0.5833333333,
      },
      tolerance: 1e-6,
    },
    {
      title: 'Rare allele in a large sample',
      inputs: { from: 'counts', homA: 1469, het: 138, homRec: 5 },
      outputs: { chi2: 0.831, pValue: 0.362 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { from: 'counts', homA: 20, het: 0, homRec: 0 }, message: 'Both alleles' }],
});
