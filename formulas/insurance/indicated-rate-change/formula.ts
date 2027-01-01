import { check, defineFormula, f } from 'formulast';
import { ACTUARIAL, money, pct, RATEMAKING } from '../_shared/fields';

const lr = { method: 'lossRatio' };
const pp = { method: 'purePremium' };

export default defineFormula({
  title: 'Indicated rate change',
  summary:
    'Finds the insurance rate or rate change needed to cover expected losses, expenses, and profit.',
  about:
    'The loss ratio method compares projected losses and fixed expenses, as shares of premium at current rates, with the share left after variable expenses and target profit. The pure premium method builds the rate per exposure directly from projected loss per exposure. Use losses already developed to ultimate and trended to the period being priced, including loss adjustment expense. Credibility weighting blends the indication with a complement, such as trended present rates.',
  tags: [
    'ratemaking',
    'rate indication',
    'pure premium method',
    'loss ratio method',
    'permissible loss ratio',
    'rate change',
    'actuarial pricing',
    'how much should rates change',
  ],
  equation:
    'variable permissible loss ratio = 1 − V − Q\nindicated change = (L + F) ÷ (1 − V − Q) − 1\nindicated rate = (pure premium + fixed expense) ÷ (1 − V − Q)\nweighted change = Z × indicated + (1 − Z) × complement',
  sources: [RATEMAKING],
  caution: ACTUARIAL,
  inputs: {
    method: f.choice({
      label: 'Method',
      default: 'lossRatio',
      options: { lossRatio: 'Loss ratio method', purePremium: 'Pure premium method' },
    }),
    lossRatio: f.optional(
      f.percent({
        label: 'Projected loss and LAE ratio',
        help: 'Against premium at current rate level.',
        min: 0,
        max: 1000,
        when: lr,
      }),
    ),
    fixedRatio: f.percent({ label: 'Fixed expense ratio', min: 0, max: 100, default: 0, when: lr }),
    purePremium: f.optional(
      f.money({
        label: 'Projected pure premium',
        help: 'Loss and LAE per exposure.',
        min: 0,
        max: 1e9,
        when: pp,
      }),
    ),
    fixedExpense: f.money({
      label: 'Fixed expense per exposure',
      min: 0,
      max: 1e9,
      default: 0,
      when: pp,
    }),
    variable: f.percent({
      label: 'Variable expenses',
      help: 'Commissions, premium taxes, and other costs that scale with premium.',
      min: 0,
      max: 99,
    }),
    profit: f.percent({ label: 'Target underwriting profit', min: -50, max: 99 }),
    current: f.optional(f.money({ label: 'Current average rate', min: 0.01, max: 1e9 })),
    credibility: f.percent({
      label: 'Credibility (Z)',
      min: 0,
      max: 100,
      default: 100,
      advanced: true,
    }),
    complement: f.percent({
      label: 'Complement rate change',
      help: 'The change to lean on when credibility is partial.',
      min: -99,
      max: 1000,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    change: f.optional(pct('Indicated rate change', 2)),
    rate: f.optional(money('Indicated average rate')),
    unweighted: f.optional(pct('Change before credibility weighting', 2)),
    permissible: pct('Variable permissible loss ratio', 2),
    totalPermissible: f.optional(pct('Total permissible loss ratio', 2)),
    currentProfit: f.optional(pct('Expected profit at current rates', 2)),
  },
  headline: { method: { purePremium: 'rate' } },
  compute: (i) => {
    const vplr = 1 - (i.variable + i.profit) / 100;
    check(vplr > 0.001, 'Variable expenses and profit must total less than 100%.', 'profit');
    const z = i.credibility / 100;
    const blend = (x: number) => z * x + (1 - z) * (i.complement / 100);
    let raw: number | null;
    let rate: number | null;
    let fixed: number | null;
    let now: number | null;
    if (i.method === 'lossRatio') {
      check(i.lossRatio !== null, 'Enter the projected loss ratio.', 'lossRatio');
      fixed = i.fixedRatio / 100;
      const need = i.lossRatio / 100 + fixed;
      raw = need / vplr - 1;
      rate = i.current === null ? null : i.current * (1 + blend(raw));
      now = 1 - i.variable / 100 - need;
    } else {
      check(i.purePremium !== null, 'Enter the projected pure premium.', 'purePremium');
      const need = i.purePremium + i.fixedExpense;
      if (i.current === null) {
        check(z === 1, 'Enter the current average rate to apply credibility weighting.', 'current');
        raw = null;
        rate = need / vplr;
        fixed = null;
        now = null;
      } else {
        raw = need / vplr / i.current - 1;
        rate = i.current * (1 + blend(raw));
        fixed = i.fixedExpense / i.current;
        now = 1 - i.variable / 100 - need / i.current;
      }
    }
    return {
      change: raw === null ? null : blend(raw) * 100,
      rate,
      unweighted: raw !== null && z < 1 ? raw * 100 : null,
      permissible: vplr * 100,
      totalPermissible: fixed === null ? null : (vplr - fixed) * 100,
      currentProfit: now === null ? null : now * 100,
    };
  },
  examples: [
    {
      title: 'Loss ratio method, textbook case',
      inputs: { lossRatio: 65, fixedRatio: 6.5, variable: 25, profit: 10, current: 800 },
      outputs: {
        change: 10,
        rate: 880,
        permissible: 65,
        totalPermissible: 58.5,
        currentProfit: 3.5,
      },
    },
    {
      title: 'Pure premium method, textbook case',
      inputs: {
        method: 'purePremium',
        purePremium: 300,
        fixedExpense: 25,
        variable: 25,
        profit: 10,
      },
      outputs: { rate: 500, change: null },
    },
    {
      title: 'Pure premium against the current rate',
      inputs: {
        method: 'purePremium',
        purePremium: 300,
        fixedExpense: 25,
        variable: 25,
        profit: 10,
        current: 625,
      },
      outputs: { rate: 500, change: -20, currentProfit: 23 },
    },
    {
      title: 'Partial credibility',
      inputs: {
        lossRatio: 65,
        fixedRatio: 6.5,
        variable: 25,
        profit: 10,
        credibility: 60,
        complement: 5,
      },
      outputs: { change: 8, unweighted: 10 },
    },
  ],
  refusals: [{ inputs: { lossRatio: 60, variable: 60, profit: 40 }, message: 'less than 100%' }],
});
