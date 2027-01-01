import { check, f } from 'formulast';

const coef = (label: string, help: string, min = -1e9) => f.number({ label, help, min, max: 1e9 });

/** Linear curves written as quantity in terms of price: Qd = a − bP and Qs = c + dP. */
export const curves = {
  demandIntercept: coef(
    'Demand intercept (a)',
    'Quantity demanded at a price of zero, in Qd = a − b × P.',
    1e-6,
  ),
  demandSlope: coef(
    'Demand slope (b)',
    'Drop in quantity demanded for each unit rise in price. Enter 2 for Qd = 100 − 2P.',
    1e-6,
  ),
  supplyIntercept: coef(
    'Supply intercept (c)',
    'Quantity supplied at a price of zero, in Qs = c + d × P. Often negative.',
  ),
  supplySlope: coef(
    'Supply slope (d)',
    'Rise in quantity supplied for each unit rise in price.',
    1e-6,
  ),
};

export interface Market {
  a: number;
  b: number;
  c: number;
  d: number;
  price: number;
  quantity: number;
}

export function market(i: {
  demandIntercept: number;
  demandSlope: number;
  supplyIntercept: number;
  supplySlope: number;
}): Market {
  const a = i.demandIntercept;
  const b = i.demandSlope;
  const c = i.supplyIntercept;
  const d = i.supplySlope;
  const price = (a - c) / (b + d);
  const quantity = a - b * price;
  check(
    price > 1e-9,
    'Supply is at least as large as demand even at a price of zero, so there is no positive clearing price.',
    'supplyIntercept',
  );
  check(
    quantity > 1e-9,
    'Sellers ask more than any buyer will pay, so nothing trades. Raise the supply intercept.',
    'supplyIntercept',
  );
  return { a, b, c, d, price, quantity };
}

export const demandPrice = (m: Market, q: number) => (m.a - q) / m.b;
export const supplyPrice = (m: Market, q: number) => (q - m.c) / m.d;
export const demandAt = (m: Market, p: number) => Math.max(0, m.a - m.b * p);
export const supplyAt = (m: Market, p: number) => Math.max(0, m.c + m.d * p);

/** Area between the demand curve and a price, over the first q units. */
export const consumerSurplus = (m: Market, q: number, p: number) =>
  q * ((demandPrice(m, 0) + demandPrice(m, q)) / 2 - p);

/** Area between a price and the supply curve, counting no supply price below zero. */
export function producerSurplus(m: Market, q: number, p: number) {
  const free = Math.min(q, Math.max(0, m.c));
  const paid = q - free;
  const cost = (paid * (supplyPrice(m, free) + supplyPrice(m, q))) / 2;
  return p * q - cost;
}

export const totalSurplus = (m: Market, q: number) =>
  consumerSurplus(m, q, 0) + producerSurplus(m, q, 0);

export const CURVES = 'Qd = a − bP\nQs = c + dP\nP* = (a − c) ÷ (b + d)\nQ* = a − bP*';
