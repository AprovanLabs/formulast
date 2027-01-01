import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Savings growth',
  summary: 'Grows a balance at a fixed yearly rate.',
  about: 'A fixture for tests. It compounds a balance once a year for a number of years.',
  tags: ['savings', 'interest'],
  caution: 'Only a fixture for tests.',
  inputs: {
    balance: f.money({ label: 'Balance', min: 0, max: 1e9 }),
    rate: f.percent({ label: 'Rate', min: 0, max: 100, default: 10 }),
    years: f.integer({ label: 'Years', min: 1, max: 50, default: 2 }),
  },
  outputs: {
    total: f.money({ label: 'Total' }),
    path: f.table({
      label: 'Path',
      columns: { year: f.integer({ label: 'Year' }), value: f.money({ label: 'Value' }) },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['value'] },
  compute: ({ balance, rate, years }) => {
    const path = Array.from({ length: years }, (_, i) => ({
      year: i + 1,
      value: balance * (1 + rate / 100) ** (i + 1),
    }));
    return { total: path[years - 1].value, path };
  },
  examples: [
    { title: 'Two years', inputs: { balance: 100 }, outputs: { total: 121 } },
    {
      title: 'One year',
      inputs: { balance: 200, rate: 5, years: 1 },
      outputs: { total: 210, path: [{ year: 1 }] },
    },
  ],
});
