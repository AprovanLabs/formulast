import { check, clamp, compose, defineFormula, f, formatNumber } from 'formulast';
import { clean, currencyInput, growth, sinking } from 'formulast/lib/money';
import { amount, money, near, pct, rate, say } from '../_shared/w3-money-fields';
import compound from '../compound-interest/formula';
import independence from '../financial-independence-number/formula';
import drawdown from '../retirement-drawdown/formula';

/** The largest amount the composed formulas accept. */
const TOP = 1e10;
const whole = (label: string, help?: string) => money(label, { decimals: 0, help });
const lasts = { method: 'lasts' };

/** Annual return after inflation, in points. */
const real = (nominal: number, inflation: number) =>
  ((1 + nominal / 100) / (1 + inflation / 100) - 1) * 100;

const fits = (v: number) =>
  check(
    v <= TOP,
    'These figures grow too large to plan with. Lower the amounts or returns.',
    'saved',
  );

const grow = (v: number, r: number, years: number) => v * (1 + growth(r / 100, years));

/** Monthly deposit that carries `saved` to `target` in `years`. */
function deposit(saved: number, target: number, r: number, years: number) {
  const gap = clean(target - grow(saved, r, years), target);
  return gap <= 0 ? 0 : gap / sinking(growth(r / 100, 1 / 12), years * 12);
}

const draw = (savings: number, monthly: number, r: number, horizon: number) => {
  fits(Math.max(savings, monthly));
  return compose(drawdown, { savings, monthly, returns: r, inflation: 0, horizon }, 'spending');
};

/** What withdrawing 1 a month for `years` costs up front. */
const costOf = (r: number, years: number) =>
  years > 0 ? 1e6 / draw(1e6, 1, r, years).sustainable : 0;

const age = (label: string, min: number, max: number) => ({ label, min, max });
const label = (v: number) => `${formatNumber(v, { decimals: 1 }).replace(/\.0$/, '')}%`;

