import { f } from 'formulast';
import { MAX } from './money';

export { amount, MAX, owed } from './money';

export const BOOKS =
  'A simplified estimate. Accounting and tax rules vary, so confirm figures with an accountant.';

export const signed = (label: string, help?: string) =>
  f.money({ label, help, min: -MAX, max: MAX });
export const extra = (label: string, help?: string, advanced?: boolean) =>
  f.money({ label, help, min: 0, max: MAX, default: 0, advanced });
export const count = (label: string, min = 0, help?: string) =>
  f.integer({ label, help, min, max: 1e10 });

export const money = (label: string, help?: string) => f.money({ label, help });
export const pct = (label: string, decimals = 1, help?: string) =>
  f.percent({ label, decimals, help });
export const num = (label: string, decimals = 1, unit?: string, help?: string) =>
  f.number({ label, decimals, unit, help });
export const times = (label: string, help?: string) =>
  f.number({ label, decimals: 2, unit: '×', help });

/** Whole units needed, ignoring floating-point dust. */
export const up = (x: number) => Math.ceil(x - Math.abs(x) * 1e-12);
