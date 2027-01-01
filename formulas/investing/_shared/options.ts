import { f } from 'formulast';

export const HULL = {
  title: 'John C. Hull, Options, Futures, and Other Derivatives (Black–Scholes–Merton model)',
};
export const BLACK_SCHOLES = {
  title: 'Black and Scholes, “The Pricing of Options and Corporate Liabilities” (1973)',
  url: 'https://doi.org/10.1086/260062',
};

export const pdf = (x: number) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);

/** Standard normal CDF, after G. West (2005), “Better approximations to cumulative normal functions”. */
export function cdf(x: number): number {
  const z = Math.abs(x);
  let c = 0;
  if (z <= 37) {
    const e = Math.exp((-z * z) / 2);
    if (z < 7.07106781186547) {
      let b = 3.52624965998911e-2 * z + 0.700383064443688;
      b = b * z + 6.37396220353165;
      b = b * z + 33.912866078383;
      b = b * z + 112.079291497871;
      b = b * z + 221.213596169931;
      b = b * z + 220.206867912376;
      let d = 8.83883476483184e-2 * z + 1.75566716318264;
      d = d * z + 16.064177579207;
      d = d * z + 86.7807322029461;
      d = d * z + 296.564248779674;
      d = d * z + 637.333633378831;
      d = d * z + 793.826512519948;
      d = d * z + 440.413735824752;
      c = (e * b) / d;
    } else {
      let b = z + 0.65;
      b = z + 4 / b;
      b = z + 3 / b;
      b = z + 2 / b;
      b = z + 1 / b;
      c = e / b / 2.506628274631;
    }
  }
  return x > 0 ? 1 - c : c;
}

export const optionInputs = () => ({
  spot: f.money({ label: 'Price of the underlying', min: 0.01, max: 1e7 }),
  strike: f.money({ label: 'Strike price', min: 0.01, max: 1e7 }),
  days: f.number({ label: 'Time to expiry', unit: 'days', min: 0.1, max: 3650 }),
  volatility: f.percent({
    label: 'Volatility per year',
    min: 1,
    max: 500,
    help: 'Implied volatility, or the annual standard deviation of returns.',
  }),
  rate: f.percent({
    label: 'Risk-free rate',
    min: -5,
    max: 50,
    step: 0.25,
    help: 'Continuously compounded annual rate.',
  }),
  dividend: f.percent({
    label: 'Dividend yield',
    min: 0,
    max: 50,
    default: 0,
    advanced: true,
    help: 'Continuous annual yield. For currencies, use the foreign interest rate.',
  }),
});

export interface OptionInputs {
  spot: number;
  strike: number;
  days: number;
  volatility: number;
  rate: number;
  dividend: number;
}

/** Black–Scholes–Merton with a continuous dividend yield. */
export function bsm(i: OptionInputs) {
  const S = i.spot;
  const K = i.strike;
  const T = i.days / 365;
  const v = i.volatility / 100;
  const r = i.rate / 100;
  const q = i.dividend / 100;
  const root = v * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r - q + (v * v) / 2) * T) / root;
  const d2 = d1 - root;
  const dq = Math.exp(-q * T);
  const dr = Math.exp(-r * T);
  return {
    S,
    K,
    T,
    v,
    r,
    q,
    root,
    d1,
    d2,
    dq,
    dr,
    call: Math.max(0, S * dq * cdf(d1) - K * dr * cdf(d2)),
    put: Math.max(0, K * dr * cdf(-d2) - S * dq * cdf(-d1)),
  };
}