export default defineFormula({
  title: 'Retirement plan',
  summary:
    'Works out how much to save each month to fund your spending from retirement through the end of your plan.',
  about:
    'Enter every amount in today’s money. The plan assumes your saving, spending, and other income all rise with inflation, and it grows savings at the return left after inflation. Size the target either to pay for exactly the years you plan, with an optional sum left over, or with a withdrawal rate such as 4%, plus the cost of waiting for later income. A withdrawal-rate target can still run out in a long retirement, and the plan says so. Deposits arrive at the end of each month and withdrawals leave at the start. Pensions and benefits can begin after you retire; income above your spending is not reinvested. Add what you save now to see how far that goes. Returns are steady here, so a crash near retirement would hurt more than shown. Include taxes in spending.',
  tags: [
    'retirement',
    'retirement savings',
    'nest egg',
    'pension',
    'how much to save for retirement',
    'am i on track for retirement',
    'can i retire early',
    '4% rule',
    'fire',
    'drawdown',
  ],
  equation:
    'real return r = (1 + return) ÷ (1 + inflation) − 1\ntarget = Σ monthly withdrawal ÷ (1 + r)^(m/12) + sum left ÷ (1 + r)^years\nor target = 12 × (spending − other income) ÷ withdrawal rate + cost of waiting for other income\nmonthly saving = (target − saved × (1 + r)^n) × k ÷ ((1 + k)^(12n) − 1),  k = (1 + r)^(1/12) − 1',
  sources: [
    {
      title:
        'Bengen, “Determining Withdrawal Rates Using Historical Data,” Journal of Financial Planning, 1994',
    },
    {
      title:
        'Cooley, Hubbard, and Walz, “Retirement Savings: Choosing a Withdrawal Rate That Is Sustainable,” AAII Journal, 1998',
    },
  ],
  caution:
    'A projection with steady returns, not financial advice. Poor markets early in retirement can drain savings much sooner.',
  steps: [
    {
      title: 'Timeline',
      inputs: ['age', 'retireAge', 'endAge', 'currency'],
    },
    {
      title: 'Spending',
      help: 'Monthly amounts in today’s money.',
      inputs: ['spending', 'income', 'incomeFrom'],
      outputs: ['withdrawal'],
    },
    {
      title: 'Savings',
      inputs: ['saved', 'saving', 'before', 'after', 'inflation'],
      outputs: ['projected'],
    },
    {
      title: 'Target',
      inputs: ['method', 'legacy', 'withdrawalRate'],
      outputs: ['target', 'needed'],
    },
  ],
  inputs: {
    age: f.integer(age('Your age', 16, 90)),
    retireAge: f.integer(age('Retirement age', 17, 95)),
    endAge: f.integer({
      ...age('Plan until age', 18, 120),
      default: 95,
      help: 'How long the money should last.',
    }),
    currency: currencyInput(),
    spending: amount('Spending per month', { min: 100, max: 1e7, help: 'Include taxes.' }),
    income: amount('Other income per month', {
      max: 1e7,
      default: 0,
      help: 'Pensions, state benefits, or rent that keep pace with inflation.',
    }),
    incomeFrom: f.optional(
      f.integer({
        ...age('Age other income starts', 17, 120),
        when: { income: { above: 0 } },
        help: 'Leave blank if it starts when you retire.',
      }),
    ),
    saved: amount('Saved so far', { max: 1e9 }),
    saving: f.optional(
      amount('Saving per month now', {
        max: 1e7,
        help: 'Include any employer match. Leave blank to chart the amount needed.',
      }),
    ),
    before: rate('Return before retirement', {
      min: 0,
      max: 15,
      default: 7,
      help: 'Per year, before inflation and after fees.',
    }),
    after: rate('Return in retirement', {
      min: 0,
      max: 15,
      default: 5,
      help: 'Per year, before inflation and after fees.',
    }),
    inflation: rate('Inflation per year', { max: 10, default: 2.5 }),
    method: f.choice({
      label: 'Size the target to',
      options: { lasts: 'Last through the plan', rate: 'Follow a withdrawal rate' },
      default: 'lasts',
    }),
    legacy: amount('Leave behind at the end', { max: 1e9, default: 0, when: lasts }),
    withdrawalRate: rate('Withdrawal rate', {
      min: 1,
      max: 15,
      default: 4,
      when: { method: 'rate' },
      help: '4% means saving 25 times a year of withdrawals.',
    }),
  },
  outputs: {
    needed: whole('Monthly saving needed'),
    status: f.text({ label: 'Where you stand' }),
    target: whole('Target at retirement'),
    projected: f.optional(whole('Projected at your current pace')),
    extra: f.optional(whole('Extra saving needed per month')),
    withdrawal: whole('Monthly withdrawal at retirement'),
    affordable: f.optional(
      whole(
        'Monthly spending your pace supports',
        'Including other income, lasting to the end of the plan.',
      ),
    ),
    runsOut: f.optional(
      f.number({
        label: 'Age savings run out',
        decimals: 1,
        help: 'Shown only when savings run out within the plan.',
      }),
    ),
    remaining: whole('Left at the end of the plan'),
    firstRate: f.optional(pct('First-year withdrawal rate')),
    earliest: f.optional(
      f.integer({
        label: 'Earliest retirement age at your pace',
        help: 'The first age at which savings reach the target and last through the plan.',
      }),
    ),
    future: whole('Target in future money', 'The same target after inflation up to retirement.'),
    path: f.table({
      label: 'Savings by age',
      columns: {
        age: f.integer({ label: 'Age' }),
        current: f.optional(whole('Current pace')),
        plan: whole('Needed pace'),
      },
    }),
    grid: f.hidden(
      f.table({
        label: 'Monthly saving needed by age and return',
        columns: {
          returns: f.text({ label: 'Return before retirement' }),
          retire: f.text({ label: 'Retirement age' }),
          needed: whole('Monthly saving'),
        },
      }),
    ),
  },
  chart: [
    {
      type: 'line',
      table: 'path',
      title: 'Savings in today’s money',
      x: 'age',
      y: ['current', 'plan'],
      lines: [{ x: 'retireAge', label: 'Retire' }],
      handles: [{ x: 'retireAge', label: 'Retirement age', step: 1 }],
    },
    {
      type: 'heatmap',
      table: 'grid',
      title: 'Monthly saving needed by return (rows) and retirement age',
      x: 'retire',
      y: 'returns',
      value: 'needed',
    },
  ],
  compute: (i) => {
    check(i.retireAge > i.age, 'Pick a retirement age after your current age.', 'retireAge');
    check(i.endAge > i.retireAge, 'The plan must end after you retire.', 'endAge');
    check(i.retireAge - i.age <= 70, 'Plan for at most 70 years of saving.', 'retireAge');
    check(i.endAge - i.retireAge <= 80, 'Plan for at most 80 years of retirement.', 'endAge');
    const r1 = real(i.before, i.inflation);
    const r2 = real(i.after, i.inflation);
    const income = i.income;
    const net = Math.max(0, i.spending - income);
    const legacy = i.method === 'lasts' ? i.legacy : 0;
    const text = (v: number) => say(v, i.currency);

    const costs = new Map<number, number>();
    const cost = (years: number) => {
      let c = costs.get(years);
      if (c === undefined) {
        c = costOf(r2, years);
        costs.set(years, c);
      }
      return c;
    };
    /** Years of retirement before and after other income starts. */
    const phases = (at: number) => {
      const span = i.endAge - at;
      const wait = income > 0 && i.incomeFrom !== null ? clamp(i.incomeFrom - at, 0, span) : 0;
      return { span, wait, rest: span - wait };
    };
    const fi = (saved: number, monthly: number, years: number) => {
      fits(Math.max(saved, monthly));
      return compose(
        independence,
        {
          spending: i.spending * 12,
          saved,
          monthly,
          realReturn: r1,
          withdrawal: i.withdrawalRate,
          otherIncome: income * 12,
          coastYears: Math.min(70, years),
        },
        'spending',
      );
    };
    const fixed = i.method === 'rate' ? fi(0, 0, 0).target : 0;
    /** What pays for exactly the years from `at` to the end of the plan. */
    const lasting = (at: number) => {
      const { wait, rest } = phases(at);
      const bridge = i.spending * cost(wait);
      const later = net * cost(rest) + grow(legacy, r2, -rest);
      return bridge + grow(later, r2, -wait);
    };
    // Under a withdrawal rate, the wait for other income is funded on top.
    const targetAt = (at: number) =>
      i.method === 'rate' ? fixed + (i.spending - net) * cost(phases(at).wait) : lasting(at);

    const years = i.retireAge - i.age;
    const { span, wait, rest } = phases(i.retireAge);
    const target = targetAt(i.retireAge);
    fits(target);
    const needed = deposit(i.saved, target, r1, years);

    const build = (monthly: number) => {
      check(monthly <= 1e9, 'The monthly saving needed is too large to plan with.', 'spending');
      return compose(
        compound,
        { start: i.saved, monthly, rate: r1, years, compounding: 'annually', inflation: 0 },
        'saved',
      );
    };

    /** Yearly balances through retirement and the months covered. */
    const spend = (start: number) => {
      const path = [start];
      let balance = start;
      let months = 0;
      let out = false;
      for (const [len, w] of [
        [wait, i.spending],
        [rest, net],
      ]) {
        if (!len) continue;
        if (out) {
          for (let y = 0; y < len; y++) path.push(0);
        } else if (w < 1) {
          for (let y = 1; y <= len; y++) path.push(grow(balance, r2, y));
          balance = path[path.length - 1];
          months += len * 12;
        } else if (balance < 1) {
          out = true;
          balance = 0;
          for (let y = 0; y < len; y++) path.push(0);
        } else {
          const d = draw(balance, w, r2, len);
          for (let y = 1; y <= len; y++) path.push(d.path[y]?.balance ?? 0);
          if (d.months !== null && d.months < len * 12) {
            out = true;
            months += d.months;
            balance = 0;
          } else {
            months += len * 12;
            balance = d.atHorizon;
          }
        }
      }
      return { path, months, left: clean(balance, start) };
    };

    const plan = build(needed);
    const planEnd = spend(plan.balance);
    const mine = i.saving === null ? null : build(i.saving);
    if (mine) fits(mine.balance);
    const shown = mine ? spend(mine.balance) : planEnd;
    const start = mine ? mine.balance : plan.balance;

    const path = plan.growth.map((g, y) => ({
      age: i.age + y,
      current: mine ? mine.growth[y].value : null,
      plan: g.value,
    }));
    for (let y = 1; y <= span; y++)
      path.push({
        age: i.retireAge + y,
        current: mine ? shown.path[y] : null,
        plan: planEnd.path[y],
      });

    // Spending that uses up the projected savings and still leaves the legacy.
    let affordable: number | null = null;
    let earliest: number | null = null;
    if (mine) {
      const room = Math.max(0, mine.balance - grow(legacy, r2, -span));
      const late = cost(rest) * grow(1, r2, -wait);
      const early = cost(wait);
      // Total cost = early·S + late·max(0, S − income).
      affordable =
        early > 0 && room <= early * income
          ? room / early
          : (room + late * income) / (early + late);
      for (let at = Math.max(i.age + 1, i.endAge - 80); at < i.endAge && at - i.age <= 70; at++) {
        const n = at - i.age;
        const have = grow(i.saved, r1, n) + i.saving! * sinking(growth(r1 / 100, 1 / 12), n * 12);
        const want = Math.max(targetAt(at), i.method === 'rate' ? lasting(at) : 0);
        if (have >= want * (1 - 1e-9)) {
          earliest = at;
          break;
        }
      }
    }

    const extra = i.saving === null ? null : Math.max(0, clean(needed - i.saving, needed));
    const runsOut = shown.months < span * 12 ? i.retireAge + shown.months / 12 : null;
    let status: string;
    if (target === 0) status = 'Other income covers all of your spending.';
    else if (needed === 0) status = 'What you have saved already grows to the target.';
    else if (extra === null)
      status = `Save this each month for ${years} ${years === 1 ? 'year' : 'years'}.`;
    else if (extra === 0) status = 'On track at your current pace.';
    else status = `Behind by ${text(extra)} a month.`;
    if (i.method === 'rate' && runsOut !== null && planEnd.months < span * 12) {
      // The withdrawal-rate target itself falls short of the end of the plan.
      const enough = Math.ceil(deposit(i.saved, lasting(i.retireAge), r1, years));
      const fix = `Saving ${text(enough)} a month would last to ${i.endAge}.`;
      const out = Math.round(runsOut * 10) / 10;
      if (extra === null) status = `With these returns the target runs out at ${out}. ${fix}`;
      else if (extra === 0)
        status = `You reach the target, but with these returns savings run out at ${out}. ${fix}`;
      else status += ` Even the target runs out before ${i.endAge}. ${fix}`;
    }

    const first = wait > 0 ? i.spending : net;
    const ages = [-4, -2, 0, 2, 4]
      .map((d) => i.retireAge + d)
      .filter((a) => a > i.age && a < i.endAge && a - i.age <= 70 && i.endAge - a <= 80);
    const grid = [];
    for (const d of [-2, -1, 0, 1, 2]) {
      const nominal = i.before + d;
      const r = real(nominal, i.inflation);
      for (const a of ages)
        grid.push({
          returns: label(nominal),
          retire: `Age ${a}`,
          needed: deposit(i.saved, targetAt(a), r, a - i.age),
        });
    }

    return {
      needed,
      status,
      target,
      projected: mine ? mine.balance : null,
      extra,
      withdrawal: first,
      affordable,
      runsOut,
      remaining: shown.left,
      firstRate: start >= 1 ? ((first * 12) / start) * 100 : null,
      earliest,
      future: grow(target, i.inflation, years),
      path,
      grid,
    };
  },
  checks: {
    'The needed pace reaches the target': (o, i) => {
      const at = o.path[i.retireAge - i.age].plan;
      return at >= o.target * (1 - 1e-8) - 1e-6 && (o.needed === 0 || near(at, o.target));
    },
    'The needed pace lasts the whole plan': (o, i) =>
      i.method !== 'lasts' ||
      o.path[o.path.length - 1].plan >= i.legacy * (1 - 1e-6) - 1e-6 * Math.max(1, o.target),
    'One row per year': (o, i) => o.path.length === i.endAge - i.age + 1,
  },
  probes: [
    { age: 16, retireAge: 40, endAge: 120, income: 2000, incomeFrom: 67, saving: 100 },
    { age: 20, retireAge: 90, endAge: 120, saving: 100, before: 3 },
  ],
  examples: [
    {
      title: 'Mid-career saver with a later pension',
      inputs: {
        age: 38,
        retireAge: 65,
        saved: 110000,
        saving: 800,
        spending: 6000,
        income: 2400,
        incomeFrom: 67,
      },
      outputs: {
        needed: 1030.0434,
        target: 979873.2356,
        projected: 839407.1731,
        extra: 230.0434,
        withdrawal: 6000,
        affordable: 5452.4824,
        runsOut: 88.75,
        remaining: 0,
        firstRate: 8.5775,
        earliest: 67,
        future: 1908597.1063,
      },
      tolerance: 0.01,
    },
    {
      title: 'Early retirement at a 3.5% withdrawal rate',
      inputs: {
        age: 30,
        retireAge: 50,
        saved: 200000,
        spending: 4000,
        method: 'rate',
        withdrawalRate: 3.5,
      },
      outputs: {
        needed: 2368.6596,
        target: 1371428.5714,
        remaining: 152848.5979,
        firstRate: 3.5,
        projected: null,
      },
      tolerance: 0.01,
    },
    {
      title: 'No growth and no inflation',
      inputs: {
        age: 55,
        retireAge: 65,
        endAge: 85,
        saved: 40000,
        spending: 1000,
        before: 0,
        after: 0,
        inflation: 0,
      },
      outputs: { needed: 1666.6667, target: 240000, remaining: 0, runsOut: null },
      tolerance: 0.01,
    },
    {
      title: 'Leaving an inheritance',
      inputs: {
        age: 45,
        retireAge: 62,
        endAge: 92,
        saved: 300000,
        saving: 1500,
        spending: 5000,
        income: 2000,
        legacy: 250000,
        currency: 'GBP',
      },
      outputs: {
        needed: 894.0898,
        target: 890984.7426,
        projected: 1072737.788,
        affordable: 5708.4487,
        remaining: 624493.8646,
        earliest: 60,
      },
      tolerance: 0.01,
    },
    {
      title: '4% rule with a bridge to benefits',
      inputs: {
        age: 40,
        retireAge: 60,
        saved: 250000,
        saving: 2000,
        spending: 5000,
        income: 2000,
        incomeFrom: 67,
        method: 'rate',
      },
      outputs: {
        needed: 1223.3258,
        target: 1054750.1288,
        projected: 1349567.1991,
        affordable: 6206.9216,
        earliest: 57,
      },
      tolerance: 0.01,
    },
    {
      title: 'Pension covers all spending',
      inputs: { age: 50, retireAge: 60, saved: 100000, spending: 3000, income: 3500 },
      outputs: { needed: 0, target: 0, remaining: 357181.7837 },
      tolerance: 0.01,
    },
    {
      title: '4% target that runs out before 95',
      inputs: {
        age: 40,
        retireAge: 50,
        spending: 4000,
        saved: 500000,
        saving: 3000,
        method: 'rate',
      },
      outputs: {
        needed: 2884.5319,
        target: 1200000,
        runsOut: 89.0833,
        affordable: 3689.423,
        earliest: 51,
        status:
          'You reach the target, but with these returns savings run out at 89.1. Saving $3,685 a month would last to 95.',
      },
      tolerance: 0.01,
    },
  ],
  refusals: [
    {
      inputs: { age: 60, retireAge: 55, saved: 0, spending: 3000 },
      message: 'after your current age',
    },
    {
      inputs: { age: 60, retireAge: 70, endAge: 70, saved: 0, spending: 3000 },
      message: 'end after you retire',
    },
  ],
});
