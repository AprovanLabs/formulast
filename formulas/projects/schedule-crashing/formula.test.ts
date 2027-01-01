import { seeded } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches an exhaustive search on small networks', () => {
  const rand = seeded(7);
  const pick = (k: number) => Math.floor(rand() * k);
  for (let trial = 0; trial < 60; trial++) {
    const n = 5;
    const tasks = Array.from({ length: n }, (_, i) => {
      const after: number[] = [];
      for (let j = 0; j < i; j++) if (rand() < 0.45) after.push(j);
      const normal = 2 + pick(3);
      const room = pick(3);
      return { after, normal, room, slope: 1 + pick(9) };
    });
    const best = new Map<number, number>();
    const cut = new Array<number>(n).fill(0);
    const walk = (i: number, cost: number) => {
      if (i === n) {
        const end: number[] = [];
        tasks.forEach((t, k) => {
          end[k] = Math.max(0, ...t.after.map((p) => end[p])) + t.normal - cut[k];
        });
        const time = Math.max(...end);
        best.set(time, Math.min(cost, best.get(time) ?? Infinity));
        return;
      }
      for (let c = 0; c <= tasks[i].room; c++) {
        cut[i] = c;
        walk(i + 1, cost + c * tasks[i].slope);
      }
    };
    walk(0, 0);
    const rows = tasks.map((t, i) => ({
      task: `T${i}`,
      after: t.after.map((p) => `T${p}`).join(','),
      normal: t.normal,
      cost: 100,
      crash: t.normal - t.room,
      crashCost: 100 + t.room * t.slope,
    }));
    const times = [...best.keys()].sort((a, b) => a - b);
    let low = Infinity;
    for (const target of times) {
      low = Math.min(low, best.get(target)!);
      const out = run(formula, { tasks: rows, target });
      expect(out.shortest).toBe(times[0]);
      expect(out.added).toBeCloseTo(low, 5);
      const spent = (out.plan as { spend: number }[]).reduce((s, r) => s + r.spend, 0);
      expect(spent).toBeCloseTo(low, 4);
    }
  }
});

it('handles a full-size network', () => {
  const rand = seeded(3);
  const tasks = Array.from({ length: 30 }, (_, i) => {
    const after = new Set<number>();
    if (i > 0) after.add(Math.floor(rand() * i));
    if (i > 1) after.add(Math.floor(rand() * i));
    const normal = 5 + Math.floor(rand() * 10);
    const room = 1 + Math.floor(rand() * 4);
    return {
      task: `T${i}`,
      after: [...after].map((p) => `T${p}`).join(','),
      normal,
      cost: 1000,
      crash: normal - room,
      crashCost: 1000 + room * (50 + Math.floor(rand() * 500)),
    };
  });
  const out = run(formula, { tasks });
  expect(out.duration).toBeLessThan(out.normalTime as number);
});
