import { type Follows, f } from 'formulast';

const CODES = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'CNY',
  'JPY',
  'INR',
  'MXN',
  'BRL',
  'CHF',
  'SEK',
  'SGD',
  'AED',
  'ZAR',
];

export const currencyInput = f.choice({
  label: 'Currency',
  default: 'USD',
  options: Object.fromEntries(CODES.map((c) => [c, c])),
  help: 'Labels every amount. All amounts must be in this currency.',
});

const follows: Follows<number> = {
  currency: Object.fromEntries(CODES.slice(1).map((c) => [c, { unit: c }])),
};
const tag = { unit: 'USD', follows };

export const cash = (label: string, help?: string, max = 1e11) =>
  f.number({ label, help, ...tag, min: 0, max, step: 0.01 });
export const fee = (label: string, help?: string, advanced?: boolean) =>
  f.number({ label, help, ...tag, min: 0, max: 1e11, step: 0.01, default: 0, advanced });
export const cashOut = (label: string, help?: string) =>
  f.number({ label, help, ...tag, decimals: 2 });
export const either = (label: string, min: number, help: string) =>
  f.optional(f.number({ label, help, ...tag, min, max: 1e8, step: 0.01 }));
