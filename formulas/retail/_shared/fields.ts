import { f } from 'formulast';

const MAX = 1e11;
export const amount = (label: string, help?: string) => f.money({ label, help, min: 0, max: MAX });
export const positive = (label: string, help?: string) =>
  f.money({ label, help, min: 0.01, max: MAX });
export const extra = (label: string, help?: string, advanced?: boolean) =>
  f.money({ label, help, min: 0, max: MAX, default: 0, advanced });
export const maybe = (label: string, help?: string, advanced?: boolean) =>
  f.optional(f.money({ label, help, min: 0, max: MAX, advanced }));
export const count = (label: string, min = 0, help?: string) =>
  f.integer({ label, help, min, max: 1e10 });
export const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 1 });
export const cash = (label: string, help?: string) => f.money({ label, help });
export const up = (x: number) => Math.max(0, Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x))));
