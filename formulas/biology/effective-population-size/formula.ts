import { defineFormula, f, mean } from 'formulast';
import { need } from '../_shared/common';

export default defineFormula({
  title: 'Effective population size',
  summary:
    'Estimates the effective size of a breeding population with unequal sexes or changing numbers.',
  about:
    'Effective population size is the number of breeders in an ideal population that would lose genetic variation as fast as the real one. An unbalanced sex ratio pulls it toward four times the rarer sex. When numbers swing between generations, the harmonic mean applies, so one bottleneck weighs heavily. Heterozygosity then drops by 1/(2Ne) each generation. These adjustments cover one factor at a time. Uneven family sizes and overlapping generations lower the true value further. Conservation guidelines often aim for at least 100 in the short term and 1,000 in the long term.',
  tags: [
    'effective population size',
    'ne',
    'genetic drift',
    'sex ratio',
    'bottleneck',
    'heterozygosity',
    'population genetics',
    'conservation',
  ],
  equation:
    'Ne = 4 × Nm × Nf ÷ (Nm + Nf)\n1/Ne = (1/t) Σ 1/Nᵢ\nloss per generation = 1 ÷ (2Ne)\nheterozygosity left after g generations = (1 − 1/(2Ne))^g',
  sources: [
    {
      title:
        'Donovan, T. M. and Welden, C. W. Spreadsheet Exercises in Ecology and Evolution, chapter 26: Effective Population Size',
      url: 'https://blog.uvm.edu/tdonovan-vtcfwru/files/2020/06/26-Donov-pages-303-CB.pdf',
    },
    { title: 'Wright, S. (1931). Evolution in Mendelian populations. Genetics 16:97–159' },
    {
      title:
        'Frankham, R., Bradshaw, C. J. A. and Brook, B. W. (2014). Genetics in conservation management. Biological Conservation 170:56–63',
    },
  ],
  inputs: {
    factor: f.choice({
      label: 'Adjust for',
      default: 'sex',
      options: { sex: 'Unequal sex ratio', changing: 'Changing population size' },
    }),
    males: f.optional(
      f.number({ label: 'Breeding males', min: 1, max: 1e9, when: { factor: 'sex' } }),
    ),
    females: f.optional(
      f.number({ label: 'Breeding females', min: 1, max: 1e9, when: { factor: 'sex' } }),
    ),
    sizes: f.list({
      label: 'Breeders in each generation',
      of: f.number({ label: 'Breeders', min: 1, max: 1e9 }),
      max: 200,
      default: [],
      when: { factor: 'changing' },
    }),
    generations: f.integer({ label: 'Generations ahead', min: 1, max: 100000, default: 10 }),
  },
  outputs: {
    ne: f.number({ label: 'Effective population size', decimals: 1 }),
    census: f.number({
      label: 'Census size',
      decimals: 1,
      help: 'Total breeders, or their arithmetic mean over generations.',
    }),
    ratio: f.percent({ label: 'Effective share of census size', decimals: 1 }),
    loss: f.percent({ label: 'Heterozygosity lost per generation', decimals: 2 }),
    remaining: f.percent({ label: 'Heterozygosity remaining', decimals: 1 }),
  },
  compute: ({ factor, males, females, sizes, generations }) => {
    let ne: number;
    let census: number;
    if (factor === 'sex') {
      const m = need(males, 'the number of breeding males', 'males');
      const w = need(females, 'the number of breeding females', 'females');
      census = m + w;
      ne = (4 * m * w) / census;
    } else {
      need(sizes.length ? sizes : null, 'the number of breeders in each generation', 'sizes');
      census = mean(sizes);
      ne = 1 / mean(sizes.map((s) => 1 / s));
    }
    const loss = 1 / (2 * ne);
    return {
      ne,
      census,
      ratio: (100 * ne) / census,
      loss: 100 * loss,
      remaining: 100 * (1 - loss) ** generations,
    };
  },
  examples: [
    {
      title: '10 males and 100 females',
      inputs: { males: 10, females: 100 },
      outputs: { ne: 36.36363636, ratio: 33.05785124, loss: 1.375, remaining: 87.07032433 },
    },
    {
      title: 'Balanced sexes',
      inputs: { males: 50, females: 50, generations: 20 },
      outputs: { ne: 100, ratio: 100, loss: 0.5, remaining: 90.46104803 },
    },
    {
      title: 'One bottleneck generation',
      inputs: { factor: 'changing', sizes: [1000, 10, 1000] },
      outputs: { ne: 29.4, census: 670 },
      tolerance: 0.02,
    },
    {
      title: 'Fluctuating herd',
      inputs: { factor: 'changing', sizes: [200, 80, 150, 40, 120], generations: 25 },
      outputs: { ne: 86.95652174, ratio: 73.69196758, loss: 0.575, remaining: 86.57449989 },
    },
  ],
});
