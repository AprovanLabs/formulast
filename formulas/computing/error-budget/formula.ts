import { check, defineFormula, f } from 'formulast';
import { showDuration } from '../_shared/units';

export default defineFormula({
  title: 'SLO error budget',
  summary:
    'Shows how much of a service level objective’s error budget is spent and how fast it is burning.',
  about:
    'An error budget is the number of failed requests a service level objective allows over its window. The burn rate compares the observed failure rate with the rate that would spend exactly the whole budget: at 1 the budget lasts the full window, and at 2 it is gone in half. Teams often alert at a burn rate of 14.4 over one hour, which spends 2% of a 30-day budget. The projection assumes traffic and failures continue at the pace seen so far.',
  tags: [
    'error budget',
    'slo',
    'sli',
    'burn rate',
    'sre',
    'reliability',
    'availability',
    'alerting',
    'how much error budget is left',
  ],
  equation:
    'budget = requests × (1 − SLO)\nburn rate = (failed ÷ requests) ÷ (1 − SLO)\ntime to exhaust a full budget = window ÷ burn rate',
  sources: [
    {
      title: 'Google SRE Workbook, Alerting on SLOs',
      url: 'https://sre.google/workbook/alerting-on-slos/',
    },
  ],
  inputs: {
    slo: f.percent({ label: 'SLO target', min: 50, max: 99.99999, step: 0.01 }),
    windowDays: f.number({ label: 'SLO window', unit: 'days', min: 0.01, max: 366, default: 30 }),
    elapsedDays: f.number({ label: 'Time elapsed in window', unit: 'days', min: 0.001, max: 366 }),
    requests: f.integer({ label: 'Requests so far', min: 1, max: 1e15 }),
    failures: f.integer({ label: 'Failed requests so far', min: 0, max: 1e15 }),
  },
  outputs: {
    remainingShare: f.percent({ label: 'Budget remaining', decimals: 1 }),
    burnRate: f.number({ label: 'Burn rate', unit: '×', decimals: 2 }),
    sli: f.percent({ label: 'Success rate so far', decimals: 4 }),
    budget: f.number({ label: 'Budget for the full window', unit: 'failures', decimals: 0 }),
    left: f.number({ label: 'Failures left in budget', unit: 'failures', decimals: 0 }),
    exhaustIn: f.text({ label: 'Budget runs out' }),
    projected: f.percent({ label: 'Budget spent by window end', decimals: 1 }),
    downtime: f.text({ label: 'Same budget as full downtime' }),
  },
  compute: ({ slo, windowDays, elapsedDays, requests, failures }) => {
    check(failures <= requests, 'Failed requests cannot exceed total requests.', 'failures');
    check(elapsedDays <= windowDays, 'Elapsed time cannot exceed the window.', 'elapsedDays');
    const allowed = (100 - slo) / 100;
    const rate = failures / requests;
    const burnRate = rate / allowed;
    const expected = (requests * windowDays) / elapsedDays;
    const budget = expected * allowed;
    const left = budget - failures;
    const share = (left / budget) * 100;
    const daysLeft = burnRate > 0 ? (left / budget) * (windowDays / burnRate) : Infinity;
    return {
      remainingShare: share,
      burnRate,
      sli: (1 - rate) * 100,
      budget,
      left,
      exhaustIn:
        left <= 0
          ? 'Already exhausted'
          : daysLeft > windowDays - elapsedDays
            ? 'Lasts beyond this window'
            : `In ${showDuration(daysLeft * 86400)}`,
      projected: burnRate * 100,
      downtime: showDuration(allowed * windowDays * 86400),
    };
  },
  examples: [
    {
      title: 'Burning twice as fast as allowed',
      inputs: { slo: 99.9, elapsedDays: 10, requests: 20000000, failures: 40000 },
      outputs: {
        burnRate: 2,
        budget: 60000,
        left: 20000,
        remainingShare: 33.33333333,
        exhaustIn: 'In 5 d',
        projected: 200,
        sli: 99.8,
        downtime: '43 min 12 s',
      },
    },
    {
      title: 'Comfortably inside budget',
      inputs: { slo: 99.5, elapsedDays: 15, requests: 1000000, failures: 1000 },
      outputs: { burnRate: 0.2, remainingShare: 90, exhaustIn: 'Lasts beyond this window' },
    },
    {
      title: 'Fast burn alert threshold',
      inputs: { slo: 99.9, elapsedDays: 0.0416667, requests: 1000000, failures: 14400 },
      outputs: { burnRate: 14.4, remainingShare: 98 },
      tolerance: 0.001,
    },
    {
      title: 'Overspent',
      inputs: { slo: 99, windowDays: 7, elapsedDays: 7, requests: 10000, failures: 150 },
      outputs: { remainingShare: -50, left: -50, exhaustIn: 'Already exhausted' },
    },
  ],
  refusals: [
    { inputs: { slo: 99.9, elapsedDays: 5, requests: 10, failures: 11 }, message: 'cannot exceed' },
  ],
});
