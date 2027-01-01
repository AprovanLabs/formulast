import { check, defineFormula, f } from 'formulast';
import { chi2Sf1, openstax } from '../_shared/common';

const count = (label: string) => f.integer({ label, min: 0, max: 1e8 });

export default defineFormula({
  title: 'Recombination frequency',
  summary: 'Finds how often two genes recombine in a test cross and the map distance between them.',
  about:
    'In a two-point test cross, offspring with a new mix of the two traits are recombinants. One percent recombination equals one centimorgan. That holds well below about 10%. Over longer distances double crossovers go unseen, so the raw figure runs short. The Haldane and Kosambi map functions correct for this; Kosambi allows for interference between crossovers and is the more common choice. A frequency near 50% means the genes assort independently. A chi-square test asks whether recombinants are scarcer than that.',
  tags: [
    'recombination frequency',
    'centimorgan',
    'map units',
    'genetic linkage',
    'test cross',
    'gene mapping',
    'genetics',
    'kosambi',
  ],
  equation:
    'r = recombinants ÷ total\ndistance (cM) = 100r\nHaldane: −50 ln(1 − 2r)\nKosambi: 25 ln[(1 + 2r) ÷ (1 − 2r)]\nSE = √[r(1 − r) ÷ n]',
  sources: [
    openstax(
      '13.1 Chromosomal Theory and Genetic Linkage',
      '13-1-chromosomal-theory-and-genetic-linkage',
    ),
    {
      title:
        'Haldane, J. B. S. (1919). The combination of linkage values and the calculation of distances between the loci of linked factors. Journal of Genetics 8:299–309',
    },
    {
      title:
        'Kosambi, D. D. (1944). The estimation of map distances from recombination values. Annals of Eugenics 12:172–175',
    },
  ],
  inputs: {
    parental1: count('Parental class 1'),
    parental2: count('Parental class 2'),
    recombinant1: count('Recombinant class 1'),
    recombinant2: count('Recombinant class 2'),
  },
  outputs: {
    distance: f.number({ label: 'Map distance', unit: 'cM', decimals: 1 }),
    frequency: f.percent({ label: 'Recombination frequency', decimals: 2 }),
    se: f.percent({ label: 'Standard error', decimals: 2 }),
    kosambi: f.optional(f.number({ label: 'Kosambi distance', unit: 'cM', decimals: 1 })),
    haldane: f.optional(f.number({ label: 'Haldane distance', unit: 'cM', decimals: 1 })),
    total: f.integer({ label: 'Total offspring' }),
    chi2: f.number({ label: 'Chi-square against independence', decimals: 2 }),
    pValue: f.number({ label: 'p-value' }),
    verdict: f.text({ label: 'Conclusion' }),
  },
  compute: (i) => {
    const k = i.recombinant1 + i.recombinant2;
    const n = i.parental1 + i.parental2 + k;
    check(n > 0, 'Enter at least one offspring.', 'parental1');
    const r = k / n;
    const chi2 = (n - 2 * k) ** 2 / n;
    const pValue = chi2Sf1(chi2);
    let verdict = 'Linked: fewer recombinants than independent assortment predicts';
    if (r > 0.5) verdict = 'More recombinants than parentals. Check which classes are parental.';
    else if (pValue >= 0.05) verdict = 'No clear evidence of linkage at α = 0.05';
    return {
      distance: 100 * r,
      frequency: 100 * r,
      se: 100 * Math.sqrt((r * (1 - r)) / n),
      kosambi: r < 0.5 ? 25 * Math.log((1 + 2 * r) / (1 - 2 * r)) : null,
      haldane: r < 0.5 ? Math.abs(50 * Math.log(1 - 2 * r)) : null,
      total: n,
      chi2,
      pValue,
      verdict,
    };
  },
  examples: [
    {
      title: 'Morgan’s fruit fly cross',
      inputs: { parental1: 965, parental2: 944, recombinant1: 206, recombinant2: 185 },
      outputs: {
        frequency: 17,
        distance: 17,
        total: 2300,
        se: 0.7832485307,
        chi2: 1001.88,
        pValue: 7.008450982e-220,
        haldane: 20.7757722,
        kosambi: 17.70462645,
      },
      tolerance: 1e-6,
    },
    {
      title: 'Closely linked genes',
      inputs: { parental1: 480, parental2: 470, recombinant1: 24, recombinant2: 26 },
      outputs: { distance: 5, frequency: 5, total: 1000 },
    },
    {
      title: 'Genes assorting independently',
      inputs: { parental1: 130, parental2: 122, recombinant1: 126, recombinant2: 122 },
      outputs: {
        ...{
          frequency: 49.6,
          distance: 49.6,
          total: 500,
          se: 2.235996422,
          chi2: 0.032,
          pValue: 0.858027657,
          haldane: 241.4156869,
          kosambi: 137.9363224,
        },
        verdict: 'No clear evidence of linkage at α = 0.05',
      },
    },
    {
      title: 'Exactly half recombinant',
      inputs: { parental1: 50, parental2: 50, recombinant1: 50, recombinant2: 50 },
      outputs: { frequency: 50, chi2: 0, pValue: 1 },
    },
  ],
});
