import { f } from 'formulast';

export const up = (x: number) => Math.max(0, Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x))));
export const pct = (label: string, decimals = 1, help?: string) =>
  f.percent({ label, help, decimals });
export const num = (label: string, unit?: string, decimals = 2, help?: string) =>
  f.number({ label, unit, decimals, help });
export const cash = (label: string, help?: string) => f.money({ label, help });
export const extra = (label: string, help?: string, advanced?: boolean) =>
  f.money({ label, help, min: 0, max: 1e11, default: 0, advanced });
