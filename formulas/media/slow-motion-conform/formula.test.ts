import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('handles speed-ups and equal rates', () => {
  const fast = run(formula, { recorded: 12, length: 10 });
  expect(fast.speed).toBe(200);
  expect(fast.timelineOut).toBe(5);
  expect(fast.effect).toBe('Fast motion, 2× real-time speed');
  expect(run(formula, { recorded: 23.98, timeline: 23.976, length: 10 }).effect).toBe('Real time');
});

it('round-trips between the two directions', () => {
  const a = run(formula, { recorded: 59.94, timeline: 25, length: 7.3 });
  const b = run(formula, {
    recorded: 59.94,
    timeline: 25,
    known: 'timeline',
    length: a.timelineOut,
  });
  expect(b.frames).toBe(a.frames);
  expect(b.recordedOut).toBeCloseTo(a.recordedOut, 9);
});
