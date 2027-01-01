import { f } from 'formulast';

export const MAX = 1e13;

export const ADVICE =
  'An estimate for education and planning. It is not investment advice, and real results will differ.';

/** A required amount of zero or more. */
export const amount = (label: string, help?: string) => f.money({ label, help, min: 0, max: MAX });
/** A required amount above zero. */
export const positive = (label: string, help?: string) =>
  f.money({ label, help, min: 0.01, max: MAX });
/** An amount that may be negative. */
export const signed = (label: string, help?: string) =>
  f.money({ label, help, min: -MAX, max: MAX });
/** An amount that defaults to zero. */
export const extra = (label: string, help?: string, advanced?: boolean) =>
  f.money({ label, help, min: 0, max: MAX, default: 0, advanced });

export const money = (label: string, help?: string) => f.money({ label, help });
export const pct = (label: string, decimals = 2, help?: string) =>
  f.percent({ label, decimals, help });
export const num = (label: string, decimals = 2, unit?: string, help?: string) =>
  f.number({ label, decimals, unit, help });
export const times = (label: string, help?: string) =>
  f.number({ label, decimals: 2, unit: '×', help });

export const PERIODS = { daily: 252, weekly: 52, monthly: 12, quarterly: 4, annually: 1 };

const PER = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  quarterly: 'quarter',
  annually: 'year',
};
const EACH = {
  daily: 'Days',
  weekly: 'Weeks',
  monthly: 'Months',
  quarterly: 'Quarters',
  annually: 'Years',
};

/** Labels that name the chosen period: `{per}` becomes "month" and `{Each}` becomes "Months". */
export const byPeriod = (label: string, keys: string[] = Object.keys(PER)) => ({
  frequency: Object.fromEntries(
    keys.map((k) => [
      k,
      {
        label: label
          .replace('{per}', PER[k as keyof typeof PER])
          .replace('{Each}', EACH[k as keyof typeof PER]),
      },
    ]),
  ),
});

export const frequency = () =>
  f.choice({
    label: 'Each return covers',
    default: 'monthly',
    options: {
      daily: 'One trading day',
      weekly: 'One week',
      monthly: 'One month',
      quarterly: 'One quarter',
      annually: 'One year',
    },
  });

export const returns = (label: string, min = 3, help?: string) =>
  f.list({
    label,
    help: help ?? 'Percent per period, oldest first, such as 2.5, -1.2, 0.8.',
    of: f.percent({ label: 'Return', min: -100, max: 1000 }),
    min,
    max: 1000,
  });

/** The per-period rate that compounds to an annual rate. Both are fractions. */
export const perPeriod = (annual: number, k: number) => Math.expm1(Math.log1p(annual) / k);

/** Evenly spaced points on round numbers covering `lo` to `hi`. */
export function axis(lo: number, hi: number, floor = -Infinity): number[] {
  const raw = (hi - lo) / 24;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999)!;
  const a = Math.max(Math.floor(lo / step + 1e-9), Math.ceil(floor / step - 1e-9));
  const b = Math.ceil(hi / step - 1e-9);
  return Array.from({ length: b - a + 1 }, (_, i) => Number(((a + i) * step).toPrecision(12)));
}
