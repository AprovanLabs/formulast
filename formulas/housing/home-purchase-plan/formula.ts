import { check, compose, defineFormula, f } from 'formulast';
import { clean, currencyInput, inCurrency } from 'formulast/lib/money';
import { amount, money, near, pct, rate, say } from '../_shared/w3-money-fields';
import affordability from '../home-affordability/formula';
import closing from '../home-closing-costs/formula';
import mortgage from '../mortgage-payment/formula';

/** The largest amount the composed formulas accept. */
const TOP = 1e10;
/** Fixed number of steps in the search for the highest price. */
const STEPS = 80;
/** The usual smallest down payment on a US mortgage, in points. */
const USUAL_DOWN = 3;

const whole = (label: string, help?: string) => money(label, { decimals: 0, help });
const testing = { goal: 'test' };

/** Closing costs as a straight-line model: fixed + perPrice·P + perLoan·L + escrow·(tax + insurance). */
interface Costs {
  fixed: number;
  perPrice: number;
  perLoan: number;
  escrow: number;
  tax: number;
  insurance: number;
  credits: number;
}

const net = (c: Costs, total: number) => Math.max(0, total - c.credits);

/** Net closing costs of a cash purchase at price p. */
const cashCost = (c: Costs, p: number) => net(c, c.fixed + c.perPrice * p);

/** Closing costs before credits of a financed purchase at price p with nothing down. */
const financed = (c: Costs, p: number) =>
  c.fixed + (c.perPrice + c.perLoan) * p + c.escrow * (c.tax * p + c.insurance);

/** The largest down payment on a financed purchase at price p that `cash` covers with costs. */
function downOnLoan(c: Costs, cash: number, p: number): number {
  const c0 = financed(c, p);
  let d = (cash + c.credits - c0) / (1 - c.perLoan);
  if (c0 - c.perLoan * d < c.credits) d = cash;
  return Math.min(p, Math.max(0, d));
}

/** The largest down payment at price p that `cash` covers along with closing costs. */
const downFor = (c: Costs, cash: number, p: number) =>
  p + cashCost(c, p) <= cash * (1 + 1e-12) ? p : downOnLoan(c, cash, p);

/** The price at which closing costs alone use up `cash`. */
function drained(c: Costs, cash: number): number {
  const slope = c.perPrice + c.perLoan + c.escrow * c.tax;
  if (slope <= 0) return Infinity;
  return Math.max(0, (cash + c.credits - financed(c, 0)) / slope);
}

/** Highest price at which `gap(p) >= 0`, given gap(lo) >= 0 > gap(hi). */
function highest(gap: (p: number) => number, lo: number, hi: number): number {
  let [a, b] = [lo, hi];
  let [ga, gb] = [gap(a), gap(b)];
  for (let i = 0; i < STEPS && b - a > 1e-13 * b; i++) {
    // Secant steps, with a halving now and then so kinks can't stall the search.
    let m = i % 4 === 3 ? (a + b) / 2 : a + ((b - a) * ga) / (ga - gb);
    if (!(m > a && m < b)) m = (a + b) / 2;
    const g = gap(m);
    if (g >= 0) [a, ga] = [m, g];
    else [b, gb] = [m, g];
  }
  return a;
}

