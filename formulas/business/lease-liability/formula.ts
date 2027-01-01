import { check, defineFormula, f, sum } from 'formulast';
import { money } from '../_shared/fields';

const PER_YEAR = { monthly: 12, quarterly: 4, semiannual: 2, annual: 1 };
const MAX = 1e10;
const extra = (label: string, help: string) =>
  f.money({ label, help, min: 0, max: MAX, default: 0, advanced: true });

export default defineFormula({
  title: 'Lease liability',
  summary: 'Finds the present value of lease payments and builds the amortization schedule.',
  about:
    'Under IFRS 16 and ASC 842, a lessee records a liability equal to the present value of the lease payments still unpaid when the lease starts. Discount them at the rate implicit in the lease, or at your incremental borrowing rate if that is unknown. The annual rate is divided evenly across the payments in a year. When payments fall at the start of each period, the first one is paid at commencement, so it goes into the right-of-use asset and stays out of the liability and the schedule. Each row then covers one period, with interest charged on the balance left after that period’s payment. The asset is depreciated evenly over the lease term. If you will own it at the end, through a purchase option you expect to use or a transfer of title, enter its useful life to depreciate over that instead. Modifications, reassessments, and variable payments are left out.',
  tags: [
    'lease accounting',
    'asc 842',
    'ifrs 16',
    'right of use asset',
    'lease amortization',
    'present value of lease payments',
    'finance lease',
    'operating lease',
    'how to calculate lease liability',
  ],
  equation:
    'r = annual rate ÷ payments per year\nliability = Σ payment at time t ÷ (1 + r)^t, for t > 0\ninterest = balance after any opening payment × r\nclosing = opening + interest − payments\nright-of-use asset = liability + payments at or before start + initial direct costs − incentives\nfirst-year depreciation = asset ÷ span in years (at least 1)\nspan = useful life if you will own the asset, otherwise the lease term',
  sources: [
    {
      title: 'IFRS Foundation, IFRS 16 Leases',
      url: 'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-16-leases/',
    },
    {
      title: 'ACCA, IFRS 16 Leases (technical article)',
      url: 'https://www.accaglobal.com/gb/en/student/exam-support-resources/fundamentals-exams-study-resources/f7/technical-articles/ifrs16.html',
    },
    { title: 'FASB Accounting Standards Codification, Topic 842, Leases' },
  ],
  caution:
    'A simplified estimate for planning. Lease terms, discount rates, and classification involve judgment, so have an accountant confirm figures before you book them.',
  inputs: {
    payment: f.money({ label: 'Payment per period', min: 0.01, max: MAX }),
    frequency: f.choice({
      label: 'Payment frequency',
      options: {
        monthly: 'Monthly',
        quarterly: 'Quarterly',
        semiannual: 'Twice a year',
        annual: 'Yearly',
      },
      default: 'monthly',
    }),
    periods: f.integer({
      label: 'Number of payments',
      help: 'For a five-year monthly lease, enter 60.',
      min: 1,
      max: 600,
    }),
    rate: f.percent({ label: 'Annual discount rate', min: 0, max: 50, step: 0.25 }),
    timing: f.choice({
      label: 'Payments are due',
      options: { end: 'At the end of each period', start: 'At the start of each period' },
      default: 'end',
    }),
    escalation: f.percent({
      label: 'Fixed increase each year',
      min: 0,
      max: 20,
      default: 0,
      step: 0.5,
      advanced: true,
    }),
    final: f.money({
      label: 'Lump sum at end of term',
      help: 'A purchase option you are reasonably certain to use, or an amount expected under a residual value guarantee.',
      min: 0,
      max: MAX,
      default: 0,
    }),
    life: f.optional(
      f.number({
        label: 'Useful life if you will own the asset',
        help: 'Fill in only if you expect to use a purchase option or title passes to you. Leave empty to depreciate over the lease term.',
        unit: 'years',
        min: 0.1,
        max: 100,
        step: 1,
      }),
    ),
    directCosts: extra(
      'Initial direct costs',
      'Costs that arose only because the lease was signed.',
    ),
    prepaid: extra('Payments made before the start', 'Rent paid ahead of the commencement date.'),
    incentives: extra('Lease incentives received', 'Cash or allowances from the lessor.'),
    detail: f.choice({
      label: 'Schedule rows',
      options: { period: 'Each payment period', year: 'Each year' },
      default: 'period',
    }),
  },
  outputs: {
    liability: money('Initial lease liability'),
    asset: money('Initial right-of-use asset'),
    atStart: f.optional(money('First payment, made at commencement')),
    unpaid: money('Total payments after commencement'),
    interest: money('Total interest'),
    depreciation: money(
      'Depreciation of asset in first year',
      'Straight-line over the lease term, or over the useful life when given. Covers the whole asset when that span is under a year.',
    ),
    note: f.optional(f.text({ label: 'Depreciation note' })),
    schedule: f.table({
      label: 'Amortization schedule',
      help: 'Each row holds the payments due in that period. A payment made at commencement is left out.',
      max: 600,
      columns: {
        period: f.integer({
          label: 'Period',
          follows: { detail: { year: { label: 'Year' } } },
        }),
        opening: money('Opening'),
        charge: money('Interest'),
        paid: money('Payments'),
        closing: money('Closing'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'schedule',
    x: 'period',
    y: ['closing'],
    title: 'Lease liability over time',
  },
  compute: (i) => {
    const per = PER_YEAR[i.frequency];
    const n = i.periods;
    check(n <= per * 50, `Keep the lease to 50 years, or ${per * 50} payments.`, 'periods');
    const advance = i.timing === 'start';
    const r = i.rate / 100 / per;
    const pay = Array.from(
      { length: n },
      (_, k) => i.payment * (1 + i.escalation / 100) ** Math.floor(k / per),
    );
    const atStart = advance ? pay[0] : 0;
    const unpaid = sum(pay) - atStart + i.final;
    check(
      unpaid > 0,
      'Every payment falls at commencement, so there is no liability to record.',
      'periods',
    );

    // Work backward: the value owed at the start of each period.
    let liability = i.final;
    for (let k = n - 1; k >= 0; k--) {
      if (advance) liability = liability / (1 + r) + (k > 0 ? pay[k] : 0);
      else liability = (liability + pay[k]) / (1 + r);
    }
    const asset = liability + atStart + i.prepaid + i.directCosts - i.incentives;
    check(asset >= 0, 'Incentives exceed the value of the right-of-use asset.', 'incentives');

    const size = i.detail === 'year' ? per : 1;
    const schedule: {
      period: number;
      opening: number;
      charge: number;
      paid: number;
      closing: number;
    }[] = [];
    let balance = liability;
    for (let k = 0; k < n; k++) {
      const opening = balance;
      const due = advance && k === 0 ? 0 : pay[k];
      const lump = k === n - 1 ? i.final : 0;
      const charge = (advance ? opening - due : opening) * r;
      const paid = due + lump;
      balance = k === n - 1 ? 0 : Math.max(0, opening + charge - paid);
      if (k % size === 0)
        schedule.push({ period: schedule.length + 1, opening, charge, paid, closing: balance });
      else {
        const row = schedule[schedule.length - 1];
        row.charge += charge;
        row.paid += paid;
        row.closing = balance;
      }
    }
    return {
      liability,
      asset,
      atStart: advance ? atStart : null,
      unpaid,
      interest: Math.max(0, unpaid - liability),
      depreciation: i.life === null ? (asset * Math.min(per, n)) / n : asset / Math.max(1, i.life),
      note:
        i.final > 0 && i.life === null
          ? 'Depreciated over the lease term. If the lump sum is a purchase option, enter the useful life.'
          : null,
      schedule,
    };
  },
  examples: [
    {
      title: 'Three-year equipment lease',
      inputs: {
        payment: 2500,
        frequency: 'monthly',
        periods: 36,
        rate: 6,
        timing: 'end',
        detail: 'year',
      },
      outputs: {
        liability: 82177.54059816,
        asset: 82177.54059816,
        atStart: null,
        unpaid: 90000,
        interest: 7822.45940184,
        depreciation: 27392.51353272,
        schedule: [
          { opening: 82177.540598, charge: 4229.624956, paid: 30000, closing: 56407.165554 },
          { opening: 56407.165554, charge: 2640.164613, paid: 30000, closing: 29047.330167 },
          { opening: 29047.330167, charge: 952.669833, paid: 30000, closing: 0 },
        ],
      },
    },
    {
      title: 'Office lease paid in advance',
      inputs: {
        payment: 12000,
        frequency: 'annual',
        periods: 5,
        rate: 7,
        timing: 'start',
        escalation: 3,
        directCosts: 2000,
        incentives: 5000,
      },
      outputs: {
        liability: 43678.60777971,
        asset: 52678.60777971,
        atStart: 12000,
        unpaid: 51709.62972,
        interest: 8031.02194029,
        depreciation: 10535.72155594,
        schedule: [
          { opening: 43678.60778, charge: 3057.502545, paid: 0, closing: 46736.110324 },
          { opening: 46736.110324, charge: 2406.327723, paid: 12360, closing: 36782.438047 },
          { opening: 36782.438047, charge: 1683.614663, paid: 12730.8, closing: 25735.25271 },
          { opening: 25735.25271, charge: 883.57701, paid: 13112.724, closing: 13506.10572 },
          { opening: 13506.10572, charge: 0, paid: 13506.10572, closing: 0 },
        ],
      },
    },
    {
      title: '20-year building lease (ACCA)',
      inputs: { payment: 80000, frequency: 'annual', periods: 20, rate: 6, directCosts: 25000 },
      outputs: {
        liability: 917593.69748522,
        asset: 942593.69748522,
        interest: 682406.30251478,
        depreciation: 47129.68487426,
      },
    },
    {
      title: 'Same lease paid in advance (ACCA)',
      inputs: { payment: 80000, frequency: 'annual', periods: 20, rate: 6, timing: 'start' },
      outputs: { liability: 892649.31933433, asset: 972649.31933433, atStart: 80000 },
    },
    {
      title: 'Purchase option at the end',
      inputs: { payment: 10000, frequency: 'annual', periods: 3, rate: 8, final: 5000, life: 10 },
      outputs: {
        liability: 29740.13107758,
        interest: 5259.86892242,
        depreciation: 2974.01310777,
        note: null,
        schedule: [
          { charge: 2379.210486, paid: 10000, closing: 22119.341564 },
          { charge: 1769.547325, paid: 10000, closing: 13888.888889 },
          { charge: 1111.111111, paid: 15000, closing: 0 },
        ],
      },
    },
    {
      title: 'In advance with a purchase option',
      inputs: {
        payment: 8000,
        frequency: 'annual',
        periods: 3,
        rate: 10,
        timing: 'start',
        final: 4000,
        life: 8,
        prepaid: 1000,
      },
      outputs: {
        liability: 16889.55672427,
        asset: 25889.55672427,
        interest: 3110.44327573,
        depreciation: 3236.19459059,
        schedule: [
          { charge: 1688.955672, paid: 0, closing: 18578.512397 },
          { charge: 1057.85124, paid: 8000, closing: 11636.363636 },
          { charge: 363.636364, paid: 12000, closing: 0 },
        ],
      },
    },
    {
      title: 'No discounting',
      inputs: { payment: 3000, frequency: 'quarterly', periods: 8, rate: 0, detail: 'year' },
      outputs: {
        liability: 24000,
        interest: 0,
        depreciation: 12000,
        schedule: [
          { paid: 12000, closing: 12000 },
          { paid: 12000, closing: 0 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { payment: 1000, frequency: 'annual', periods: 60, rate: 5 }, message: '50 years' },
    {
      inputs: { payment: 1000, periods: 1, rate: 5, timing: 'start' },
      message: 'no liability',
    },
    { inputs: { payment: 100, periods: 12, rate: 5, incentives: 5000 }, message: 'Incentives' },
  ],
});
