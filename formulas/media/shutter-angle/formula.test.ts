import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches the RED table at 23.976 fps', () => {
  const table: [number, string][] = [
    [360, '1/23.98 s'],
    [172.8, '1/49.95 s'],
    [144, '1/59.94 s'],
    [90, '1/95.9 s'],
    [45, '1/191.81 s'],
  ];
  for (const [angle, want] of table)
    expect(run(formula, { angle, frameRate: 23.976 }).speedOut).toBe(want);
});

it('accepts the limit it states', () => {
  for (const frameRate of [23.976, 29.97, 59.94, 24]) {
    const msg = refusal(formula, { from: 'speed', speed: '1', frameRate });
    const limit = /1\/[\d.]+/.exec(msg)![0];
    expect(run(formula, { from: 'speed', speed: limit, frameRate }).angleOut).toBeGreaterThan(359);
  }
});