export default defineFormula({
  title: 'Home purchase plan',
  summary:
    'Finds the home price your income and savings support once closing costs, taxes, and insurance are paid.',
  about:
    'Use this before house hunting, or to test one listing. Your savings, less any reserve you keep back, must cover both the down payment and the closing costs, so the plan solves for the two together. The monthly budget is the lower of two lender caps: housing costs as a share of gross income, and all debt payments together. It covers principal, interest, property tax, insurance, dues, and mortgage insurance below 20% down. Closing costs include a year of insurance, an escrow deposit, and prepaid interest. Credits offset closing costs only. The 3% minimum down payment follows the usual US floor; raise it if your lender asks for more. The result is a ceiling for a fixed-rate loan and leaves out upkeep, moving, and income tax.',
  tags: [
    'home buying',
    'first time home buyer',
    'affordability',
    'closing costs',
    'mortgage',
    'down payment',
    'cash to close',
    'can i afford this house',
    'how much house can i buy',
    'house budget',
  ],
  equation:
    'budget = min(income × housing cap, income × total cap − debts)\ndown payment = cash − reserve − (closing costs − credits)\nhighest price = largest P with down payment(P) + loan the budget supports ≥ P\nmonthly cost = principal and interest + (tax + insurance) ÷ 12 + dues + mortgage insurance',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, Determine your down payment',
      url: 'https://www.consumerfinance.gov/owning-a-home/prepare/determine-your-down-payment/',
    },
    {
      title: 'Fannie Mae Selling Guide B2-1.3-01, Purchase Transactions (loan-to-value up to 97%)',
      url: 'https://selling-guide.fanniemae.com/sel/b2-1.3-01/purchase-transactions',
    },
    {
      title: 'Consumer Financial Protection Bureau, What is a debt-to-income ratio?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/',
    },
    {
      title: 'Consumer Financial Protection Bureau, Closing Disclosure explainer',
      url: 'https://www.consumerfinance.gov/owning-a-home/closing-disclosure/',
    },
    {
      title:
        'Consumer Financial Protection Bureau, When can I remove private mortgage insurance (PMI) from my loan?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/when-can-i-remove-private-mortgage-insurance-pmi-from-my-loan-en-202/',
    },
  ],
  caution:
    'An estimate for planning, not a loan offer or financial advice. Lenders set their own limits and fees.',
  steps: [
    {
      title: 'Budget',
      help: 'Choose a question, then give what you earn and owe.',
      inputs: ['goal', 'price', 'share', 'income', 'debts', 'frontEnd', 'backEnd', 'currency'],
      outputs: ['budget'],
    },
    {
      title: 'Savings',
      inputs: ['cash', 'reserve', 'rate', 'years', 'minDown', 'pmiRate'],
      outputs: ['down', 'loan'],
    },
    {
      title: 'Costs',
      help: 'What the home costs to own each month.',
      inputs: ['taxRate', 'insurance', 'hoa'],
      outputs: ['homePrice', 'monthly'],
    },
    {
      title: 'Closing',
      help: 'Replace these with figures from a loan estimate when you have one.',
      inputs: ['origination', 'titleFees', 'transfer', 'credits', 'other', 'days', 'escrow'],
      outputs: ['closingCosts', 'cashNeeded'],
    },
  ],
  inputs: {
    income: amount('Gross annual income', { min: 1, help: 'Household income before tax.' }),
    debts: amount('Monthly debt payments', {
      default: 0,
      max: 1e8,
      help: 'Car, student, and card minimums.',
    }),
    frontEnd: rate('Cap on housing costs', {
      min: 5,
      max: 80,
      step: 1,
      default: 28,
      advanced: true,
      help: 'Share of gross income. 28% is the classic guideline.',
    }),
    backEnd: rate('Cap on all debt payments', {
      min: 5,
      max: 80,
      step: 1,
      default: 36,
      advanced: true,
      help: 'Many lenders allow 43% or more.',
    }),
    currency: currencyInput(),
    cash: amount('Savings available', { help: 'For the down payment and closing costs together.' }),
    reserve: amount('Keep in reserve', {
      default: 0,
      help: 'Savings to leave untouched after closing.',
    }),
    rate: rate('Mortgage rate', { max: 30, step: 0.125 }),
    years: f.integer({ label: 'Loan term', unit: 'years', min: 1, max: 40, default: 30 }),
    minDown: rate('Smallest down payment allowed', {
      max: 100,
      step: 0.5,
      default: USUAL_DOWN,
      help: 'Share of the price. Most US loans need 3% or more.',
    }),
    pmiRate: rate('Mortgage insurance per year', {
      max: 5,
      step: 0.05,
      default: 0.5,
      advanced: true,
      help: 'Share of the loan, charged with less than 20% down.',
    }),
    goal: f.choice({
      label: 'What to work out',
      options: { most: 'The most I can afford', test: 'Whether one home fits' },
      default: 'most',
    }),
    price: amount('Price of the home', { min: 1000, when: testing }),
    share: f.optional(
      rate('Down payment', {
        step: 1,
        when: testing,
        help: 'Share of the price. Leave blank to use all available savings.',
      }),
    ),
    taxRate: rate('Property tax per year', {
      max: 10,
      step: 0.1,
      default: 1.1,
      help: 'Share of the home price.',
    }),
    insurance: amount('Home insurance per year', { max: 1e8, default: 1800 }),
    hoa: amount('HOA or condo dues per month', { max: 1e7, default: 0 }),
    origination: rate('Lender fees and points', {
      max: 10,
      step: 0.125,
      default: 1,
      help: 'Share of the loan.',
    }),
    titleFees: amount('Title, settlement, and appraisal', { max: 1e8, default: 3000 }),
    transfer: rate('Transfer tax paid by buyer', {
      max: 20,
      step: 0.1,
      default: 0,
      help: 'Share of the price.',
    }),
    credits: amount('Seller and lender credits', {
      max: 1e8,
      default: 0,
      help: 'Offsets closing costs, up to their total.',
    }),
    other: amount('Other fees', {
      max: 1e8,
      default: 0,
      advanced: true,
      help: 'Inspection, recording, and similar.',
    }),
    days: f.integer({
      label: 'Days of prepaid interest',
      unit: 'days',
      min: 0,
      max: 31,
      default: 15,
      advanced: true,
    }),
    escrow: f.integer({
      label: 'Escrow deposit',
      unit: 'months',
      min: 0,
      max: 14,
      default: 3,
      advanced: true,
    }),
  },
  outputs: {
    homePrice: f.money({
      label: 'Highest home price',
      decimals: 0,
      follows: { ...inCurrency(), goal: { test: { label: 'Home price' } } },
    }),
    monthly: whole('Monthly housing cost'),
    verdict: f.text({ label: 'What this means' }),
    down: whole('Down payment'),
    downShare: pct('Down payment share'),
    closingCosts: whole('Closing costs and prepaids'),
    cashNeeded: whole('Cash needed in total', 'Down payment plus closing costs, less credits.'),
    cashLeft: whole('Savings left after closing', 'Below zero means you are short.'),
    loan: whole('Loan amount'),
    dti: pct('Debt-to-income ratio'),
    budget: whole('Monthly housing budget'),
    ceiling: f.optional(whole('Most you can afford', 'Using all available savings.')),
    interest: whole('Interest over the loan'),
    funds: f.table({
      label: 'Where your savings go',
      columns: {
        item: f.text({ label: 'Item' }),
        change: whole('Amount'),
        total: f.boolean({ label: 'Total' }),
      },
    }),
    parts: f.table({
      label: 'Monthly cost breakdown',
      columns: {
        item: f.text({ label: 'Item' }),
        cost: money('Per month'),
      },
    }),
    curve: f.hidden(
      f.table({
        label: 'Monthly cost by price',
        columns: { at: whole('Home price'), cost: whole('Monthly cost') },
      }),
    ),
  },
  headline: { goal: { test: 'monthly' } },
  chart: [
    {
      type: 'waterfall',
      table: 'funds',
      title: 'Where your savings go',
      x: 'item',
      y: 'change',
      total: 'total',
    },
    {
      type: 'treemap',
      table: 'parts',
      title: 'What the monthly cost covers',
      label: 'item',
      value: 'cost',
    },
    {
      type: 'line',
      table: 'curve',
      title: 'Monthly cost at other prices',
      x: 'at',
      y: ['cost'],
      lines: [
        { y: 'budget', label: 'Budget' },
        { x: 'homePrice', label: 'This home' },
      ],
      when: { goal: 'most' },
    },
    {
      type: 'line',
      table: 'curve',
      title: 'Monthly cost at other prices (drag to try one)',
      x: 'at',
      y: ['cost'],
      lines: [{ y: 'budget', label: 'Budget' }],
      handles: [{ x: 'price', label: 'Home price' }],
      when: testing,
    },
  ],
  compute: (i) => {
    check(i.reserve <= i.cash, 'The reserve cannot exceed your savings.', 'reserve');
    const cash = i.cash - i.reserve;
    const tax = i.taxRate / 100;
    const least = i.minDown / 100;
    const floorShare = Math.round(i.minDown * 100) / 100;
    const gross = i.income / 12;
    const text = (v: number) => say(v, i.currency);

    const afford = (down: number) =>
      compose(
        affordability,
        {
          income: i.income,
          debts: i.debts,
          down,
          rate: i.rate,
          years: i.years,
          taxRate: i.taxRate,
          insurance: i.insurance,
          hoa: i.hoa,
          frontEnd: i.frontEnd,
          backEnd: i.backEnd,
          pmiRate: i.pmiRate,
        },
        { income: 'income', debts: i.debts > 0 ? 'debts' : 'income', '*': 'income' },
      );
    const fees = {
      origination: i.origination,
      title: i.titleFees,
      transfer: i.transfer,
      insurance: i.insurance,
      earnest: 0,
      rate: i.rate,
      days: i.days,
      escrow: i.escrow,
      other: i.other,
    };
    const settle = (price: number, down: number) => {
      const at = { ...fees, price, down, tax: price * tax, credits: 0 };
      const r = compose(closing, at, 'titleFees');
      const credit = Math.min(i.credits, r.total);
      return { ...r, credit, cash: r.cash - credit };
    };
    const pay = (price: number, down: number) =>
      down < price
        ? compose(
            mortgage,
            {
              price,
              down,
              rate: i.rate,
              years: i.years,
              tax: price * tax,
              insurance: i.insurance,
              hoa: i.hoa,
              pmiRate: i.pmiRate,
              pmiDrop: 78,
            },
            'rate',
          )
        : {
            total: (price * tax + i.insurance) / 12 + i.hoa,
            principalInterest: 0,
            taxMonthly: (price * tax) / 12,
            insuranceMonthly: i.insurance / 12,
            hoaMonthly: i.hoa,
            pmi: 0,
            loan: 0,
            interest: 0,
          };

    const start = afford(0);

    // Read the shape of closing costs off the closing cost formula.
    const none = {
      price: 1e6,
      down: 5e5,
      origination: 0,
      title: 0,
      transfer: 0,
      tax: 0,
      insurance: 0,
      credits: 0,
      earnest: 0,
      rate: 0,
      days: 0,
      escrow: 0,
      other: 0,
    };
    const probe = (o: Partial<typeof none>) => compose(closing, { ...none, ...o }).total;
    const model: Costs = {
      fixed: probe({ title: i.titleFees, other: i.other, insurance: i.insurance }),
      perPrice: probe({ transfer: i.transfer }) / 1e6,
      perLoan: probe({ origination: i.origination, rate: i.rate, days: i.days }) / 5e5,
      escrow: probe({ escrow: i.escrow, tax: 1200 }) / 1200,
      tax,
      insurance: i.insurance,
      credits: i.credits,
    };

    // The highest price bought outright.
    let outright = (cash + i.credits - model.fixed) / (1 + model.perPrice);
    if (model.fixed + model.perPrice * outright < i.credits) outright = cash;
    outright = Math.max(0, outright);

    const gap = (p: number) => {
      const d = downOnLoan(model, cash, p);
      const room = afford(d).price - p;
      return least > 0 ? Math.min(room, d / least - p) : room;
    };

    let ceiling = 0;
    let byCash = false;
    let whole = false;
    const reach = afford(cash).price;
    const bought = outright > 0 ? Math.min(outright, afford(outright).price) : 0;
    const end = drained(model, cash);
    // Just above the outright price, escrow makes costs jump.
    if (
      bought === outright &&
      least < 1 &&
      end > outright &&
      cash + 1e-9 >= net(model, financed(model, outright)) &&
      gap(outright) > 0
    ) {
      if (end < reach && gap(end) >= 0) {
        ceiling = end;
        byCash = true;
      } else {
        ceiling = highest(gap, outright, Math.min(end, Math.max(reach, outright) * 1.000001 + 1));
        byCash = least > 0 && downOnLoan(model, cash, ceiling) / least - ceiling < 1e-6 * ceiling;
      }
    } else {
      ceiling = bought;
      whole = bought > 0;
      byCash = bought === outright;
    }
    check(ceiling <= TOP, 'These figures give a price too large to plan for.', 'income');

    let price: number;
    let down: number;
    if (i.goal === 'most') {
      check(
        ceiling >= 1,
        'Your available savings do not cover the closing costs. Add savings or lower the fees.',
        'cash',
      );
      price = ceiling;
      down = whole ? price : downOnLoan(model, cash, price);
    } else {
      price = i.price;
      down = i.share === null ? downFor(model, cash, price) : (price * i.share) / 100;
    }
    if (price - down <= 1e-10 * price) down = price;
    else if (down <= 1e-10 * price) down = 0;

    const c = settle(price, down);
    const m = pay(price, down);
    const left = clean(i.cash - c.cash, i.cash);
    const spare = clean(start.budget - m.total, start.budget);
    const short = clean(c.cash - cash, Math.max(cash, c.cash));
    const limit = afford(down).limit.replace(/^The /, 'the ');

    let verdict: string;
    if (i.goal === 'most') {
      verdict = byCash
        ? down === price
          ? 'What your savings buy outright.'
          : down === 0
            ? 'Limited by your savings, which only cover closing costs.'
            : `Limited by your savings and the ${floorShare}% minimum down payment.`
        : down === price
          ? `Bought outright. Limited by ${limit}.`
          : `Limited by ${limit}, with closing costs set aside.`;
    } else {
      const issues: string[] = [];
      if (spare < -1e-6 * start.budget) issues.push(`${text(-spare)} a month over budget`);
      if (short > 1e-6 * Math.max(1, c.cash)) issues.push(`${text(short)} short on cash`);
      if (down < least * price * (1 - 1e-9))
        issues.push(`below the ${floorShare}% minimum down payment`);
      verdict = issues.length
        ? `Does not fit: ${issues.join(', ')}.`
        : spare > 0.5
          ? `Fits, with ${text(spare)} a month to spare.`
          : 'Fits, right at your budget.';
    }
    if (i.minDown < USUAL_DOWN - 1e-9)
      verdict +=
        down < (USUAL_DOWN / 100) * price * (1 - 1e-9)
          ? ` Few lenders accept less than ${USUAL_DOWN}% down, so this needs a special loan such as VA or USDA.`
          : ` A minimum below ${USUAL_DOWN}% assumes a special loan such as VA or USDA.`;

    const step = (item: string, change: number) => ({ item, change, total: false });
    const funds = [
      { item: 'Savings', change: i.cash, total: true },
      ...[
        step('Down', -down),
        step('Fees', -c.fees),
        step('Prepaids', -c.prepaids),
        step('Credits', c.credit),
      ].filter((r) => r.change !== 0),
      { item: 'Left', change: left, total: true },
    ];
    const parts = [
      { item: 'Principal and interest', cost: m.principalInterest },
      { item: 'Property tax', cost: m.taxMonthly },
      { item: 'Insurance', cost: m.insuranceMonthly },
      { item: 'Dues', cost: m.hoaMonthly },
      { item: 'Mortgage insurance', cost: m.pmi },
    ].filter((r) => r.cost > 0);

    // A fixed grid of round prices around this one, so the axis moves rarely while dragging.
    const steady = i.goal === 'test' && price <= ceiling * 1.25 && price >= ceiling * 0.4;
    const anchor = steady ? ceiling : price;
    const mag = 10 ** Math.floor(Math.log10(anchor / 10));
    const unit = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((u) => u >= anchor / 12)!;
    const last = Math.ceil((anchor * 1.25) / unit);
    const curve = [];
    for (let k = Math.max(1, Math.floor(last * 0.3)); k <= last; k++) {
      const at = k * unit;
      if (at > TOP) break;
      const d =
        i.goal === 'test' && i.share !== null ? (at * i.share) / 100 : downFor(model, cash, at);
      curve.push({ at, cost: pay(at, d).total });
    }

    return {
      homePrice: price,
      monthly: m.total,
      verdict,
      down,
      downShare: (down / price) * 100,
      closingCosts: c.total,
      cashNeeded: c.cash,
      cashLeft: left,
      loan: m.loan,
      dti: ((m.total + i.debts) / gross) * 100,
      budget: start.budget,
      ceiling: i.goal === 'test' ? ceiling : null,
      interest: m.interest,
      funds,
      parts,
      curve,
    };
  },
  checks: {
    'Loan and down payment make the price': (o) => near(o.loan + o.down, o.homePrice),
    'Parts add up to the monthly cost': (o) =>
      near(
        o.parts.reduce((t, p) => t + p.cost, 0),
        o.monthly,
      ),
    'The highest price stays within budget and savings': (o, i) =>
      i.goal !== 'most' ||
      (o.monthly <= o.budget * (1 + 1e-7) + 1e-6 &&
        o.cashNeeded <= i.cash - i.reserve + 1e-7 * Math.max(1, i.cash)) ||
      `monthly ${o.monthly} of ${o.budget}, cash ${o.cashNeeded}`,
    'The highest price meets the minimum down payment': (o, i) =>
      i.goal !== 'most' || o.downShare >= i.minDown - 1e-6,
  },
  probes: [
    { income: 1e9, cash: 1e9, rate: 30, years: 40, minDown: 3.5, credits: 1e6 },
    { income: 1e8, cash: 5e7, rate: 0, years: 40, transfer: 20, origination: 10, credits: 1e7 },
    { goal: 'test', price: 1e9, share: 99.9, years: 40 },
  ],
  examples: [
    {
      title: 'Household earning 130,000',
      inputs: { income: 130000, debts: 450, cash: 90000, reserve: 15000, rate: 6.5 },
      outputs: {
        homePrice: 432940.8615,
        monthly: 3033.3333,
        down: 63882.9945,
        closingCosts: 11117.0055,
        cashNeeded: 75000,
        cashLeft: 15000,
        loan: 369057.867,
        dti: 32.1538,
        interest: 470712.9686,
        ceiling: null,
      },
      tolerance: 0.01,
    },
    {
      title: 'Testing a listing with 15% down',
      inputs: {
        income: 130000,
        debts: 450,
        cash: 90000,
        reserve: 15000,
        rate: 6.5,
        goal: 'test',
        price: 380000,
        share: 15,
      },
      outputs: {
        monthly: 2674.4964,
        down: 57000,
        closingCosts: 10387.8082,
        cashNeeded: 67387.8082,
        cashLeft: 22612.1918,
        ceiling: 432940.8615,
        verdict: 'Fits, with $359 a month to spare.',
      },
      tolerance: 0.01,
    },
    {
      title: 'A listing over budget',
      inputs: {
        income: 130000,
        debts: 450,
        cash: 90000,
        reserve: 15000,
        rate: 6.5,
        goal: 'test',
        price: 520000,
      },
      outputs: {
        monthly: 3708.8465,
        down: 62523.205,
        dti: 38.3894,
        verdict: 'Does not fit: $676 a month over budget.',
      },
      tolerance: 0.01,
    },
    {
      title: 'Modest savings held to 3% down',
      inputs: { income: 150000, cash: 15000, rate: 6.5 },
      outputs: {
        homePrice: 216468.9781,
        monthly: 1763.1037,
        down: 6494.0693,
        closingCosts: 8505.9307,
        verdict: 'Limited by your savings and the 3% minimum down payment.',
      },
      tolerance: 0.01,
    },
    {
      title: 'Held back by a 10% minimum down payment',
      inputs: { income: 200000, cash: 25000, rate: 6, minDown: 10 },
      outputs: {
        homePrice: 173292.4667,
        monthly: 1308.9144,
        down: 17329.2467,
        verdict: 'Limited by your savings and the 10% minimum down payment.',
      },
      tolerance: 0.01,
    },
    {
      title: 'Other debts, transfer tax, and credits',
      inputs: {
        income: 72000,
        debts: 1000,
        cash: 120000,
        rate: 6,
        taxRate: 1.2,
        insurance: 1200,
        transfer: 1,
        credits: 4000,
        currency: 'EUR',
      },
      outputs: {
        homePrice: 249717.3073,
        down: 114568.9489,
        closingCosts: 9431.0511,
        cashNeeded: 120000,
        dti: 36,
      },
      tolerance: 0.01,
    },
    {
      title: 'No savings, fees, or interest',
      inputs: {
        income: 60000,
        cash: 0,
        minDown: 0,
        rate: 0,
        years: 10,
        taxRate: 0,
        insurance: 0,
        pmiRate: 0,
        origination: 0,
        titleFees: 0,
        escrow: 0,
        days: 0,
      },
      outputs: {
        homePrice: 168000,
        monthly: 1400,
        down: 0,
        verdict:
          'Limited by the cap on housing costs, with closing costs set aside. Few lenders accept less than 3% down, so this needs a special loan such as VA or USDA.',
      },
      tolerance: 0.01,
    },
    {
      title: 'Buying outright',
      inputs: {
        income: 150000,
        cash: 400000,
        rate: 6,
        goal: 'test',
        price: 300000,
        share: 100,
        titleFees: 1500,
        transfer: 0.5,
        insurance: 1200,
        other: 500,
      },
      outputs: { monthly: 375, closingCosts: 4700, cashNeeded: 304700, cashLeft: 95300, loan: 0 },
      tolerance: 0.01,
    },
  ],
  refusals: [
    { inputs: { income: 50000, debts: 2000, cash: 20000, rate: 6 }, message: 'whole budget' },
    { inputs: { income: 90000, cash: 2000, rate: 6 }, message: 'closing costs' },
    { inputs: { income: 90000, cash: 20000, reserve: 30000, rate: 6 }, message: 'reserve' },
  ],
});
