import { check, f, round } from 'formulast';

export const COUPONS = { annually: 1, semiannually: 2, quarterly: 4, monthly: 12 };

export const bondInputs = () => ({
  face: f.money({ label: 'Face value', min: 1, max: 1e10, default: 1000 }),
  coupon: f.percent({ label: 'Annual coupon rate', min: 0, max: 100, step: 0.25 }),
  years: f.number({
    label: 'Time to maturity',
    unit: 'years',
    min: 0.08,
    max: 100,
    step: 0.5,
    help: 'A whole number of coupon periods, such as 7.5 years for semiannual coupons.',
  }),
  frequency: f.choice({
    label: 'Coupons paid',
    default: 'semiannually',
    options: {
      semiannually: 'Twice a year',
      annually: 'Once a year',
      quarterly: 'Every quarter',
      monthly: 'Every month',
    },
  }),
});

export const yieldInput = () =>
  f.percent({
    label: 'Yield to maturity',
    min: -10,
    max: 100,
    step: 0.25,
    help: 'Annual market yield, compounded at the coupon frequency.',
  });

export interface Bond {
  face: number;
  coupon: number;
  years: number;
  frequency: keyof typeof COUPONS;
}

export function terms(b: Bond) {
  const k = COUPONS[b.frequency];
  const n = Math.round(b.years * k);
  check(
    n >= 1 && Math.abs(b.years * k - n) < 0.01,
    `Enter a whole number of coupon periods, such as ${round(Math.max(1, n) / k, 4)} years.`,
    'years',
  );
  return { k, n, c: (b.face * b.coupon) / 100 / k, face: b.face };
}

export type Terms = ReturnType<typeof terms>;

/** Price on a coupon date at per-period yield y. */
export function price({ n, c, face }: Terms, y: number): number {
  const l = Math.log1p(y);
  const d = Math.exp(-n * l);
  const annuity = y === 0 ? n : -Math.expm1(-n * l) / y;
  return c * annuity + face * d;
}

/** Macaulay duration in years and convexity in years². */
export function risk({ k, n, c, face }: Terms, y: number) {
  let pv = 0;
  let t1 = 0;
  let t2 = 0;
  for (let i = 1; i <= n; i++) {
    const p = (c + (i === n ? face : 0)) / (1 + y) ** i;
    pv += p;
    t1 += i * p;
    t2 += i * (i + 1) * p;
  }
  const macaulay = t1 / pv / k;
  return {
    macaulay,
    modified: macaulay / (1 + y),
    convexity: t2 / pv / (1 + y) ** 2 / (k * k),
  };
}
