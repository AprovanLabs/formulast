import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('always adds up to the rent', () => {
  for (const rent of [999.99, 1234.57, 2777, 5000.01]) {
    const rooms = [113, 97, 151, 88, 120, 101, 77].map((size, i) => ({
      name: `R${i}`,
      size,
      premium: i * 7.5,
      people: 1 + (i % 2),
    }));
    const r = run(formula, { rent, rooms, shared: 35 });
    const cents = r.shares.reduce((t: number, s: any) => t + Math.round(s.pays * 100), 0);
    expect(cents).toBe(Math.round(rent * 100));
  }
});
