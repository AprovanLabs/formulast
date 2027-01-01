import { check, defineFormula, f, formatNumber } from 'formulast';
import { amount, clean, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Budget split',
  summary:
    'Divides take-home pay among needs, wants, and savings using 50/30/20 or your own split.',
  about:
    'The 50/30/20 guideline puts half of after-tax income toward needs, 30% toward wants, and 20% toward savings and extra debt payments. Needs are the bills you must pay, including minimum debt payments. In expensive cities needs often take more than half, so adjust the three shares to fit, keeping their total at 100%.',
  tags: [
    'budget',
    '50/30/20',
    'budgeting',
    'budget rule',
    'savings',
    'spending plan',
    'take home pay',
    'needs and wants',
    'how should i split my budget',
  ],
  equation: 'each share = take-home pay × percentage',
  sources: [{ title: 'Warren and Tyagi, All Your Worth: The Ultimate Lifetime Money Plan, 2005' }],
  inputs: {
    income: amount('Take-home pay per month', { max: 1e9 }),
    needsShare: rate('Needs', { default: 50, step: 1 }),
    wantsShare: rate('Wants', { default: 30, step: 1 }),
    savingsShare: rate('Savings and debt', {
      default: 20,
      step: 1,
      help: 'The three shares must total 100%.',
    }),
  },
  outputs: {
    needs: money('Needs per month'),
    wants: money('Wants per month'),
    savings: money('Savings and extra debt payments'),
    wantsWeekly: money('Wants per week'),
    savingsYearly: money('Saved in a year'),
    split: f.table({
      label: 'Budget',
      columns: {
        category: f.text({ label: 'Category' }),
        share: pct('Share', 1),
        monthly: money('Monthly'),
        weekly: money('Weekly'),
        yearly: money('Yearly'),
      },
    }),
  },
  compute: ({ income, needsShare, wantsShare, savingsShare }) => {
    const shares = [needsShare, wantsShare, savingsShare];
    const total = shares[0] + shares[1] + shares[2];
    check(
      clean(total - 100, 100) === 0,
      `The shares add up to ${formatNumber(total)}%. Make them total 100%.`,
      'needsShare',
    );
    const [needs, wants, savings] = shares.map((s) => (income * s) / 100);
    return {
      needs,
      wants,
      savings,
      wantsWeekly: (wants * 12) / 52,
      savingsYearly: savings * 12,
      split: ['Needs', 'Wants', 'Savings'].map((category, i) => {
        const monthly = (income * shares[i]) / 100;
        return {
          category,
          share: shares[i],
          monthly,
          weekly: (monthly * 12) / 52,
          yearly: monthly * 12,
        };
      }),
    };
  },
  examples: [
    {
      title: '50/30/20 on $5,200',
      inputs: { income: 5200 },
      outputs: { needs: 2600, wants: 1560, savings: 1040, wantsWeekly: 360, savingsYearly: 12480 },
    },
    {
      title: 'High-rent preset',
      inputs: { income: 4000, needsShare: 70, wantsShare: 20, savingsShare: 10 },
      outputs: { needs: 2800, wants: 800, savings: 400 },
    },
    {
      title: 'Custom split',
      inputs: { income: 6000, needsShare: 45, wantsShare: 20, savingsShare: 35 },
      outputs: { needs: 2700, wants: 1200, savings: 2100 },
    },
  ],
  refusals: [{ inputs: { income: 3000, needsShare: 80 }, message: 'add up to 130%' }],
});
