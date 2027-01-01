import { check, defineFormula, f } from 'formulast';
import {
  amount,
  clean,
  extra,
  loanRate,
  MAX,
  money,
  payment,
  pct,
  rate,
  term,
} from '../_shared/money';

export default defineFormula({
  title: 'HELOC payment',
  summary:
    'Estimates how much you can borrow on a home equity line of credit and the payments during the draw and repayment periods.',
  about:
    'Lenders usually size a home equity line of credit as a share of the home’s value minus what you already owe on it. During the draw period you can borrow and repay, and many plans ask only for interest. When that period ends, the balance left is repaid in level monthly payments, which are often much higher. This assumes you draw the full amount at the start and borrow nothing more. Interest is charged monthly. Most HELOC rates float with an index such as prime, so try a higher rate for the repayment period to see how a rise would feel. Some plans instead demand the whole balance when the draw period ends.',
  tags: [
    'heloc',
    'home equity line of credit',
    'home equity',
    'cltv',
    'draw period',
    'interest only',
    'second mortgage',
    'equity loan',
    'how much can i borrow on a heloc',
    'what is my heloc payment',
  ],
  equation:
    'credit limit = max(0, home value × maximum combined LTV − mortgage owed)\ndraw payment = balance × r + extra principal\nrepayment = B × r ÷ (1 − (1 + r)^−n)\nr = yearly rate ÷ 12, B = balance when repayment starts, n = months of repayment',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, What is a home equity line of credit (HELOC)?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-home-equity-line-of-credit-heloc-en-107/',
    },
    {
      title:
        'Consumer Financial Protection Bureau, What you should know about Home Equity Lines of Credit (HELOC)',
      url: 'https://files.consumerfinance.gov/f/documents/cfpb_heloc-brochure_print.pdf',
    },
  ],
  caution:
    'An estimate for planning. HELOC rates are usually variable, lenders can freeze a line, and missed payments can cost you your home. Check your lender’s terms.',
  inputs: {
    value: amount('Home value'),
    owed: f.money({ label: 'Mortgage balance owed', min: 0, max: MAX }),
    draw: amount('Amount you draw'),
    rate: loanRate(),
    maxCltv: rate('Maximum combined loan-to-value', {
      min: 1,
      max: 125,
      step: 1,
      default: 85,
      help: 'The share of the home’s value a lender lets all loans reach. Ignored if you enter an approved limit.',
    }),
    drawYears: term('Draw period', { max: 20, default: 10 }),
    repayYears: term('Repayment period', { max: 30, default: 20 }),
    extra: extra('Extra principal per month while drawing', {
      help: 'Paid on top of interest. Leave at 0 for interest-only payments.',
    }),
    limit: f.optional(
      f.money({
        label: 'Approved credit limit',
        min: 1,
        max: MAX,
        advanced: true,
        help: 'Optional. Replaces the estimate from loan-to-value.',
      }),
    ),
    repayRate: f.optional(
      f.percent({
        label: 'Rate during repayment',
        min: 0,
        max: 30,
        step: 0.125,
        advanced: true,
        help: 'Optional. Leave empty to keep the same rate.',
      }),
    ),
    fee: extra('Annual fee', {
      advanced: true,
      help: 'Charged each year of the draw and repayment periods.',
    }),
  },
  outputs: {
    drawPayment: money('First monthly payment while drawing'),
    repayPayment: money('Monthly payment in repayment'),
    change: money(
      'Change when repayment starts',
      'Repayment payment minus the first draw payment.',
    ),
    creditLimit: money('Credit limit'),
    available: money('Credit left available'),
    cltv: pct('Combined loan-to-value', 1),
    startBalance: money('Balance when repayment starts'),
    drawInterest: money('Interest during the draw period'),
    repayInterest: money('Interest during repayment'),
    interest: money('Total interest'),
    fees: f.optional(money('Total annual fees')),
    schedule: f.table({
      label: 'Yearly schedule',
      columns: {
        year: f.integer({ label: 'Year' }),
        phase: f.text({ label: 'Period' }),
        monthly: money('Monthly payment'),
        interestPaid: money('Interest'),
        balance: money('Balance'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'year',
    y: ['monthly'],
    title: 'Monthly payment in each year',
  },
  compute: (i) => {
    const creditLimit =
      i.limit ?? Math.max(0, clean((i.value * i.maxCltv) / 100 - i.owed, i.value));
    check(
      creditLimit > 0,
      'Your mortgage already reaches this loan-to-value limit, so no credit is available. Check the limit or enter an approved one.',
      'owed',
    );
    check(
      i.draw <= creditLimit * (1 + 1e-12),
      'The amount drawn is more than the credit limit. Draw less or check the limit.',
      'draw',
    );
    const r = i.rate / 1200;
    const schedule = [];
    let balance = i.draw;
    let drawInterest = 0;
    const drawPayment = balance * r + Math.min(i.extra, balance);
    for (let year = 1; year <= i.drawYears; year++) {
      let interestPaid = 0;
      let monthly = 0;
      for (let m = 0; m < 12; m++) {
        const due = balance * r;
        const principal = Math.min(i.extra, balance);
        if (m === 0) monthly = due + principal;
        interestPaid += due;
        balance = clean(balance - principal, i.draw);
      }
      drawInterest += interestPaid;
      schedule.push({ year, phase: 'Draw', monthly, interestPaid, balance });
    }
    const startBalance = balance;
    const r2 = (i.repayRate ?? i.rate) / 1200;
    const n = i.repayYears * 12;
    const repayPayment = payment(startBalance, r2, n);
    let repayInterest = 0;
    for (let y = 1; y <= i.repayYears; y++) {
      let interestPaid = 0;
      for (let m = 0; m < 12; m++) {
        const due = balance * r2;
        interestPaid += due;
        balance -= repayPayment - due;
      }
      if (y === i.repayYears) balance = 0;
      repayInterest += interestPaid;
      schedule.push({
        year: i.drawYears + y,
        phase: 'Repayment',
        monthly: repayPayment,
        interestPaid,
        balance: Math.max(0, balance),
      });
    }
    return {
      drawPayment,
      repayPayment,
      change: clean(repayPayment - drawPayment, i.draw),
      creditLimit,
      available: Math.max(0, clean(creditLimit - i.draw, creditLimit)),
      cltv: ((i.owed + i.draw) / i.value) * 100,
      startBalance,
      drawInterest,
      repayInterest,
      interest: drawInterest + repayInterest,
      fees: i.fee > 0 ? i.fee * (i.drawYears + i.repayYears) : null,
      schedule,
    };
  },
  examples: [
    {
      title: 'Interest-only draw, then 20 years',
      inputs: { value: 500000, owed: 300000, draw: 50000, rate: 7.5 },
      outputs: {
        drawPayment: 312.5,
        repayPayment: 402.7966,
        change: 90.2966,
        creditLimit: 125000,
        available: 75000,
        cltv: 70,
        drawInterest: 37500,
        repayInterest: 46671.1832,
        interest: 84171.1832,
        fees: null,
      },
      tolerance: 0.001,
    },
    {
      title: '75% limit and 10-year repayment',
      inputs: { value: 100000, owed: 40000, draw: 20000, rate: 8, maxCltv: 75, repayYears: 10 },
      outputs: { creditLimit: 35000, repayPayment: 242.6552, interest: 25118.6226 },
      tolerance: 0.001,
    },
    {
      title: 'Extra principal and a higher later rate',
      inputs: {
        value: 650000,
        owed: 350000,
        draw: 80000,
        rate: 8.25,
        extra: 100,
        repayRate: 10.25,
        fee: 75,
      },
      outputs: {
        drawPayment: 650,
        repayPayment: 667.5175,
        startBalance: 68000,
        drawInterest: 61091.25,
        repayInterest: 92204.2008,
        interest: 153295.4508,
        fees: 2250,
      },
      tolerance: 0.001,
    },
    {
      title: 'Approved limit from a lender',
      inputs: {
        value: 400000,
        owed: 200000,
        draw: 40000,
        rate: 7,
        limit: 60000,
        drawYears: 5,
        repayYears: 15,
      },
      outputs: {
        creditLimit: 60000,
        available: 20000,
        drawPayment: 233.3333,
        repayPayment: 359.5313,
        interest: 38715.6355,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { value: 300000, owed: 280000, draw: 10000, rate: 8 }, message: 'no credit' },
    {
      inputs: { value: 300000, owed: 200000, draw: 60000, rate: 8 },
      message: 'more than the credit limit',
    },
  ],
});
