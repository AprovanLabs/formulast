import { f } from 'formulast';

export const MAX = 1e13;
export const amount = (label: string, help?: string) => f.money({ label, help, min: 0, max: MAX });
export const owed = (label: string, help?: string) => f.money({ label, help, min: 0.01, max: MAX });

export const reading = (ratio: number) =>
  ratio < 1
    ? 'Below 1: short-term debts exceed the assets counted here.'
    : ratio < 1.5
      ? 'Between 1 and 1.5: a modest cushion.'
      : ratio <= 3
        ? 'Between 1.5 and 3: commonly seen as comfortable.'
        : 'Above 3: ample cover, though it can mean idle cash or stock.';
