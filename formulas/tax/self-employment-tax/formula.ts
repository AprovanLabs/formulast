import { defineFormula, f } from 'formulast';
import { extra, MAX, money, pct, rate, TAX } from '../_shared/money';

export default defineFormula({
  title: 'Self-employment tax',
  summary:
    'Estimates social insurance tax on self-employment profit, with a wage cap and a deductible share.',
  about:
    'Self-employed people pay both the worker’s and the employer’s share of social insurance. The layout follows the US system: tax applies to 92.35% of net profit, Social Security stops at a yearly cap that wages from a job use up first, Medicare has no cap, and half the tax is deductible. An extra Medicare charge applies above a threshold. Every rate is an input, so you can update the cap each year or adapt it to another country. Income tax is separate.',
  tags: [
    'self employment tax',
    'se tax',
    'schedule se',
    '1099',
    'freelance tax',
    'social security',
    'medicare',
    'quarterly taxes',
    'contractor',
    'how much tax will i owe',
  ],
  equation:
    'earnings = profit × taxable share\ncapped tax = min(earnings, max(0, cap − wages)) × capped rate\nuncapped tax = earnings × uncapped rate\nsurtax = earnings above max(0, threshold − wages) × surtax rate',
  sources: [
    {
      title: 'IRS, Self-employment tax (Social Security and Medicare taxes)',
      url: 'https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes',
    },
    { title: 'IRS Tax Topic 554, Self-employment tax', url: 'https://www.irs.gov/taxtopics/tc554' },
  ],
  caution: TAX,
  inputs: {
    profit: f.money({
      label: 'Net profit for the year',
      min: 0,
      max: MAX,
      help: 'Business income minus business expenses.',
    }),
    cappedRate: rate('Capped rate (Social Security)', { max: 60, step: 0.1 }),
    cap: f.money({ label: 'Yearly cap on that tax', min: 0, max: MAX }),
    uncappedRate: rate('Uncapped rate (Medicare)', { max: 60, step: 0.1 }),
    wages: extra('Wages from a job', { help: 'Wages that already had this tax withheld.' }),
    share: rate('Share of profit taxed', { default: 92.35, step: 0.05, advanced: true }),
    deductible: rate('Deductible share of the tax', { default: 50, step: 5, advanced: true }),
    floor: extra('No tax if earnings are below', { default: 400, advanced: true }),
    surtaxRate: rate('Additional surtax rate', {
      max: 20,
      step: 0.1,
      default: 0.9,
      advanced: true,
    }),
    threshold: extra('Surtax threshold', {
      default: 200000,
      advanced: true,
      help: 'In the US, $200,000 single or $250,000 married filing jointly.',
    }),
  },
  outputs: {
    total: money('Self-employment tax'),
    quarterly: money('Per quarter'),
    earnings: money('Earnings subject to tax'),
    capped: money('Capped portion'),
    uncapped: money('Uncapped portion'),
    surtax: money('Additional surtax'),
    deduction: money('Deductible for income tax'),
    effective: pct('Share of profit'),
  },
  compute: (i) => {
    const raw = (i.profit * i.share) / 100;
    const earnings = raw < i.floor ? 0 : raw;
    const capped = (Math.min(earnings, Math.max(0, i.cap - i.wages)) * i.cappedRate) / 100;
    const uncapped = (earnings * i.uncappedRate) / 100;
    const surtax =
      (Math.max(0, earnings - Math.max(0, i.threshold - i.wages)) * i.surtaxRate) / 100;
    const total = capped + uncapped + surtax;
    return {
      total,
      quarterly: total / 4,
      earnings,
      capped,
      uncapped,
      surtax,
      deduction: ((capped + uncapped) * i.deductible) / 100,
      effective: i.profit >= 0.01 ? (total / i.profit) * 100 : 0,
    };
  },
  examples: [
    {
      title: 'US freelancer, 2027',
      inputs: { profit: 80000, cappedRate: 12.4, cap: 192300, uncappedRate: 2.9 },
      outputs: {
        earnings: 73880,
        capped: 9161.12,
        uncapped: 2142.52,
        total: 11303.64,
        deduction: 5651.82,
        quarterly: 2825.91,
      },
    },
    {
      title: 'Above the cap, 2027 single filer',
      inputs: { profit: 300000, cappedRate: 12.4, cap: 192300, uncappedRate: 2.9 },
      outputs: {
        earnings: 277050,
        capped: 23845.2,
        uncapped: 8034.45,
        surtax: 693.45,
        total: 32573.1,
        deduction: 15939.825,
      },
    },
    {
      title: 'Side business alongside a job',
      inputs: { profit: 40000, cappedRate: 12.4, cap: 192300, uncappedRate: 2.9, wages: 180000 },
      outputs: { capped: 1525.2, uncapped: 1071.26, surtax: 152.46, total: 2748.92 },
    },
    {
      title: 'Under the $400 floor',
      inputs: { profit: 400, cappedRate: 12.4, cap: 192300, uncappedRate: 2.9 },
      outputs: { total: 0 },
    },
  ],
});
