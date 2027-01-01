import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const names = ['distance', 'startVelocity', 'finalVelocity', 'acceleration', 'time'];
const outs = ['s', 'u', 'v', 'a', 't'];

// Two consistent motions: speeding up, and slowing down.
for (const [s, u, v, a, t] of [
  [80, 4, 16, 1.5, 8],
  [60, 20, 4, -3.2, 5],
  [-30, -2, -10, -1.6, 5],
]) {
  const all = [s, u, v, a, t];
  for (let i = 0; i < 5; i++)
    for (let j = i + 1; j < 5; j++)
      it(`recovers ${names[i]} and ${names[j]} for ${all.join(' ')}`, () => {
        const inputs = Object.fromEntries(
          names.map((n, k) => [n, k === i || k === j ? null : all[k]]),
        );
        const r = run(formula, inputs);
        for (const [k, o] of outs.entries()) expect(r[o]).toBeCloseTo(all[k], 8);
      });
}
