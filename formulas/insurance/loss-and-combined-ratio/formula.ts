import { defineFormula, f } from 'formulast';
import {
  ACTUARIAL,
  amount,
  extra,
  MAX,
  money,
  pct,
  positive,
  RATEMAKING,
  text,
} from '../_shared/fields';

export default defineFormula({
  title: 'Loss and combined ratio',
  summary: 'Measures an insurer’s underwriting result with the loss, expense, and combined ratios.',
  about:
    'The loss ratio compares incurred losses and loss adjustment expenses with earned premium. The expense ratio compares underwriting expenses with premium. Their sum, the combined ratio, shows an underwriting profit below 100% and a loss above it. Statutory reporting divides expenses by written premium; give written premium to follow that trade basis, or leave it blank to use earned premium throughout. Add investment income for the operating ratio.',
  tags: [
    'loss ratio',
    'combined ratio',
    'expense ratio',
    'underwriting profit',
    'operating ratio',
    'earned premium',
    'incurred losses',
    'is the insurer profitable',
  ],
  equation:
    'loss ratio = (losses + LAE) ÷ earned premium\nexpense ratio = underwriting expenses ÷ (written or earned premium)\ncombined ratio = loss ratio + expense ratio + dividend ratio\noperating ratio = combined ratio − investment income ÷ earned premium',
  sources: [
    RATEMAKING,
    {
      title: 'NAIC, Glossary of insurance terms',
      url: 'https://content.naic.org/glossary-insurance-terms',
    },
  ],
  caution: ACTUARIAL,
  inputs: {
    earned: positive('Earned premium'),
    losses: amount('Incurred losses'),
    lae: extra('Loss adjustment expenses'),
    expenses: amount('Underwriting expenses', 'Commissions, acquisition, and general expenses.'),
    written: f.optional(
      positive('Written premium', 'Optional. Used as the base for the expense ratio.'),
    ),
    dividends: f.money({
      label: 'Policyholder dividends',
      min: 0,
      max: MAX,
      default: 0,
      advanced: true,
    }),
    investment: f.optional(
      f.money({ label: 'Net investment income', min: -MAX, max: MAX, advanced: true }),
    ),
  },
  outputs: {
    combined: pct('Combined ratio'),
    verdict: text('Outcome'),
    lossRatio: pct('Loss and LAE ratio'),
    pureLoss: f.optional(pct('Loss ratio without LAE')),
    laeRatio: f.optional(pct('LAE as a share of losses')),
    expenseRatio: pct('Expense ratio'),
    dividendRatio: f.optional(pct('Dividend ratio')),
    result: money(
      'Underwriting result',
      'Earned premium less losses, LAE, expenses, and dividends.',
    ),
    note: f.optional(text('Why the ratio and result differ')),
    margin: pct('Underwriting margin', 1, '100% minus the combined ratio.'),
    operating: f.optional(pct('Operating ratio')),
  },
  compute: (i) => {
    const lr = (i.losses + i.lae) / i.earned;
    const er = i.expenses / (i.written ?? i.earned);
    const dr = i.dividends / i.earned;
    const cr = lr + er + dr;
    const result = i.earned - i.losses - i.lae - i.expenses - i.dividends;
    const even = Math.abs(cr - 1) < 1e-12;
    const split = !even && Math.abs(result) > 1e-9 * i.earned && cr < 1 !== result > 0;
    return {
      combined: cr * 100,
      verdict: even
        ? 'Break-even'
        : split
          ? `Combined ratio ${cr < 1 ? 'below' : 'above'} 100%`
          : cr < 1
            ? 'Underwriting profit'
            : 'Underwriting loss',
      lossRatio: lr * 100,
      pureLoss: i.lae > 0 ? (i.losses / i.earned) * 100 : null,
      laeRatio: i.lae > 0 && i.losses > 0 ? (i.lae / i.losses) * 100 : null,
      expenseRatio: er * 100,
      dividendRatio: i.dividends > 0 ? dr * 100 : null,
      result,
      note: split
        ? `The expense ratio divides expenses by written premium, which is ${cr < 1 ? 'higher' : 'lower'} than earned premium. The dollar result subtracts them from earned premium.`
        : null,
      margin: (1 - cr) * 100,
      operating: i.investment === null ? null : (cr - i.investment / i.earned) * 100,
    };
  },
  examples: [
    {
      title: 'A profitable year',
      inputs: {
        earned: 50000000,
        losses: 30000000,
        lae: 4500000,
        expenses: 14000000,
        written: 56000000,
        investment: 3000000,
      },
      outputs: {
        combined: 94,
        lossRatio: 69,
        pureLoss: 60,
        laeRatio: 15,
        expenseRatio: 25,
        result: 1500000,
        margin: 6,
        operating: 88,
      },
    },
    {
      title: 'Losses exceed premium',
      inputs: { earned: 2000000, losses: 1600000, expenses: 600000 },
      outputs: { combined: 110, verdict: 'Underwriting loss', result: -200000, pureLoss: null },
    },
    {
      title: 'With policyholder dividends',
      inputs: { earned: 1000, losses: 700, expenses: 280, dividends: 20 },
      outputs: { combined: 100, verdict: 'Break-even', dividendRatio: 2 },
    },
    {
      title: 'Fast growth splits ratio and result',
      inputs: { earned: 1000000, written: 1400000, losses: 700000, expenses: 350000 },
      outputs: { combined: 95, verdict: 'Combined ratio below 100%', result: -50000 },
    },
  ],
});
