import { check, defineFormula, f, formatValue, solve } from 'formulast';
import { BLACK_SCHOLES, bsm, cdf, HULL, optionInputs, pdf } from '../_shared/options';
import { dollars, ESTIMATE, figure, percent } from '../_shared/valuation-risk';

const { volatility: _unused, spot, strike, days, rate, dividend } = optionInputs();
const LOW = 0.01;
const HIGH = 1000;
const show = (x: number) => formatValue({ kind: 'number', label: '', format: 'money' }, x);

export default defineFormula({
  title: 'Implied volatility',
  summary:
    'Finds the volatility implied by an option’s market price and the move that implies by expiry.',
  about:
    'Implied volatility is the annual volatility at which the Black–Scholes–Merton model reproduces the price an option trades for. Use the midpoint of the bid and ask, per share. The expected move is one standard deviation over the time left, the underlying price times volatility times the square root of time in years, which spans roughly two thirds of outcomes under the model. The daily move assumes 252 trading days. Prices far in or out of the money carry little information about volatility, and American options with early exercise value can read high. Time counts calendar days over 365.',
  tags: [
    'iv',
    'implied vol',
    'expected move',
    'options',
    'black scholes',
    'volatility',
    'option pricing',
    'derivatives',
    'how much will the stock move',
  ],
  equation:
    'σ solves Black–Scholes–Merton price(σ) = market price\nexpected move = S × σ × √(days ÷ 365)\ndaily move = S × σ ÷ √252',
  sources: [
    HULL,
    BLACK_SCHOLES,
    {
      title: 'Options Industry Council, Volatility & the Greeks',
      url: 'https://www.optionseducation.org/advancedconcepts/volatility-the-greeks',
    },
  ],
  caution: ESTIMATE,
  inputs: {
    type: f.choice({
      label: 'Option type',
      default: 'call',
      options: { call: 'Call', put: 'Put' },
    }),
    price: f.money({
      label: 'Option price per share',
      min: 0.0001,
      max: 1e7,
      help: 'The quoted premium. Divide a 100-share contract price by 100.',
    }),
    spot,
    strike,
    days,
    rate,
    dividend,
  },
  outputs: {
    volatility: percent('Implied volatility per year'),
    move: dollars('Expected move by expiry', 'One standard deviation, up or down.'),
    movePct: percent('Expected move as a share of price'),
    low: dollars('Lower end of the range', 'Stops at zero when the move exceeds the price.'),
    high: dollars('Upper end of the range'),
    daily: dollars('Expected move in one trading day'),
    delta: figure('Delta', 4),
    vega: f.money({ label: 'Vega per volatility point', decimals: 4 }),
  },
  compute: (i) => {
    const call = i.type === 'call';
    const at = (volatility: number) => bsm({ ...i, volatility });
    const value = (volatility: number) => at(volatility)[i.type];
    const { S, K, dq, dr } = at(20);
    const floor = Math.max(0, call ? S * dq - K * dr : K * dr - S * dq);
    const cap = call ? S * dq : K * dr;
    const scale = Math.max(S * dq, K * dr);
    check(
      i.price > floor + 1e-9 * scale,
      floor > 0
        ? `The price must be above ${show(floor)}, the least this option is worth in the model. Check the price, rates, and dividend yield.`
        : 'The price is too small to imply a volatility.',
      'price',
    );
    check(
      i.price < cap,
      `The price must be below ${show(cap)}, the most this option can be worth. Enter the price per share.`,
      'price',
    );
    const volatility = solve((v) => value(v) - i.price, LOW, HIGH);
    check(
      volatility !== null,
      'That price implies a volatility outside 0.01% to 1,000%. Check the inputs.',
      'price',
    );
    const o = at(volatility);
    const vega = (S * dq * pdf(o.d1) * Math.sqrt(o.T)) / 100;
    check(
      vega > 1e-10 * scale,
      'This option’s price barely responds to volatility, so none can be pinned down. Try a strike nearer the underlying price.',
      'strike',
    );
    const move = S * o.root;
    return {
      volatility,
      move,
      movePct: o.root * 100,
      low: Math.max(0, S - move),
      high: S + move,
      daily: (S * o.v) / Math.sqrt(252),
      delta: dq * (call ? cdf(o.d1) : -cdf(-o.d1)),
      vega,
    };
  },
  examples: [
    {
      title: 'Six-week call',
      inputs: { type: 'call', price: 4.2, spot: 150, strike: 155, days: 45, rate: 4 },
      outputs: {
        volatility: 28.57257168,
        move: 15.04874956,
        movePct: 10.0324997,
        low: 134.9512504,
        high: 165.0487496,
        daily: 2.69985425,
        delta: 0.4100104066,
        vega: 0.2047484504,
      },
      tolerance: 1e-6,
    },
    {
      title: 'Hull’s textbook example',
      inputs: { type: 'call', price: 1.875, spot: 21, strike: 20, days: 91.25, rate: 10 },
      outputs: { volatility: 23.5 },
      tolerance: 0.06,
    },
    {
      title: 'Put on a dividend payer',
      inputs: {
        type: 'put',
        price: 5.5,
        spot: 80,
        strike: 75,
        days: 180,
        rate: 4.5,
        dividend: 2.5,
      },
      outputs: {
        volatility: 37.68440734,
        move: 21.17100608,
        movePct: 26.4637576,
        low: 58.82899392,
        high: 101.1710061,
        daily: 1.899115622,
        delta: -0.335471864,
        vega: 0.2032421283,
      },
      tolerance: 1e-6,
    },
    {
      title: 'One-week long shot',
      inputs: { type: 'call', price: 0.35, spot: 30, strike: 45, days: 7, rate: 4 },
      outputs: {
        volatility: 203.7874764,
        move: 8.466449723,
        movePct: 28.22149908,
        low: 21.53355028,
        high: 38.46644972,
        delta: 0.09802308558,
      },
      tolerance: 1e-6,
    },
  ],
  refusals: [
    {
      inputs: { price: 5, spot: 100, strike: 80, days: 30, rate: 4 },
      message: 'must be above',
    },
    {
      inputs: { price: 120, spot: 100, strike: 100, days: 30, rate: 4 },
      message: 'must be below',
    },
    {
      inputs: { price: 40, spot: 100, strike: 100, days: 1, rate: 4 },
      message: 'outside',
    },
  ],
});
