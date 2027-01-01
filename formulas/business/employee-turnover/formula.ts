import { check, defineFormula, f } from 'formulast';
import { count, extra, money, num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Employee turnover rate',
  summary: 'Calculates staff turnover and retention over a period and annualizes the result.',
  about:
    'Employee turnover divides the number of people who left during a period by the average headcount. Splitting out voluntary departures shows how much of it came from resignations. For periods shorter than a year the rate is scaled up in a straight line, the convention used in most HR reporting. Retention here is the complement of turnover; a strict retention rate would instead track only the people employed at the start.',
  tags: [
    'turnover rate',
    'attrition',
    'employee retention',
    'hr metrics',
    'headcount',
    'churn',
    'staff turnover',
    'human resources',
    'how many employees leave',
  ],
  equation:
    'average headcount = (start + end) ÷ 2\nturnover = departures ÷ average headcount × 100\nannualized = turnover × 12 ÷ months',
  sources: [
    {
      title: 'U.S. Bureau of Labor Statistics, Job Openings and Labor Turnover Survey',
      url: 'https://www.bls.gov/jlt/',
    },
  ],
  inputs: {
    start: count('Headcount at start'),
    end: count('Headcount at end'),
    voluntary: count('Voluntary departures'),
    involuntary: f.integer({ label: 'Involuntary departures', min: 0, max: 1e10, default: 0 }),
    months: f.integer({ label: 'Length of period', unit: 'months', min: 1, max: 60, default: 12 }),
    costEach: extra('Cost to replace one employee', undefined, true),
  },
  outputs: {
    turnover: pct('Turnover rate'),
    annualized: pct('Annualized turnover'),
    voluntaryRate: pct('Voluntary turnover'),
    involuntaryRate: pct('Involuntary turnover'),
    retention: pct('Retention'),
    average: num('Average headcount', 1),
    hires: f.integer({ label: 'Implied hires' }),
    cost: money('Estimated replacement cost'),
  },
  compute: ({ start, end, voluntary, involuntary, months, costEach }) => {
    const average = (start + end) / 2;
    check(average > 0, 'Headcount must be above zero.', 'start');
    const left = voluntary + involuntary;
    const hires = end - start + left;
    check(hires >= 0, 'Headcount fell by more than the departures entered.', 'end');
    const r = (x: number) => (x / average) * 100;
    return {
      turnover: r(left),
      annualized: (r(left) * 12) / months,
      voluntaryRate: r(voluntary),
      involuntaryRate: r(involuntary),
      retention: Math.max(0, 100 - r(left)),
      average,
      hires,
      cost: left * costEach,
    };
  },
  examples: [
    {
      title: 'Full year',
      inputs: { start: 180, end: 220, voluntary: 24, involuntary: 6, costEach: 15000 },
      outputs: {
        turnover: 15,
        voluntaryRate: 12,
        involuntaryRate: 3,
        retention: 85,
        average: 200,
        hires: 70,
        cost: 450000,
      },
    },
    {
      title: 'One quarter',
      inputs: { start: 100, end: 100, voluntary: 5, months: 3, involuntary: 0, costEach: 0 },
      outputs: { turnover: 5, annualized: 20, hires: 5 },
    },
  ],
  refusals: [{ inputs: { start: 100, end: 80, voluntary: 5 }, message: 'fell by more' }],
});
