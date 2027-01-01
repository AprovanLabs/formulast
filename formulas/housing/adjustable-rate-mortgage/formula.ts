import { check, clamp, defineFormula, f } from 'formulast';
import {
  amount,
  clean,
  duration,
  loanRate,
  money,
  payment,
  pct,
  remaining,
  term,
} from '../_shared/money';

const cap = (label: string, value: number, help: string) =>
  f.percent({ label, min: 0, max: 20, step: 0.5, default: value, help });

/** Nearest eighth of a point, with exact halves going down as Fannie Mae does. */
function eighth(x: number) {
  const e = x * 8;
  const lo = Math.floor(e);
  return (e - lo > 0.5 + 1e-9 ? lo + 1 : lo) / 8;
}

export default defineFormula({
  title: 'Adjustable-rate mortgage',
  summary:
    'Projects the payments on an adjustable-rate mortgage from an index, margin, and rate caps, alongside the worst case.',
  about:
    'An adjustable-rate mortgage holds its starting rate for a few years and then resets to an index, such as SOFR, plus a fixed margin. Caps written like 2/1/5 limit the first change, each later change, and the total rise. Each reset re-amortizes the balance over the months left. The expected path follows the index you enter. The worst case rises as fast as the caps allow. Caps limit decreases too, and unless you set a floor the rate never falls below the margin, as on Fannie Mae loans. Some loans cap only increases or carry over skipped rises, which this leaves out. Payments cover principal and interest only.',
  tags: [
    'adjustable rate mortgage',
    'arm',
    '5/1 arm',
    '5/6 arm',
    '7/6 arm',
    'variable rate mortgage',
    'rate caps',
    'sofr',
    'mortgage',
    'how high can my arm go',
  ],
  equation:
    'fully indexed rate = index + margin\nnew rate = clamp(fully indexed rate, previous rate ± cap, floor to start + lifetime cap)\npayment = B × r ÷ (1 − (1 + r)^−n)\nB = balance at the reset, r = new rate ÷ 12, n = months left',
  sources: [
    {
      title:
        'Consumer Financial Protection Bureau, What are rate caps with an adjustable-rate mortgage (ARM), and how do they work?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-are-rate-caps-with-an-adjustable-rate-mortgage-arm-and-how-do-they-work-en-1951/',
    },
    {
      title:
        'Consumer Financial Protection Bureau, For an adjustable-rate mortgage (ARM), what are the index and margin, and how do they work?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/for-an-adjustable-rate-mortgage-arm-what-are-the-index-and-margin-and-how-do-they-work-en-1949/',
    },
    {
      title: 'Consumer Financial Protection Bureau, Consumer Handbook on Adjustable-Rate Mortgages',
      url: 'https://files.consumerfinance.gov/f/documents/cfpb_charm_booklet.pdf',
    },
    {
      title: 'Fannie Mae Selling Guide B2-1.4-02, Adjustable-Rate Mortgages (ARMs)',
      url: 'https://selling-guide.fanniemae.com/sel/b2-1.4-02/adjustable-rate-mortgages-arms',
    },
  ],
  caution:
    'An estimate for planning. Future index values are unknown, and your loan’s caps, floor, and rounding may differ. Check the Loan Estimate and ask your lender for the highest possible payment.',
  inputs: {
    loan: amount('Loan amount'),
    rate: loanRate('Starting interest rate'),
    index: loanRate('Index value at the first reset', {
      step: 0.05,
      help: 'The market index your loan follows, such as the 30-day average SOFR.',
    }),
    margin: loanRate('Margin', { max: 10, help: 'Points the lender adds to the index.' }),
    fixedYears: term('Fixed-rate period', { max: 15, default: 5 }),
    every: f.choice({
      label: 'Adjusts every',
      default: 'six',
      options: { three: '3 months', six: '6 months', twelve: '12 months' },
    }),
    firstCap: cap('First adjustment cap', 2, 'Most the rate can move at the first reset.'),
    laterCap: cap('Later adjustment cap', 1, 'Most the rate can move at each later reset.'),
    lifeCap: cap('Lifetime cap', 5, 'Most the rate can rise above the starting rate.'),
    years: term('Loan term', { min: 5 }),
    drift: f.percent({
      label: 'Yearly change in the index after that',
      min: -5,
      max: 5,
      step: 0.25,
      default: 0,
      advanced: true,
      help: 'Points per year. Negative values model falling rates.',
    }),
    floor: f.optional(
      f.percent({
        label: 'Rate floor',
        min: 0,
        max: 30,
        step: 0.125,
        advanced: true,
        help: 'Lowest possible rate. Leave empty to use the margin.',
      }),
    ),
    rounding: f.boolean({
      label: 'Round to the nearest 0.125%',
      default: false,
      advanced: true,
      help: 'Many US loans round index plus margin this way.',
    }),
  },
  outputs: {
    firstPayment: money('Payment after the first reset'),
    startPayment: money('Starting payment'),
    change: money('Change at the first reset'),
    firstRate: pct('Rate after the first reset', 3),
    indexed: pct('Fully indexed rate', 3, 'Index plus margin, before caps.'),
    peak: money('Highest expected payment'),
    worstFirst: money('Worst-case payment after the first reset'),
    worstPeak: money('Worst-case highest payment'),
    worstRate: pct('Highest possible rate', 3),
    worstWhen: f.text({ label: 'Worst-case peak arrives' }),
    interest: money('Total interest, expected'),
    worstInterest: money('Total interest, worst case'),
    schedule: f.table({
      label: 'Payment path',
      help: 'One row for the start, the last fixed month, and each reset.',
      columns: {
        month: f.integer({ label: 'Month' }),
        pathRate: pct('Rate', 3),
        expected: money('Expected payment'),
        topRate: pct('Worst-case rate', 3),
        worst: money('Worst-case payment'),
        balance: money('Balance before'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'schedule',
    x: 'month',
    y: ['expected', 'worst'],
    title: 'Monthly payment over the life of the loan',
  },
  compute: (i) => {
    check(
      i.fixedYears < i.years,
      'The fixed-rate period must be shorter than the loan term.',
      'fixedYears',
    );
    const top = i.rate + i.lifeCap;
    const bottom = i.floor ?? i.margin;
    check(
      bottom <= top,
      'The floor must be at or below the starting rate plus the lifetime cap.',
      i.floor === null ? 'margin' : 'floor',
    );
    const step = { three: 3, six: 6, twelve: 12 }[i.every];
    const n = i.years * 12;
    const fixed = i.fixedYears * 12;
    const index = (raw: number) => (i.rounding ? eighth(raw) : raw);

    const path = (worst: boolean) => {
      const rows: { at: number; rate: number; pay: number; balance: number }[] = [];
      let rate = i.rate;
      let balance = i.loan;
      let interest = 0;
      let pay = payment(balance, rate / 1200, n);
      for (let at = 0; at < n; ) {
        const len = at === 0 ? fixed : Math.min(step, n - at);
        if (at > 0) {
          const move = at === fixed ? i.firstCap : i.laterCap;
          if (worst) rate = Math.min(top, rate + move);
          else {
            const target = clamp(
              index(i.index + (i.drift * (at - fixed)) / 12 + i.margin),
              bottom,
              top,
            );
            rate = clamp(target, rate - move, rate + move);
          }
          pay = payment(balance, rate / 1200, n - at);
        }
        rows.push({ at, rate, pay, balance });
        const left = remaining(balance, rate / 1200, n - at, len);
        interest += pay * len - (balance - left);
        balance = left;
        at += len;
      }
      let peak = rows[0];
      for (const r of rows) if (r.pay > peak.pay + i.loan * 1e-10) peak = r;
      return { rows, peak, interest: Math.max(0, clean(interest, i.loan)) };
    };

    const exp = path(false);
    const worst = path(true);
    const startPayment = exp.rows[0].pay;
    const first = exp.rows[1];
    const row = (k: number, month: number, balance: number) => ({
      month,
      pathRate: exp.rows[k].rate,
      expected: exp.rows[k].pay,
      topRate: worst.rows[k].rate,
      worst: worst.rows[k].pay,
      balance,
    });
    const schedule = exp.rows.map((r, k) => row(k, r.at + 1, r.balance));
    // The last fixed month keeps the chart flat until the first reset.
    schedule.splice(1, 0, row(0, fixed, remaining(i.loan, i.rate / 1200, n, fixed - 1)));
    return {
      firstPayment: first.pay,
      startPayment,
      change: clean(first.pay - startPayment, i.loan),
      firstRate: first.rate,
      indexed: index(i.index + i.margin),
      peak: exp.peak.pay,
      worstFirst: worst.rows[1].pay,
      worstPeak: worst.peak.pay,
      worstRate: top,
      worstWhen: worst.peak.at === 0 ? 'From the start' : `After ${duration(worst.peak.at)}`,
      interest: exp.interest,
      worstInterest: worst.interest,
      schedule,
    };
  },
  examples: [
    {
      title: '5/6 ARM with 2/1/5 caps',
      inputs: { loan: 400000, rate: 5.75, index: 4, margin: 2.75 },
      outputs: {
        startPayment: 2334.2914,
        firstRate: 6.75,
        firstPayment: 2563.6186,
        change: 229.3271,
        worstFirst: 2802.6379,
        worstRate: 10.75,
        worstPeak: 3551.6895,
        worstWhen: 'After 6 years, 6 months',
        interest: 509143.0535,
        worstInterest: 796519.2804,
      },
      tolerance: 0.001,
    },
    {
      title: 'CFPB handbook sample Loan Estimate',
      inputs: {
        loan: 216000,
        rate: 3,
        index: 0,
        margin: 2.25,
        every: 'twelve',
        firstCap: 2,
        laterCap: 2,
        lifeCap: 5,
      },
      outputs: {
        startPayment: 910.66,
        firstPayment: 838,
        worstFirst: 1123,
        worstPeak: 1467,
        worstRate: 8,
        worstWhen: 'After 7 years',
      },
      tolerance: 0.5,
    },
    {
      title: '7/1 ARM with a rising index',
      inputs: {
        loan: 300000,
        rate: 5,
        index: 5.5,
        margin: 2.75,
        fixedYears: 7,
        every: 'twelve',
        firstCap: 5,
        laterCap: 2,
        drift: 0.25,
      },
      outputs: {
        startPayment: 1610.4649,
        firstPayment: 2136.2715,
        peak: 2409.7603,
        worstPeak: 2446.2302,
        worstWhen: 'After 7 years',
        interest: 487598.3051,
        worstInterest: 510438.5716,
      },
      tolerance: 0.001,
    },
    {
      title: 'Falling rate with rounding and a floor',
      inputs: {
        loan: 250000,
        rate: 6.5,
        index: 3.3,
        margin: 2.75,
        fixedYears: 3,
        rounding: true,
        floor: 3,
      },
      outputs: {
        indexed: 6,
        firstRate: 6,
        firstPayment: 1504.0737,
        change: -76.0964,
        peak: 1580.1701,
        worstPeak: 2410.3296,
        worstWhen: 'After 4 years, 6 months',
        interest: 294205.9916,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    {
      inputs: { loan: 200000, rate: 6, index: 4, margin: 2.5, fixedYears: 10, years: 10 },
      message: 'shorter than the loan term',
    },
    {
      inputs: { loan: 200000, rate: 3, index: 4, margin: 2.5, floor: 9 },
      message: 'floor',
    },
  ],
});
