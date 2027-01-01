import { defineFormula, f } from 'formulast';
import { LEVERAGE, need } from '../_shared/valuation-risk';

const futures = { market: 'futures' };
const forex = { market: 'forex' };
const fx = (label: string, more: { help?: string; unit?: string; min?: number } = {}) => ({
  market: { forex: { label, ...more } },
});
const amount = (label: string, forexLabel?: string, help?: string) =>
  f.number({ label, help, follows: forexLabel ? fx(forexLabel) : undefined });

export default defineFormula({
  title: 'Futures and forex profit',
  summary:
    'Works out the value of one tick or pip and the profit or loss on a futures or currency position.',
  about:
    'Profit on a futures or forex trade is the price change times the size of the position, reversed for a short. Any currency works: results are in your account currency. For futures, take the multiplier and tick size from the exchange’s contract specification. For forex, profit arises in the quote currency, the second one in the pair. A pip is usually 0.0001, or 0.01 for pairs quoted in yen, and a standard lot is 100,000 units. If your account is held in another currency, give the exchange rate. When the account is in the base currency, as with USD/JPY in a dollar account, the exit price converts the result. Overnight financing is left out unless you add it to costs.',
  tags: [
    'futures profit',
    'forex profit',
    'pip value',
    'tick value',
    'pips',
    'lot size',
    'forex',
    'futures',
    'pnl',
    'how much is a pip worth',
  ],
  equation:
    'units = contracts × multiplier, or lots × lot size\ntick or pip value = tick or pip size × units × exchange rate\nmove = (exit − entry) × (1 long, −1 short)\ngross profit = move × units × exchange rate\nnet profit = gross profit − costs\nexchange rate = 1 ÷ exit price when the account holds the base currency',
  sources: [
    {
      title: 'CME Group, Calculating Futures Contract Profit or Loss',
      url: 'https://www.cmegroup.com/education/courses/introduction-to-futures/calculating-futures-contract-profit-or-loss',
    },
    {
      title: 'IG, What is a Pip?',
      url: 'https://www.ig.com/en/glossary-trading-terms/pip-definition',
    },
  ],
  caution: LEVERAGE,
  inputs: {
    market: f.choice({
      label: 'Market',
      default: 'futures',
      options: { futures: 'Futures', forex: 'Forex' },
    }),
    side: f.choice({
      label: 'Direction',
      default: 'long',
      options: { long: 'Long (buy)', short: 'Short (sell)' },
    }),
    entry: f.optional(f.number({ label: 'Entry price', min: -1e9, max: 1e9, when: futures })),
    exit: f.optional(
      f.number({ label: 'Exit or current price', min: -1e9, max: 1e9, when: futures }),
    ),
    entryRate: f.optional(
      f.number({ label: 'Entry exchange rate', min: 1e-8, max: 1e9, when: forex }),
    ),
    exitRate: f.optional(
      f.number({ label: 'Exit or current exchange rate', min: 1e-8, max: 1e9, when: forex }),
    ),
    contracts: f.optional(f.integer({ label: 'Contracts', min: 1, max: 1e6, when: futures })),
    multiplier: f.optional(
      f.number({
        label: 'Contract multiplier',
        min: 1e-6,
        max: 1e9,
        when: futures,
        help: 'Value of a 1.00 move in price for one contract, such as 50 for E-mini S&P 500 or 1,000 for crude oil.',
      }),
    ),
    tick: f.optional(
      f.number({
        label: 'Tick size',
        min: 1e-8,
        max: 1e6,
        when: futures,
        help: 'Smallest price step, such as 0.25 for E-mini S&P 500.',
      }),
    ),
    lots: f.optional(
      f.number({
        label: 'Lots',
        unit: 'lots',
        min: 0.001,
        max: 1e5,
        when: forex,
        help: '0.1 is a mini lot and 0.01 a micro lot.',
      }),
    ),
    pip: f.number({
      label: 'Pip size',
      min: 1e-8,
      max: 1000,
      default: 0.0001,
      when: forex,
      help: '0.0001 for most pairs, 0.01 for pairs quoted in yen.',
    }),
    lotSize: f.number({
      label: 'Units per lot',
      min: 1,
      max: 1e9,
      default: 100000,
      advanced: true,
      when: forex,
    }),
    inBase: f.boolean({
      label: 'Account is in the base currency',
      default: false,
      when: forex,
      help: 'For example, trading USD/JPY from a US dollar account.',
    }),
    rate: f.number({
      label: 'Exchange rate to account currency',
      min: 1e-8,
      max: 1e8,
      default: 1,
      when: { inBase: false },
      help: 'Account currency per 1 unit of the currency the contract is priced in. Keep 1 if they match.',
      follows: fx('Exchange rate to account currency', {
        help: 'Account currency per 1 unit of the quote currency. Keep 1 if they match.',
      }),
    }),
    cost: f.number({
      label: 'Costs per contract',
      min: 0,
      max: 1e9,
      default: 0,
      help: 'Round-trip commission and fees in your account currency.',
      follows: fx('Costs per lot'),
    }),
  },
  outputs: {
    profit: amount('Net profit or loss', undefined, 'In your account currency.'),
    gross: amount('Profit or loss before costs'),
    costs: amount('Total costs'),
    ticks: f.number({
      label: 'Move in your favor',
      unit: 'ticks',
      decimals: 2,
      follows: fx('Move in your favor', { unit: 'pips' }),
    }),
    tickValue: amount('Value of one tick per contract', 'Value of one pip per lot'),
    positionTick: amount('Value of one tick on the position', 'Value of one pip on the position'),
    notional: amount('Position value at entry'),
  },
  compute: (i) => {
    const isFx = i.market === 'forex';
    const count = isFx
      ? need(i.lots, 'lots', 'the number of lots')
      : need(i.contracts, 'contracts', 'the number of contracts');
    const size = isFx ? i.lotSize : need(i.multiplier, 'multiplier', 'the contract multiplier');
    const step = isFx ? i.pip : need(i.tick, 'tick', 'the tick size');
    const entry = isFx
      ? need(i.entryRate, 'entryRate', 'the entry exchange rate')
      : need(i.entry, 'entry', 'the entry price');
    const exit = isFx
      ? need(i.exitRate, 'exitRate', 'the exit exchange rate')
      : need(i.exit, 'exit', 'the exit price');
    const rate = i.inBase ? 1 / exit : i.rate;
    const move = (exit - entry) * (i.side === 'long' ? 1 : -1);
    const gross = move * size * count * rate;
    const costs = i.cost * count;
    const tickValue = step * size * rate;
    return {
      profit: gross - costs,
      gross,
      costs,
      ticks: move / step,
      tickValue,
      positionTick: tickValue * count,
      notional: entry * size * count * (i.inBase ? 1 / entry : i.rate),
    };
  },
  examples: [
    {
      title: 'Three E-mini S&P 500 contracts',
      inputs: { entry: 6000, exit: 6012.5, contracts: 3, multiplier: 50, tick: 0.25, cost: 4.5 },
      outputs: {
        profit: 1861.5,
        gross: 1875,
        costs: 13.5,
        ticks: 50,
        tickValue: 12.5,
        positionTick: 37.5,
        notional: 900000,
      },
    },
    {
      title: 'CME crude oil example',
      inputs: { entry: 53.6, exit: 54, contracts: 1, multiplier: 1000, tick: 0.01 },
      outputs: { profit: 400, ticks: 40, tickValue: 10 },
    },
    {
      title: 'Short DAX futures in a dollar account',
      inputs: {
        side: 'short',
        entry: 20000,
        exit: 20150,
        contracts: 2,
        multiplier: 25,
        tick: 1,
        rate: 1.08,
      },
      outputs: { profit: -8100, ticks: -150, tickValue: 27, positionTick: 54, notional: 1080000 },
    },
    {
      title: 'Half a lot of EUR/USD',
      inputs: { market: 'forex', entryRate: 1.085, exitRate: 1.0912, lots: 0.5 },
      outputs: { profit: 310, ticks: 62, tickValue: 10, positionTick: 5, notional: 54250 },
    },
    {
      title: 'USD/JPY from a dollar account',
      inputs: {
        market: 'forex',
        side: 'short',
        entryRate: 150.2,
        exitRate: 151,
        lots: 1,
        pip: 0.01,
        inBase: true,
      },
      outputs: { profit: -529.8013245, ticks: -80, tickValue: 6.622516556, notional: 100000 },
    },
    {
      title: 'EUR/GBP from a dollar account',
      inputs: {
        market: 'forex',
        side: 'short',
        entryRate: 0.86,
        exitRate: 0.856,
        lots: 2,
        rate: 1.27,
        cost: 7,
      },
      outputs: {
        profit: 1002,
        gross: 1016,
        costs: 14,
        ticks: 40,
        tickValue: 12.7,
        positionTick: 25.4,
        notional: 218440,
      },
    },
  ],
  refusals: [
    { inputs: { entry: 100, exit: 101, contracts: 1, tick: 0.5 }, message: 'multiplier' },
    { inputs: { market: 'forex', entryRate: 1.1, exitRate: 1.2 }, message: 'lots' },
  ],
});
