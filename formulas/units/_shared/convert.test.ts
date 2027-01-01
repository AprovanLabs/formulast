import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Formula } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
// Formulas in this category that aren't from/to converters.
const others = new Set(['unit-aware-expression']);
const slugs = readdirSync(root).filter((d) => !d.startsWith('_') && !others.has(d));

it.each(slugs)('%s round-trips through every unit', async (slug) => {
  const formula: Formula = (await import(`../${slug}/formula.ts`)).default;
  const units = Object.keys(formula.spec.inputs.from.options!);
  const names = Object.values(formula.spec.inputs.from.options!);
  expect(new Set(names).size).toBe(names.length);
  const first = run(formula, { value: 7, from: units[0], to: units[0] });
  expect(first.all.map((r: any) => r.unit)).toEqual(names);
  units.forEach((u, i) => {
    const there = run(formula, { value: 7, from: units[0], to: u }).result;
    expect(there).toBeCloseTo(first.all[i].value, 6);
    const back = run(formula, { value: there, from: u, to: units[0] }).result;
    expect(Math.abs(back - 7)).toBeLessThan(1e-9);
  });
});
