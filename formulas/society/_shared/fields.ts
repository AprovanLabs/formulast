import { f } from 'formulast';

export const num = (label: string, decimals = 2, help?: string) =>
  f.number({ label, decimals, help });
export const int = (label: string, help?: string) => f.integer({ label, help });
export const pct = (label: string, decimals = 1, help?: string) =>
  f.percent({ label, decimals, help });
export const text = (label: string, help?: string) => f.text({ label, help });

export const PRESTON = {
  title:
    'Preston, Heuveline, and Guillot, Demography: Measuring and Modeling Population Processes (2001)',
};
