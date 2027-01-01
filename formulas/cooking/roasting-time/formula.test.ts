import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it.each(Object.keys(formula.spec.inputs.cut.options!))(
  'accepts the stated limits for %s',
  (cut) => {
    for (const units of ['kg', 'lb']) {
      const message = refusal(formula, { cut, weight: 0.5, units });
      const limits = [...message.matchAll(/([\d.]+)–([\d.]+)/g)].flatMap((m) => [+m[1], +m[2]]);
      expect(limits.length).toBeGreaterThan(0);
      for (const weight of limits)
        expect(run(formula, { cut, weight, units }).minMinutes).toBeGreaterThan(0);
    }
  },
);
