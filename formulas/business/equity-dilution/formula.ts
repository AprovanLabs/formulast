import { check, defineFormula, f } from 'formulast';
import { money, owed, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Equity dilution',
  summary: 'Shows how a priced funding round and option pool change a founder’s ownership.',
  about:
    'New investors buy a share of the company equal to their investment divided by the post-money valuation, and every existing holder is diluted in proportion. Investors often require a new option pool to be created inside the pre-money valuation, so only existing holders bear that dilution. Enter the new pool as a percentage of the company after the round. The model covers one priced round with no converting notes.',
  tags: [
    'dilution',
    'cap table',
    'pre-money',
    'post-money',
    'option pool',
    'startup',
    'fundraising',
    'venture capital',
    'ownership',
    'how much equity will i give up',
  ],
  equation:
    'post-money = pre-money + investment\ninvestor % = investment ÷ post-money\nexisting holders keep = 1 − investor % − pool %\nprice per share = post-money × kept % ÷ existing shares',
  inputs: {
    preMoney: owed('Pre-money valuation'),
    investment: owed('New investment'),
    shares: f.number({ label: 'Existing fully diluted shares', unit: 'shares', min: 1, max: 1e12 }),
    owned: f.number({ label: 'Shares you own', unit: 'shares', min: 0, max: 1e12 }),
    pool: f.percent({ label: 'New option pool after the round', min: 0, max: 50, default: 0 }),
  },
  outputs: {
    after: pct('Your ownership after', 2),
    before: pct('Your ownership before', 2),
    dilution: pct('Relative dilution', 1, 'The share of your stake given up.'),
    postMoney: money('Post-money valuation'),
    investor: pct('New investors’ ownership', 2),
    price: f.money({ label: 'Price per share', decimals: 4 }),
    stake: money('Paper value of your stake'),
    effective: money('Effective pre-money valuation'),
    capTable: f.table({
      label: 'Cap table after the round',
      columns: {
        holder: f.text({ label: 'Holder' }),
        count: f.number({ label: 'Shares', decimals: 0 }),
        share: pct('Ownership', 2),
      },
    }),
  },
  compute: ({ preMoney, investment, shares, owned, pool }) => {
    check(owned <= shares, 'You cannot own more shares than exist.', 'owned');
    const postMoney = preMoney + investment;
    const inv = investment / postMoney;
    const p = pool / 100;
    const kept = 1 - inv - p;
    check(
      kept > 0.001,
      'The investment and option pool leave nothing for existing holders.',
      'pool',
    );
    const total = shares / kept;
    const price = postMoney / total;
    const row = (holder: string, count: number) => ({
      holder,
      count,
      share: (count / total) * 100,
    });
    const capTable = [row('You', owned)];
    if (shares > owned) capTable.push(row('Other existing holders', shares - owned));
    capTable.push(row('New investors', total * inv));
    if (p > 0) capTable.push(row('New option pool', total * p));
    return {
      after: (owned / total) * 100,
      before: (owned / shares) * 100,
      dilution: (1 - kept) * 100,
      postMoney,
      investor: inv * 100,
      price,
      stake: owned * price,
      effective: kept * postMoney,
      capTable,
    };
  },
  examples: [
    {
      title: 'Series A with option pool',
      inputs: {
        preMoney: 16000000,
        investment: 4000000,
        shares: 10000000,
        owned: 6000000,
        pool: 10,
      },
      outputs: {
        after: 42,
        before: 60,
        dilution: 30,
        postMoney: 20000000,
        investor: 20,
        price: 1.4,
        stake: 8400000,
        effective: 14000000,
      },
    },
    {
      title: 'No pool',
      inputs: { preMoney: 3000000, investment: 1000000, shares: 6000000, owned: 6000000, pool: 0 },
      outputs: { after: 75, price: 0.5, capTable: [{ count: 6000000 }, { count: 2000000 }] },
    },
  ],
  refusals: [
    { inputs: { preMoney: 100, investment: 50, shares: 10, owned: 20 }, message: 'more shares' },
  ],
});
