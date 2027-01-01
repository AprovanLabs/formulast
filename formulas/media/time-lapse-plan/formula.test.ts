import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('keeps every output consistent with whole shots', () => {
  const cases: Record<string, number>[] = [
    { shootTime: 37, clipLength: 12.3 },
    { shootTime: 37, interval: 3.3 },
    { interval: 3.3, clipLength: 12.3 },
  ];
  for (const c of cases) {
    const r = run(formula, { ...c, frameRate: 23.976 });
    expect(Number.isInteger(r.shots)).toBe(true);
    expect(r.shootOut * 60).toBeCloseTo(r.intervalOut * r.shots, 6);
    expect(r.clipOut).toBeCloseTo((r.shots * 1001) / 24000, 9);
    expect((r.shootOut * 60) / r.clipOut).toBeCloseTo(r.speedUp, 6);
  }
});

it('does not lose a shot to floating point', () => {
  expect(run(formula, { shootTime: 0.7, interval: 0.3 }).shots).toBe(140);
});
