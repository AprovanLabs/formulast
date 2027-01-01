import { check, defineFormula, f, sum } from 'formulast';
import { alpha, out, pValue, readNumbers, verdict, verdictField } from '../_shared/common';
import { chi2Isf, chi2Sf } from '../_shared/dist';

export default defineFormula({
  title: 'Chi-square test',
  summary: 'Tests whether counts fit expected proportions or whether two categories are related.',
  about:
    'Enter one row of counts for a goodness-of-fit test, which compares them with equal shares or with expected weights you supply. Enter two or more rows for a test of independence on a contingency table. Use raw counts, with each subject counted once. The p-value is approximate and becomes unreliable when expected counts fall below about 5. Yates’ correction applies only to 2×2 tables and makes the test more conservative. Cramér’s V, computed without the correction, measures the strength of an association from 0 to 1.',
  tags: [
    'chi squared',
    'chi2',
    'goodness of fit',
    'contingency table',
    'test of independence',
    'cramers v',
    'hypothesis test',
    'p value',
    'are these variables independent',
  ],
  equation:
    'χ² = Σ (O − E)² ÷ E\nE (independence) = row total × column total ÷ grand total\ndf = k − 1, or (rows − 1)(columns − 1)\nCramér’s V = √(χ² ÷ (n × (min(rows, columns) − 1)))',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 7.4.5 Comparing classifications by two characteristics',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section4/prc45.htm',
    },
  ],
  inputs: {
    counts: f.text({
      label: 'Observed counts',
      help: 'Separate rows with new lines or semicolons, and counts with commas or spaces. A single row runs a goodness-of-fit test.',
      multiline: true,
      maxLength: 4000,
    }),
    expected: f.optional(
      f.text({
        label: 'Expected weights',
        help: 'Goodness of fit only: relative weights or percentages, one per count. Blank means equal; ignored for tables.',
        maxLength: 1000,
      }),
    ),
    yates: f.boolean({
      label: 'Apply Yates’ correction to 2×2 tables',
      default: false,
      advanced: true,
    }),
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    test: f.text({ label: 'Test' }),
    statistic: out('Chi-square statistic'),
    df: f.integer({ label: 'Degrees of freedom' }),
    critical: out('Critical value'),
    cramersV: f.optional(out('Cramér’s V')),
    smallest: out('Smallest expected count'),
    reliability: f.text({ label: 'Expected counts check' }),
    cells: f.table({
      label: 'Cells',
      max: 400,
      columns: {
        cell: f.text({ label: 'Cell' }),
        observed: f.integer({ label: 'Observed' }),
        expected: out('Expected'),
        contribution: out('Contribution to χ²'),
      },
    }),
  },
  compute: ({ counts, expected, yates, alpha }) => {
    const rows = counts
      .split(/[\n|;]/)
      .map((line) => readNumbers(line, 'counts'))
      .filter((r) => r.length);
    check(rows.length > 0, 'Enter some counts.', 'counts');
    const R = rows.length;
    const C = rows[0].length;
    check(C >= 2, 'Enter at least two counts in each row.', 'counts');
    check(R <= 20 && C <= 20, 'Use at most 20 rows and 20 columns.', 'counts');
    check(
      rows.every((r) => r.length === C),
      'Give every row the same number of counts.',
      'counts',
    );
    check(
      rows.every((r) => r.every((v) => Number.isInteger(v) && v >= 0 && v <= 1e9)),
      'Counts must be whole numbers from 0 to 1,000,000,000.',
      'counts',
    );
    const rowTotals = rows.map(sum);
    const total = sum(rowTotals);
    check(total > 0, 'At least one count must be above zero.', 'counts');
    let E: number[][];
    let df: number;
    if (R === 1) {
      const w = expected === null ? rows[0].map(() => 1) : readNumbers(expected, 'expected');
      check(w.length === C, `Give ${C} expected weights, one for each count.`, 'expected');
      check(
        w.every((v) => v >= 1e-9),
        'Every expected weight must be above zero.',
        'expected',
      );
      const W = sum(w);
      E = [w.map((v) => (total * v) / W)];
      df = C - 1;
    } else {
      const colTotals = rows[0].map((_, j) => sum(rows.map((r) => r[j])));
      check(
        rowTotals.every((v) => v > 0) && colTotals.every((v) => v > 0),
        'Remove any row or column that holds only zeros.',
        'counts',
      );
      E = rowTotals.map((rt) => colTotals.map((ct) => (rt * ct) / total));
      df = (R - 1) * (C - 1);
    }
    const correct = yates && R === 2 && C === 2;
    const cells = [];
    let statistic = 0;
    let plain = 0;
    let smallest = Infinity;
    let low = 0;
    for (let i = 0; i < R; i++)
      for (let j = 0; j < C; j++) {
        const e = E[i][j];
        const d = Math.abs(rows[i][j] - e);
        const adj = correct ? Math.max(0, d - 0.5) : d;
        const contribution = (adj * adj) / e;
        statistic += contribution;
        plain += (d * d) / e;
        smallest = Math.min(smallest, e);
        if (e < 5) low++;
        cells.push({
          cell: R === 1 ? `${j + 1}` : `Row ${i + 1}, col ${j + 1}`,
          observed: rows[i][j],
          contribution,
          expected: e,
        });
      }
    const p = chi2Sf(statistic, df);
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      test:
        R === 1 ? 'Goodness of fit' : correct ? 'Independence, Yates corrected' : 'Independence',
      statistic,
      df,
      critical: chi2Isf(alpha, df),
      cramersV: R === 1 ? null : Math.sqrt(plain / (total * (Math.min(R, C) - 1))),
      smallest,
      reliability: low === 0 ? 'All at least 5' : `${low} of ${R * C} below 5; interpret with care`,
      cells,
    };
  },
  examples: [
    {
      title: 'Preference by age group',
      inputs: { counts: '30, 20, 10\n20, 25, 15\n10, 15, 25' },
      outputs: {
        statistic: 19.125,
        pValue: 0.0007427210603,
        df: 4,
        critical: 9.487729037,
        cramersV: 0.2371708245,
        smallest: 14.70588235,
      },
    },
    {
      title: 'Is a die fair?',
      inputs: { counts: '8, 12, 9, 11, 6, 14' },
      outputs: { statistic: 4.2, pValue: 0.5209949534, df: 5, cramersV: null },
    },
    {
      title: 'Mendel’s 9:3:3:1 peas',
      inputs: { counts: '315 101 108 32', expected: '9 3 3 1' },
      outputs: {
        statistic: 0.4700239808,
        pValue: 0.9254258951,
      },
    },
    {
      title: '2×2 table with Yates’ correction',
      inputs: { counts: '10, 20\n18, 12', yates: true },
      outputs: { statistic: 3.28125, pValue: 0.07007553859 },
    },
    {
      title: 'Rows separated by a semicolon',
      inputs: { counts: '10, 20; 30, 40' },
      outputs: { test: 'Independence', statistic: 0.7936507937, df: 1, pValue: 0.3729984836 },
    },
  ],
  refusals: [
    { inputs: { counts: '1, 2, 3\n4, 5' }, message: 'same number' },
    { inputs: { counts: '0, 0\n4, 5' }, message: 'only zeros' },
  ],
});
