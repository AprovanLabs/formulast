import { f } from 'formulast';

export const technology = {
  scale: f.number({ label: 'Productivity (A)', min: 1e-6, max: 1e6, default: 1 }),
  alpha: f.number({ label: 'Labor exponent (α)', min: 0.01, max: 3, step: 0.05 }),
  beta: f.number({ label: 'Capital exponent (β)', min: 0.01, max: 3, step: 0.05 }),
};

export const cobb = (A: number, L: number, K: number, a: number, b: number) => A * L ** a * K ** b;

export const COBB_SOURCE = {
  title: 'Cobb and Douglas, A Theory of Production, American Economic Review 18 (1928)',
  url: 'https://www.jstor.org/stable/1811556',
};
