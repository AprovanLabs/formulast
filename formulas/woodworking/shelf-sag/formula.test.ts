import type { Values } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('lands on the limit at the longest span and the largest load', () => {
  const cases: Values[] = [{}, { edging: true }, { loadAt: 'center', support: 'fixed' }];
  for (const extra of cases) {
    const o = run(formula, { span: 36, ...extra });
    expect(run(formula, { span: o.maxSpan, ...extra }).perLength).toBeCloseTo(0.03, 9);
    expect(run(formula, { span: 36, load: o.maxLoad, ...extra }).perLength).toBeCloseTo(0.03, 9);
  }
});

it('gives the same sag in both unit systems', () => {
  const a = run(formula, { span: 40, thickness: 1, depth: 12, load: 30, edging: true });
  const mm = (x: number) => x * 25.4;
  const b = run(formula, {
    units: 'metric',
    span: mm(40),
    thickness: mm(1),
    depth: mm(12),
    load: (30 * 0.45359237) / 0.3048,
    edging: true,
    edgeHeight: mm(1.5),
    edgeThickness: mm(0.75),
  });
  expect(b.longTerm).toBeCloseTo(mm(a.longTerm), 9);
});

it('treats flush edging of the same wood as a plain shelf', () => {
  const o = run(formula, { span: 36, edging: true, edgeHeight: 0.75 });
  expect(o.saved).toBeCloseTo(0, 9);
});
