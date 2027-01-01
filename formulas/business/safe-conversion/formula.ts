import { check, defineFormula, f, sum } from 'formulast';
import { MAX, money, owed, pct } from '../_shared/fields';

export default defineFormula({
  title: 'SAFE conversion',
  summary: 'Converts post-money SAFEs into shares at a priced round using each cap or discount.',
  about:
    'A SAFE turns into equity when the company raises a priced round. This follows the Y Combinator post-money SAFE: the cap price divides the valuation cap by the capitalization that includes every converting SAFE but excludes the new money and any new option pool. Before the round, a capped SAFE therefore owns its amount divided by its cap. If a discount gives a lower price, that price is used. Leave the cap or discount at 0 when a SAFE has none. Share counts are unrounded, and pro rata rights and MFN clauses are left out.',
  tags: [
    'safe',
    'post-money safe',
    'valuation cap',
    'y combinator',
    'cap table',
    'dilution',
    'startup',
    'fundraising',
    'convertible',
    'how many shares does a safe get',
  ],
  equation:
    'cap price = post-money cap ÷ (existing shares + all SAFE shares)\ndiscount price = round price × (1 − discount)\nSAFE shares = amount ÷ lower of the two prices\nround price = pre-money ÷ (existing + SAFE + new pool shares)',
  sources: [
    {
      title: 'Y Combinator, The SAFE financing documents and user guide',
      url: 'https://www.ycombinator.com/documents',
    },
  ],
  caution: 'A simplified model for planning. Your signed documents control the actual conversion.',
  inputs: {
    shares: f.number({
      label: 'Shares before conversion',
      unit: 'shares',
      min: 1,
      max: 1e12,
      help: 'Fully diluted, including promised options.',
    }),
    safes: f.table({
      label: 'SAFEs',
      help: 'Leave the cap or discount at 0 when a SAFE has none.',
      min: 1,
      max: 30,
      columns: {
        investor: f.text({ label: 'Investor', maxLength: 60, default: '' }),
        amount: f.money({ label: 'Amount', min: 1, max: MAX }),
        cap: f.money({ label: 'Cap', min: 0, max: MAX, default: 0 }),
        discount: f.percent({ label: 'Discount', min: 0, max: 90, default: 0 }),
      },
    }),
    preMoney: owed('Round pre-money valuation'),
    investment: owed('New money in the round'),
    pool: f.percent({ label: 'New option pool after the round', min: 0, max: 50, default: 0 }),
  },
  outputs: {
    safeShare: pct('SAFE holders after the round', 2),
    existingShare: pct('Existing holders after the round', 2),
    investorShare: pct('New investors', 2),
    price: f.money({ label: 'Round price per share', decimals: 4 }),
    raised: money('Total raised on SAFEs'),
    total: f.number({ label: 'Total shares after the round', decimals: 0 }),
    conversions: f.table({
      label: 'Conversions',
      columns: {
        name: f.text({ label: 'SAFE' }),
        basis: f.text({ label: 'Basis' }),
        at: f.money({ label: 'Price', decimals: 4 }),
        count: f.number({ label: 'Shares', decimals: 0 }),
        share: pct('Ownership', 2),
      },
    }),
  },
  compute: ({ shares, safes, preMoney, investment, pool }) => {
    const post = preMoney + investment;
    // Shares priced into the pre-money, per share of SAFE capitalization.
    const gross = 1 - ((pool / 100) * post) / preMoney;
    check(gross > 0.01, 'The option pool is too large for this pre-money valuation.', 'pool');
    const k = 1 / gross;
    const legs = safes.map((s) => {
      const viaRound = (preMoney / k) * (1 - s.discount / 100);
      const capped = s.cap > 0 && s.cap <= viaRound;
      const value = capped ? s.cap : viaRound;
      return {
        s,
        value,
        frac: s.amount / value,
        basis: capped ? 'Cap' : s.discount > 0 ? 'Discount' : 'Round price',
      };
    });
    const taken = sum(legs.map((l) => l.frac));
    check(
      taken < 0.99,
      'The SAFEs would take nearly all of the company. Check the amounts and caps.',
      'safes',
    );
    const cap = shares / (1 - taken);
    const pre = cap * k;
    const price = preMoney / pre;
    const total = post / price;
    return {
      safeShare: ((taken * cap) / total) * 100,
      existingShare: (shares / total) * 100,
      investorShare: (investment / post) * 100,
      price,
      raised: sum(safes.map((s) => s.amount)),
      total,
      conversions: legs.map((l, i) => ({
        name: l.s.investor.trim() || `SAFE ${i + 1}`,
        basis: l.basis,
        at: l.value / cap,
        count: l.frac * cap,
        share: ((l.frac * cap) / total) * 100,
      })),
    };
  },
  examples: [
    {
      title: 'Two capped SAFEs',
      inputs: {
        shares: 8000000,
        safes: [
          { investor: 'Angel group', amount: 500000, cap: 5000000 },
          { investor: 'Seed fund', amount: 1000000, cap: 10000000 },
        ],
        preMoney: 20000000,
        investment: 5000000,
        pool: 10,
      },
      outputs: {
        safeShare: 14,
        existingShare: 56,
        investorShare: 20,
        price: 1.75,
        conversions: [
          { name: 'Angel group', basis: 'Cap', at: 0.5, count: 1000000, share: 7 },
          { name: 'Seed fund', basis: 'Cap', at: 1, count: 1000000, share: 7 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Single SAFE, no pool',
      inputs: {
        shares: 9000000,
        safes: [{ amount: 1000000, cap: 10000000, discount: 0 }],
        preMoney: 20000000,
        investment: 5000000,
        pool: 0,
      },
      outputs: { safeShare: 8, existingShare: 72, price: 2, total: 12500000 },
    },
    {
      title: 'Discounts win',
      inputs: {
        shares: 10000000,
        safes: [
          { amount: 200000, cap: 8000000, discount: 20 },
          { amount: 100000, discount: 20 },
        ],
        preMoney: 6000000,
        investment: 1500000,
        pool: 0,
      },
      outputs: {
        safeShare: 5,
        existingShare: 75,
        investorShare: 20,
        price: 0.5625,
        conversions: [
          { basis: 'Discount', at: 0.45, count: 444444.4444, share: 3.333333333 },
          { name: 'SAFE 2', basis: 'Discount', at: 0.45, count: 222222.2222, share: 1.666666667 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Mixed cap and discount',
      inputs: {
        shares: 9000000,
        safes: [
          { amount: 250000, cap: 4000000, discount: 10 },
          { amount: 750000, cap: 12000000, discount: 15 },
        ],
        preMoney: 12000000,
        investment: 3000000,
        pool: 8,
      },
      outputs: {
        safeShare: 10.38235294,
        existingShare: 61.61764706,
        investorShare: 20,
        price: 1.026960784,
        conversions: [
          { basis: 'Cap', at: 0.380355846, count: 657279.2363, share: 4.5 },
          { basis: 'Discount', at: 0.8729166667, count: 859188.5442, share: 5.882352941 },
        ],
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    {
      inputs: {
        shares: 1000,
        safes: [{ amount: 200, cap: 100, discount: 0 }],
        preMoney: 1000,
        investment: 100,
      },
      message: 'nearly all',
    },
  ],
});
