import { defineFormula, f } from 'formulast';
import { alpha, out } from '../_shared/common';

type Method = 'holm' | 'bonferroni' | 'sidak' | 'hochberg' | 'bh' | 'by';

function adjust(p: number[], method: Method): number[] {
  const m = p.length;
  if (method === 'bonferroni') return p.map((v) => Math.min(1, v * m));
  if (method === 'sidak') return p.map((v) => -Math.expm1(m * Math.log1p(-v)));
  const order = p.map((_, i) => i).sort((i, j) => p[i] - p[j]);
  const res = new Array<number>(m);
  if (method === 'holm') {
    let run = 0;
    for (let i = 0; i < m; i++) {
      run = Math.max(run, Math.min(1, (m - i) * p[order[i]]));
      res[order[i]] = run;
    }
    return res;
  }
  let c = 1;
  if (method === 'by') {
    c = 0;
    for (let i = 1; i <= m; i++) c += 1 / i;
  }
  let run = 1;
  for (let i = m - 1; i >= 0; i--) {
    const v = p[order[i]];
    run = Math.min(run, method === 'hochberg' ? (m - i) * v : (c * m * v) / (i + 1));
    res[order[i]] = run;
  }
  return res;
}

const six = [0.01, 0.04, 0.03, 0.005, 0.2, 0.0004];

export default defineFormula({
  title: 'Multiple testing correction',
  summary: 'Adjusts a set of p-values for running many tests at once.',
  about:
    'Testing many hypotheses makes a false positive somewhere likely. Bonferroni, Holm, Hochberg, and Šidák control the family-wise error rate, the chance of even one false positive. Holm is never less powerful than Bonferroni and makes the same assumptions. Hochberg needs independent or positively related tests, and Šidák needs independent ones. Benjamini–Hochberg instead controls the false discovery rate, the expected share of false positives among the findings, which suits exploratory screens. Benjamini–Yekutieli does the same under any dependence. Include every test you ran, significant or not.',
  tags: [
    'bonferroni',
    'holm',
    'benjamini hochberg',
    'false discovery rate',
    'fdr',
    'adjusted p value',
    'multiple comparisons',
    'family wise error',
    'how to correct p values',
  ],
  equation:
    'Bonferroni: p′ = min(1, m p)\nHolm: p′₍ᵢ₎ = max over j ≤ i of min(1, (m − j + 1) p₍ⱼ₎)\nŠidák: p′ = 1 − (1 − p)ᵐ\nBenjamini–Hochberg: p′₍ᵢ₎ = min over j ≥ i of min(1, m p₍ⱼ₎ ÷ j)',
  sources: [
    {
      title:
        'S. Holm, A simple sequentially rejective multiple test procedure, Scand. J. Statistics 6 (1979)',
    },
    {
      title: 'Y. Benjamini and Y. Hochberg, Controlling the false discovery rate, JRSS B 57 (1995)',
      url: 'https://doi.org/10.1111/j.2517-6161.1995.tb02031.x',
    },
    {
      title: 'R documentation: p.adjust',
      url: 'https://stat.ethz.ch/R-manual/R-devel/library/stats/html/p.adjust.html',
    },
  ],
  inputs: {
    pValues: f.list({
      label: 'p-values',
      of: f.number({ label: 'p-value', min: 0, max: 1 }),
      min: 2,
      max: 1000,
    }),
    method: f.choice({
      label: 'Method',
      default: 'holm',
      options: {
        holm: 'Holm',
        bonferroni: 'Bonferroni',
        hochberg: 'Hochberg',
        sidak: 'Šidák',
        bh: 'Benjamini–Hochberg (FDR)',
        by: 'Benjamini–Yekutieli (FDR)',
      },
    }),
    alpha,
  },
  outputs: {
    significant: f.integer({ label: 'Significant after correction' }),
    before: f.integer({ label: 'Significant before correction' }),
    tests: f.integer({ label: 'Tests' }),
    controls: f.text({ label: 'Controls' }),
    results: f.table({
      label: 'Adjusted p-values',
      max: 1000,
      columns: {
        test: f.integer({ label: 'Test' }),
        raw: out('p-value'),
        adjusted: out('Adjusted'),
        significant: f.boolean({ label: 'Significant' }),
      },
    }),
  },
  compute: ({ pValues, method, alpha }) => {
    const adj = adjust(pValues, method);
    const results = pValues.map((raw, i) => ({
      test: i + 1,
      raw,
      adjusted: adj[i],
      significant: adj[i] <= alpha,
    }));
    return {
      significant: results.filter((r) => r.significant).length,
      before: pValues.filter((v) => v <= alpha).length,
      tests: pValues.length,
      controls:
        method === 'bh' || method === 'by' ? 'False discovery rate' : 'Family-wise error rate',
      results,
    };
  },
  examples: [
    {
      title: 'Holm on six tests',
      inputs: { pValues: six },
      outputs: {
        significant: 3,
        results: [
          { adjusted: 0.04 },
          { adjusted: 0.09 },
          { adjusted: 0.09 },
          { adjusted: 0.025 },
          { adjusted: 0.2 },
          { adjusted: 0.0024 },
        ],
      },
    },
    {
      title: 'Benjamini–Hochberg',
      inputs: { pValues: six, method: 'bh' },
      outputs: {
        significant: 5,
        results: [
          { adjusted: 0.02 },
          { adjusted: 0.048 },
          { adjusted: 0.045 },
          { adjusted: 0.015 },
          { adjusted: 0.2 },
          { adjusted: 0.0024 },
        ],
      },
    },
    {
      title: 'Bonferroni',
      inputs: { pValues: six, method: 'bonferroni' },
      outputs: {
        significant: 2,
        results: [
          { adjusted: 0.06 },
          { adjusted: 0.24 },
          { adjusted: 0.18 },
          { adjusted: 0.03 },
          { adjusted: 1 },
          { adjusted: 0.0024 },
        ],
      },
    },
    {
      title: 'Hochberg',
      inputs: { pValues: six, method: 'hochberg' },
      outputs: {
        significant: 3,
        results: [
          { adjusted: 0.04 },
          { adjusted: 0.08 },
          { adjusted: 0.08 },
          { adjusted: 0.025 },
          { adjusted: 0.2 },
          { adjusted: 0.0024 },
        ],
      },
    },
    {
      title: 'Šidák',
      inputs: { pValues: six, method: 'sidak' },
      outputs: {
        significant: 2,
        results: [
          { adjusted: 0.0585198506 },
          { adjusted: 0.2172422103 },
          { adjusted: 0.1670279951 },
          { adjusted: 0.02962749064 },
          { adjusted: 0.737856 },
          { adjusted: 0.00239760128 },
        ],
      },
    },
    {
      title: 'Benjamini–Yekutieli',
      inputs: { pValues: six, method: 'by' },
      outputs: {
        significant: 3,
        results: [
          { adjusted: 0.049 },
          { adjusted: 0.1176 },
          { adjusted: 0.11025 },
          { adjusted: 0.03675 },
          { adjusted: 0.49 },
          { adjusted: 0.00588 },
        ],
      },
    },
  ],
});
