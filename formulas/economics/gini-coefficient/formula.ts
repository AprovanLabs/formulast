import { check, defineFormula, f, sum } from 'formulast';
import { num, pct } from '../_shared/fields';

type Group = { people: number; income: number };

export default defineFormula({
  title: 'Gini coefficient',
  summary:
    'Measures inequality with the Gini coefficient and draws the Lorenz curve for incomes or grouped shares.',
  about:
    'The Gini coefficient runs from 0, when everyone has the same, to 1, when one person has everything. Enter one value per person or household, or groups with their size and total income, such as income quintiles. With groups, everyone inside a group is treated as equal, which understates inequality somewhat. The small-sample correction multiplies by n ÷ (n − 1). Negative values such as net debts are not supported. The Palma ratio compares the share of the top 10% with that of the bottom 40%.',
  tags: [
    'gini index',
    'gini',
    'lorenz curve',
    'income inequality',
    'wealth inequality',
    'palma ratio',
    'how unequal is income',
  ],
  equation:
    'G = 1 − Σ (Xₖ − Xₖ₋₁)(Yₖ + Yₖ₋₁)\nX = cumulative share of people, Y = cumulative share of income\ncorrected G = G × n ÷ (n − 1)',
  sources: [
    {
      title: 'World Bank, Gini index metadata',
      url: 'https://databank.worldbank.org/metadataglossary/world-development-indicators/series/SI.POV.GINI',
    },
  ],
  inputs: {
    data: f.choice({
      label: 'Data',
      default: 'people',
      options: { people: 'One value per person', groups: 'Groups' },
    }),
    values: f.list({
      label: 'Incomes or wealth',
      of: f.number({ label: 'Value', min: 0, max: 1e12 }),
      max: 1000,
      default: [],
      when: { data: 'people' },
      help: 'One value per person or household, separated by commas or spaces.',
    }),
    groups: f.table({
      label: 'Groups',
      help: 'Size and total income of each group, in any units. Shares work too.',
      max: 200,
      default: [],
      when: { data: 'groups' },
      columns: {
        people: f.number({ label: 'People or share', min: 1e-6, max: 1e12 }),
        income: f.number({ label: 'Total income', min: 0, max: 1e15 }),
      },
    }),
    correct: f.boolean({
      label: 'Correct for small samples',
      default: false,
      when: { data: 'people' },
      advanced: true,
    }),
  },
  outputs: {
    gini: num('Gini coefficient', 3),
    index: num('Gini index (0 to 100)', 1),
    bottom50: pct('Share held by the bottom 50%', 1),
    top10: pct('Share held by the top 10%', 1),
    top20: pct('Share held by the top 20%', 1),
    palma: f.optional(num('Palma ratio', 2)),
    curve: f.table({
      label: 'Lorenz curve',
      
      columns: {
        people: pct('Cumulative people', 1),
        income: pct('Cumulative income', 1),
        equal: pct('Perfect equality', 1),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'people',
    y: ['income', 'equal'],
    title: 'Lorenz curve',
  },
  compute: ({ data, values, groups, correct }) => {
    const g: Group[] = data === 'people' ? values.map((income) => ({ people: 1, income })) : groups;
    check(
      g.length >= 2,
      data === 'people' ? 'Enter at least two values.' : 'Enter at least two groups.',
      data === 'people' ? 'values' : 'groups',
    );
    const N = sum(g.map((x) => x.people));
    const Y = sum(g.map((x) => x.income));
    check(Y > 0, 'Total income must be above zero.', data === 'people' ? 'values' : 'groups');
    g.sort((p, q) => p.income / p.people - q.income / q.people);
    const X = [0];
    const L = [0];
    let n = 0;
    let y = 0;
    let area = 0;
    for (const r of g) {
      const x0 = n / N;
      const y0 = y / Y;
      n += r.people;
      y += r.income;
      area += (n / N - x0) * (y0 + y / Y);
      X.push(n / N);
      L.push(y / Y);
    }
    const at = (p: number) => {
      let k = 1;
      while (k < X.length - 1 && X[k] < p) k++;
      return L[k - 1] + ((L[k] - L[k - 1]) * (p - X[k - 1])) / (X[k] - X[k - 1]);
    };
    let gini = Math.max(0, 1 - area);
    if (correct) gini *= g.length / (g.length - 1);
    const b40 = at(0.4);
    const t10 = 1 - at(0.9);
    // Thin long lists for display.
    const every = Math.ceil(g.length / 100);
    const curve = X.map((x, k) => ({ people: x * 100, income: L[k] * 100, equal: x * 100 })).filter(
      (_, k) => k % every === 0 || k === X.length - 1,
    );
    return {
      gini,
      index: gini * 100,
      bottom50: at(0.5) * 100,
      top10: t10 * 100,
      top20: (1 - at(0.8)) * 100,
      palma: b40 > 0 ? t10 / b40 : null,
      curve,
    };
  },
  examples: [
    {
      title: 'Ten household incomes',
      inputs: { values: [18000, 26000, 32000, 38000, 45000, 52000, 61000, 74000, 96000, 158000] },
      outputs: { gini: 0.339333, bottom50: 26.5, top10: 26.3333, top20: 42.3333, palma: 1.38596 },
      tolerance: 0.001,
    },
    {
      title: 'Equal incomes',
      inputs: { values: [5, 5, 5, 5] },
      outputs: { gini: 0, palma: 0.25 },
    },
    {
      title: 'One person has everything, corrected',
      inputs: { values: [0, 0, 0, 100], correct: true },
      outputs: { gini: 1, palma: null },
    },
    {
      title: 'Income quintiles',
      inputs: {
        data: 'groups',
        groups: [5, 10, 15, 25, 45].map((income) => ({ people: 20, income })),
      },
      outputs: { gini: 0.38, bottom50: 22.5, top10: 22.5, palma: 1.5 },
    },
  ],
  refusals: [{ inputs: { values: [0, 0] }, message: 'above zero' }],
});
