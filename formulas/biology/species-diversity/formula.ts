import { check, defineFormula, f, sum } from 'formulast';

const BASE = { ln: Math.E, log2: 2, log10: 10 };

export default defineFormula({
  title: 'Species diversity',
  summary:
    'Calculates the Shannon and Simpson diversity indices and evenness from counts of each species.',
  about:
    'Diversity rises with the number of species and with how evenly individuals are spread among them. Shannon’s index is sensitive to rare species, and most communities fall between 1.5 and 3.5 with the natural log. Its antilog is the effective number of species: how many equally common species would give the same index. Simpson’s D is the chance that two individuals drawn at random are the same species, so it falls as diversity rises. Textbooks often report 1 − D or 1/D under the same name. Pielou’s evenness runs from near 0 to 1. Compare samples only when they were collected the same way and use the same log base.',
  tags: [
    'species diversity',
    'shannon index',
    'simpson index',
    'biodiversity',
    'evenness',
    'shannon wiener',
    'ecology',
    'species richness',
  ],
  equation:
    'H′ = −Σ pᵢ ln pᵢ\neffective species = e^H′\nJ′ = H′ ÷ ln S\nD = Σ pᵢ², or Σ nᵢ(nᵢ − 1) ÷ [N(N − 1)] for a finite sample',
  sources: [
    {
      title:
        'Shannon, C. E. (1948). A mathematical theory of communication. Bell System Technical Journal 27:379–423',
    },
    { title: 'Simpson, E. H. (1949). Measurement of diversity. Nature 163:688' },
    {
      title:
        'Pielou, E. C. (1966). The measurement of diversity in different types of biological collections. Journal of Theoretical Biology 13:131–144',
    },
  ],
  inputs: {
    counts: f.list({
      label: 'Count of each species',
      of: f.number({ label: 'Count', min: 0, max: 1e9 }),
      min: 1,
      max: 500,
      help: 'One number per species. Zeros are ignored.',
    }),
    base: f.choice({
      label: 'Logarithm base',
      default: 'ln',
      options: { ln: 'Natural log', log2: 'Base 2', log10: 'Base 10' },
    }),
    finite: f.boolean({
      label: 'Finite-sample form of Simpson’s D',
      default: false,
      help: 'Uses n(n − 1) ÷ N(N − 1), for sampling without replacement.',
      advanced: true,
    }),
  },
  outputs: {
    shannon: f.number({ label: 'Shannon index H′', decimals: 3 }),
    effective: f.number({ label: 'Effective number of species', decimals: 2 }),
    evenness: f.optional(f.number({ label: 'Pielou’s evenness J′', decimals: 3 })),
    simpson: f.number({ label: 'Simpson’s D', decimals: 3 }),
    gini: f.number({ label: 'Simpson’s diversity 1 − D', decimals: 3 }),
    inverse: f.optional(f.number({ label: 'Inverse Simpson 1/D', decimals: 2 })),
    richness: f.integer({ label: 'Species richness' }),
    total: f.number({ label: 'Total individuals' }),
  },
  compute: ({ counts, base, finite }) => {
    const c = counts.filter((x) => x > 0);
    const n = sum(c);
    check(n > 0, 'Enter at least one count above zero.', 'counts');
    check(
      !finite || (n > 1 && c.every(Number.isInteger)),
      'The finite-sample form needs whole counts totaling at least 2.',
      'counts',
    );
    const s = c.length;
    const h = Math.abs(sum(c.map((x) => (x / n) * Math.log(x / n))));
    const d = finite
      ? sum(c.map((x) => x * (x - 1))) / (n * (n - 1))
      : sum(c.map((x) => (x / n) ** 2));
    return {
      shannon: h / Math.log(BASE[base]),
      effective: Math.exp(h),
      evenness: s > 1 ? h / Math.log(s) : null,
      simpson: d,
      gini: 1 - d,
      inverse: d > 0 ? 1 / d : null,
      richness: s,
      total: n,
    };
  },
  examples: [
    {
      title: 'Woodland bird survey',
      inputs: { counts: [34, 21, 15, 9, 6, 3, 2, 1] },
      outputs: {
        shannon: 1.657456306,
        richness: 8,
        total: 91,
        simpson: 0.235841082,
        gini: 0.764158918,
        effective: 5.245949765,
        evenness: 0.7970679975,
        inverse: 4.240143369,
      },
    },
    {
      title: 'Three species',
      inputs: { counts: [50, 30, 20] },
      outputs: { shannon: 1.0297, simpson: 0.38, effective: 2.8 },
      tolerance: 0.001,
    },
    {
      title: 'Four species',
      inputs: { counts: [40, 30, 20, 10] },
      outputs: { shannon: 1.28, simpson: 0.3 },
      tolerance: 0.001,
    },
    {
      title: 'Perfectly even, in bits',
      inputs: { counts: [10, 10, 10, 10], base: 'log2' },
      outputs: { shannon: 2, evenness: 1, effective: 4, inverse: 4 },
    },
    {
      title: 'Finite sample in base 10',
      inputs: { counts: [12, 7, 0, 5, 1], base: 'log10', finite: true },
      outputs: {
        shannon: 0.5035115585,
        richness: 4,
        total: 25,
        simpson: 0.3233333333,
        gini: 0.6766666667,
        effective: 3.18795042,
        evenness: 0.8363145961,
        inverse: 3.092783505,
      },
    },
    {
      title: 'A single species',
      inputs: { counts: [25] },
      outputs: { shannon: 0, simpson: 1, richness: 1 },
    },
  ],
  refusals: [{ inputs: { counts: [0, 0] }, message: 'above zero' }],
});
