import { addDays, check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Cash calendar',
  summary: 'Shows a daily balance on a calendar.',
  about: 'A fixture for tests. It spends a fixed amount each day and adds pay every two weeks.',
  tags: ['cash', 'calendar'],
  inputs: {
    start: f.date({ label: 'Start' }),
    days: f.integer({ label: 'Days', min: 7, max: 400, default: 90 }),
    spend: f.money({ label: 'Daily spend', min: 0, max: 10000, default: 80 }),
  },
  outputs: {
    closing: f.money({ label: 'Closing balance' }),
    daily: f.table({
      label: 'Daily balance',
      max: 400,
      columns: { day: f.date({ label: 'Day' }), balance: f.money({ label: 'Balance' }) },
    }),
  },
  chart: { type: 'calendar', table: 'daily', date: 'day', value: 'balance' },
  compute: ({ start, days, spend }) => {
    check(start < '9000-01-01', 'Pick an earlier start.', 'start');
    let balance = 1000;
    const daily = Array.from({ length: days }, (_, i) => {
      balance += (i % 14 === 0 ? 1200 : 0) - spend;
      return { day: addDays(start, i), balance };
    });
    return { closing: balance, daily };
  },
  examples: [
    { title: 'Quarter', inputs: { start: '2027-01-01' }, outputs: { closing: 2200 } },
    {
      title: 'Week',
      inputs: { start: '2027-02-01', days: 7, spend: 100 },
      outputs: { closing: 1500 },
    },
  ],
});
