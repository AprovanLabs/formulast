import { check, defineFormula, f } from 'formulast';
import { extra, MAX, money, rate, TAX } from '../_shared/money';

export default defineFormula({
  title: 'Estimated tax payments',
  summary:
    'Works out the estimated tax installments still due after withholding, using the smaller of this year’s and last year’s safe-harbor amounts.',
  about:
    'To avoid an underpayment penalty in the US, you generally pay in during the year the smaller of 90% of this year’s tax or 100% of last year’s. Use 110% of last year’s tax if that year’s adjusted gross income was over $150,000 ($75,000 married filing separately). Leave last year’s tax empty if that return didn’t cover 12 months. Withholding counts as paid evenly. Each installment brings you up to an equal cumulative share, as in the IRS worksheet for amended estimates, so a shortfall lands on the next payment. Uneven income may allow smaller early payments under the annualized method, which this doesn’t model. Change the shares and count for other tax systems.',
  tags: [
    'estimated tax',
    'quarterly taxes',
    'estimated tax payments',
    '1040-es',
    'safe harbor',
    'underpayment penalty',
    'self employment tax',
    'freelance tax',
    'how much estimated tax to pay',
  ],
  equation:
    'required = min(this year’s tax × current share, last year’s tax × prior share)\nestimated tax = max(0, required − withholding)\nnext payment = max(0, estimated tax × k ÷ n − paid)\neach later payment = (estimated tax − paid − next payment) ÷ (n − k)',
  sources: [
    {
      title: 'IRS Publication 505, Tax Withholding and Estimated Tax, chapter 2',
      url: 'https://www.irs.gov/publications/p505',
    },
    {
      title: 'IRS Tax Topic 306, Penalty for underpayment of estimated tax',
      url: 'https://www.irs.gov/taxtopics/tc306',
    },
  ],
  caution: TAX,
  inputs: {
    expected: f.money({
      label: 'Expected tax this year',
      min: 0,
      max: MAX,
      help: 'Total tax after credits, including self-employment tax.',
    }),
    prior: f.optional(
      f.money({
        label: 'Last year’s total tax',
        min: 0,
        max: MAX,
        help: 'Leave empty if you have no full-year return to use.',
      }),
    ),
    priorShare: rate('Safe-harbor share of last year’s tax', {
      max: 200,
      step: 5,
      default: 100,
      help: 'In the US, 110% if last year’s AGI was over $150,000.',
    }),
    withholding: extra('Withholding expected this year'),
    paid: extra('Estimated payments already made', {
      help: 'Include any overpayment from last year applied to this one.',
    }),
    next: f.integer({
      label: 'Next installment number',
      min: 1,
      max: 12,
      default: 1,
      help: 'In the US: 1 is April 15, 2 June 15, 3 September 15, 4 January 15.',
    }),
    currentShare: rate('Share of this year’s tax required', {
      default: 90,
      step: 1,
      advanced: true,
    }),
    count: f.integer({
      label: 'Installments per year',
      min: 1,
      max: 12,
      default: 4,
      advanced: true,
    }),
    minimum: extra('No payments needed if owed is below', {
      default: 1000,
      advanced: true,
      help: 'Applies to this year’s tax minus withholding. $1,000 in the US.',
    }),
  },
  outputs: {
    nextPayment: money('Next payment due'),
    later: f.optional(money('Each payment after that')),
    remaining: money('Total still to pay'),
    required: money('Required for the year'),
    basis: f.text({ label: 'Based on' }),
    currentTest: money('Share of this year’s tax'),
    priorTest: f.optional(money('Share of last year’s tax')),
    needed: money('Estimated tax needed after withholding'),
    balance: money(
      'Left to pay at filing',
      'This year’s tax minus withholding and all estimated payments. Negative means a refund.',
    ),
    schedule: f.table({
      label: 'Remaining installments',
      columns: {
        installment: f.integer({ label: 'Installment' }),
        due: money('Payment'),
        cumulative: money('Paid by then'),
      },
    }),
  },
  compute: (i) => {
    check(
      i.next <= i.count,
      `The next installment can’t be later than installment ${i.count}.`,
      'next',
    );
    const currentTest = (i.expected * i.currentShare) / 100;
    const priorTest = i.prior === null ? null : (i.prior * i.priorShare) / 100;
    const usePrior = priorTest !== null && priorTest < currentTest;
    const required = usePrior ? priorTest : currentTest;
    const small = i.expected - i.withholding < i.minimum;
    const needed = small ? 0 : Math.max(0, required - i.withholding);
    const nextPayment = Math.max(0, (needed * i.next) / i.count - i.paid);
    const after = i.count - i.next;
    const later = after > 0 ? Math.max(0, needed - i.paid - nextPayment) / after : 0;
    const remaining = nextPayment + later * after;
    const schedule = [];
    let cumulative = i.paid;
    for (let k = i.next; k <= i.count; k++) {
      const due = k === i.next ? nextPayment : later;
      cumulative += due;
      schedule.push({ installment: k, due, cumulative });
    }
    let basis = usePrior
      ? `${i.priorShare}% of last year’s tax`
      : `${i.currentShare}% of this year’s tax`;
    if (small && i.expected > 0) basis = 'Below the minimum, so no payments are needed';
    else if (needed === 0 && required > 0) basis += ', covered by withholding';
    return {
      nextPayment,
      later: after > 0 ? later : null,
      remaining,
      required,
      basis,
      currentTest,
      priorTest,
      needed,
      balance: i.expected - i.withholding - i.paid - remaining,
      schedule,
    };
  },
  examples: [
    {
      title: 'Freelancer with rising income',
      inputs: { expected: 24000, prior: 18000 },
      outputs: {
        nextPayment: 4500,
        later: 4500,
        remaining: 18000,
        required: 18000,
        basis: '100% of last year’s tax',
        currentTest: 21600,
        balance: 6000,
      },
    },
    {
      title: 'IRS example at 110% for higher income',
      inputs: { expected: 71253, prior: 42581, priorShare: 110 },
      outputs: { currentTest: 64128, priorTest: 46839, required: 46839 },
      tolerance: 0.5,
    },
    {
      title: 'IRS example of a midyear increase',
      inputs: { expected: 4100, currentShare: 100, paid: 900, next: 3 },
      outputs: {
        nextPayment: 2175,
        later: 1025,
        schedule: [{ due: 2175 }, { due: 1025 }],
      },
    },
    {
      title: 'Side income on top of a salary',
      inputs: { expected: 30000, prior: 29000, withholding: 22000, paid: 1000, next: 2 },
      outputs: {
        required: 27000,
        needed: 5000,
        nextPayment: 1500,
        later: 1250,
        remaining: 4000,
        balance: 3000,
      },
    },
    {
      title: 'Less than $1,000 owed',
      inputs: { expected: 12000, prior: 9000, withholding: 11200 },
      outputs: { nextPayment: 0, needed: 0, balance: 800 },
    },
  ],
  refusals: [{ inputs: { expected: 10000, next: 5 }, message: 'installment 4' }],
});
