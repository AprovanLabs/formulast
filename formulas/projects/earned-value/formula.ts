import { check, defineFormula, f } from 'formulast';
import { amount, money, num, pct } from '../_shared/common';

const METHODS = {
  cpi: 'Current cost efficiency continues',
  budget: 'Remaining work goes to budget',
  both: 'Cost and schedule both weigh in',
  fresh: 'A new bottom-up estimate',
};

export default defineFormula({
  title: 'Earned value',
  summary:
    'Measures a project’s cost and schedule performance and forecasts what it will cost to finish.',
  about:
    'Enter cumulative figures at one status date. Planned value is the budget for work that should be done by now, earned value is the budget for work actually done, and actual cost is what that work cost. Indices below 1 and negative variances mean the project is over cost or behind schedule. The estimate at completion depends on what you assume about the remaining work, so all the methods are shown side by side. TCPI is the cost efficiency the rest of the project needs to finish on budget. The schedule index drifts back to 1 as a project ends, even when it finishes late.',
  tags: [
    'earned value',
    'evm',
    'cpi',
    'spi',
    'tcpi',
    'estimate at completion',
    'cost variance',
    'project controls',
    'is my project over budget',
  ],
  equation:
    'CV = EV − AC, SV = EV − PV\nCPI = EV ÷ AC, SPI = EV ÷ PV\nEAC = BAC ÷ CPI, or AC + (BAC − EV), or AC + (BAC − EV) ÷ (CPI × SPI), or AC + new ETC\nETC = EAC − AC, VAC = BAC − EAC\nTCPI = (BAC − EV) ÷ (BAC − AC), or ÷ (EAC − AC)',
  sources: [
    {
      title: 'US Department of Energy, Earned Value Management Tutorial, Module 6',
      url: 'https://www.energy.gov/sites/default/files/maprod/documents/EVMModule6.pdf',
    },
    { title: 'Project Management Institute, The Standard for Earned Value Management (2019)' },
  ],
  chart: {
    type: 'bar',
    table: 'forecasts',
    x: 'basis',
    y: ['forecast'],
    title: 'Forecasts compared',
  },
  inputs: {
    bac: amount('Budget at completion (BAC)', { min: 1 }),
    pv: amount('Planned value (PV)', { min: 1 }),
    ev: amount('Earned value (EV)', { min: 1 }),
    ac: amount('Actual cost (AC)', { min: 1 }),
    method: f.choice({ label: 'Forecast assumes', options: METHODS, default: 'cpi' }),
    newEtc: f.optional(
      amount('New estimate to complete', {
        when: { method: 'fresh' },
        help: 'Your own estimate of the cost of the remaining work.',
      }),
    ),
  },
  outputs: {
    eac: money('Estimate at completion (EAC)'),
    cpi: num('Cost performance index (CPI)', 2),
    spi: num('Schedule performance index (SPI)', 2),
    cv: money('Cost variance'),
    sv: money('Schedule variance'),
    etc: money('Estimate to complete (ETC)'),
    vac: money('Variance at completion (VAC)'),
    tcpi: f.optional(num('TCPI to finish on budget', 2)),
    tcpiEac: f.optional(num('TCPI to finish at the estimate', 2)),
    complete: pct('Work complete'),
    spent: pct('Budget spent'),
    status: f.text({ label: 'Status' }),
    forecasts: f.table({
      label: 'Forecast methods',
      columns: {
        basis: f.text({ label: 'Basis' }),
        forecast: money('Estimate at completion'),
        variance: money('Variance at completion'),
      },
    }),
  },
  compute: ({ bac, pv, ev, ac, method, newEtc }) => {
    check(pv <= bac, 'Planned value can’t exceed the budget at completion.', 'pv');
    check(ev <= bac, 'Earned value can’t exceed the budget at completion.', 'ev');
    check(method !== 'fresh' || newEtc !== null, 'Enter the new estimate to complete.', 'newEtc');
    const cpi = ev / ac;
    const spi = ev / pv;
    const left = bac - ev;
    const by = {
      cpi: bac / cpi,
      budget: ac + left,
      both: ac + left / (cpi * spi),
      fresh: ac + (newEtc ?? 0),
    };
    const eac = by[method];
    const forecasts = [
      { basis: 'CPI', forecast: by.cpi },
      { basis: 'Budget', forecast: by.budget },
      { basis: 'CPI × SPI', forecast: by.both },
      ...(method === 'fresh' ? [{ basis: 'New ETC', forecast: by.fresh }] : []),
    ].map((r) => ({ ...r, variance: bac - r.forecast }));
    const cost = ev > ac ? 'Under cost' : ev < ac ? 'Over cost' : 'On cost';
    const time = ev > pv ? 'ahead of schedule' : ev < pv ? 'behind schedule' : 'on schedule';
    return {
      eac,
      cpi,
      spi,
      cv: ev - ac,
      sv: ev - pv,
      etc: eac - ac,
      vac: bac - eac,
      tcpi: ac < bac ? left / (bac - ac) : null,
      tcpiEac: eac > ac ? left / (eac - ac) : null,
      complete: (ev / bac) * 100,
      spent: (ac / bac) * 100,
      status: `${cost}, ${time}`,
      forecasts,
    };
  },
  examples: [
    {
      title: 'Software project at the halfway mark',
      inputs: { bac: 100000, pv: 50000, ev: 40000, ac: 47500 },
      outputs: {
        eac: 118750,
        cpi: 0.842105,
        spi: 0.8,
        cv: -7500,
        sv: -10000,
        etc: 71250,
        vac: -18750,
        tcpi: 1.142857,
        tcpiEac: 0.842105,
        complete: 40,
        spent: 47.5,
        status: 'Over cost, behind schedule',
        forecasts: [{ forecast: 118750 }, { forecast: 107500 }, { forecast: 136562.5 }],
      },
      tolerance: 1e-5,
    },
    {
      title: 'Small project over cost and late',
      inputs: { bac: 20000, pv: 12000, ev: 10000, ac: 11200 },
      outputs: { eac: 22400, cv: -1200, sv: -2000, tcpi: 1.136364 },
      tolerance: 1e-5,
    },
    {
      title: 'Overrun treated as a one-off',
      inputs: { bac: 200000, pv: 80000, ev: 90000, ac: 100000, method: 'budget' },
      outputs: { eac: 210000, etc: 110000, vac: -10000, status: 'Over cost, ahead of schedule' },
    },
    {
      title: 'Cost and schedule combined',
      inputs: { bac: 100000, pv: 50000, ev: 40000, ac: 50000, method: 'both' },
      outputs: { eac: 143750, tcpiEac: 0.64 },
    },
    {
      title: 'Bottom-up re-estimate',
      inputs: { bac: 165467, pv: 38269, ev: 33149, ac: 32400, method: 'fresh', newEtc: 132557 },
      outputs: { eac: 164957, vac: 510, cv: 749, sv: -5120 },
    },
    {
      title: 'Budget already spent',
      inputs: { bac: 50000, pv: 45000, ev: 40000, ac: 55000 },
      outputs: { eac: 68750, tcpi: null, spent: 110 },
    },
  ],
  refusals: [
    { inputs: { bac: 1000, pv: 500, ev: 1200, ac: 500 }, message: 'Earned value' },
    { inputs: { bac: 1000, pv: 500, ev: 400, ac: 500, method: 'fresh' }, message: 'new estimate' },
  ],
});
