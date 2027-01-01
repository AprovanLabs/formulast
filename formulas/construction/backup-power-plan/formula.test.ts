import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import { APPLIANCES } from './appliances';
import formula from './formula';

const ideal = { appliances: [], capacity: 1000, usable: 100, efficiency: 100, idle: 0, margin: 0 };
const one = (watts: number, hours: number, surge: number | null = null) => [
  { name: 'A', watts, hours, surge },
];

it('drains a lossless battery in capacity ÷ load', () => {
  const r = run(formula, { ...ideal, custom: one(200, 24), outage: 5 * 3600 });
  expect(r.runtime).toBe(5 * 3600);
  expect(r.fullLoad).toBe(5 * 3600);
  expect(r.needed).toBeCloseTo(1, 12);
  expect(r.verdict).toBe('Runs out just as the outage ends');
  expect(r.drain[0].left).toBe(100);
  expect(r.drain.at(-1).left).toBeCloseTo(0, 9);
});

it('counts one surge or all of them', () => {
  const appliances = [
    { kind: 'fridge', count: 2 },
    { kind: 'fan', count: 3 },
  ];
  expect(run(formula, { appliances }).surge).toBe(440 + 1040);
  expect(run(formula, { appliances, starting: 'all' }).surge).toBe(440 + 2080 + 240);
});

it('adds EWEB’s additional starting watts to running watts', () => {
  const r = run(formula, { appliances: [{ kind: 'well' }] });
  expect(r.running).toBe(1000);
  expect(r.items[0].extra).toBe(2000);
  expect(r.surge).toBe(3000);
  // Honda lists totals, so these keep the chart's figures.
  const extra = (kind: string) => run(formula, { appliances: [{ kind }] }).items[0].extra;
  expect(['sump', 'sumpLarge', 'furnace', 'furnaceLarge', 'garage'].map(extra)).toEqual([
    500, 1100, 400, 1475, 700,
  ]);
  expect(['heater', 'laptop', 'phone'].map(extra)).toEqual([0, 0, 0]);
});

it('checks the supply against the surge too', () => {
  const fit = (more: object) =>
    run(formula, { appliances: [{ kind: 'fridge' }], capacity: 294, ...more }).fit;
  expect(fit({ rating: 300 })).toContain('covers the 1,200 W surge');
  expect(fit({ rating: 300, surgeRating: 500 })).toContain('Too little surge');
  expect(fit({ rating: 300, surgeRating: 1200 })).toBe('Carries the load at 53% of its rating');
  expect(fit({ rating: 2000 })).toBe('Carries the load at 8% of its rating');
  expect(fit({ surgeRating: 500 })).toContain('Too little surge');
  expect(
    refusal(formula, { appliances: [{ kind: 'fridge' }], rating: 300, surgeRating: 200 }),
  ).toContain('surge rating');
});

it('draws the battery empty at the moment it runs out', () => {
  const r = run(formula, { appliances: [{ kind: 'heater' }], capacity: 500, outage: 86400 });
  const empty = (use: string) => r.drain.find((d: any) => d.use === use && d.left === 0).hour;
  // 450 Wh at 250 / 0.85 + 15 W and at 1500 / 0.85 + 15 W.
  expect(empty('Typical use')).toBeCloseTo(450 / (250 / 0.85 + 15), 9);
  expect(empty('Everything on')).toBeCloseTo(450 / (1500 / 0.85 + 15), 9);
});

it('has sane presets', () => {
  for (const [, w, s, h] of Object.values(APPLIANCES)) {
    expect(s).toBeGreaterThanOrEqual(w);
    expect(h).toBeGreaterThan(0);
    expect(h).toBeLessThanOrEqual(24);
  }
});

it('keeps repeated and odd names apart', () => {
  const custom = ['Refrigerator', '__proto__', '__proto__', ''].map((name) => ({
    name,
    watts: 10,
  }));
  const r = run(formula, { appliances: [{ kind: 'fridge' }, { kind: 'fridge' }], custom });
  expect(new Set(r.items.map((x: any) => x.name)).size).toBe(6);
});

it('handles extremes and idle-only drain', () => {
  const long = run(formula, { ...ideal, capacity: 500000, custom: one(1, 0.1) });
  expect(long.runtime).toBeGreaterThan(1e9);
  expect(long.drain.at(-1).hour).toBe(40);
  const short = run(formula, { ...ideal, capacity: 50, charge: 5, custom: one(50000, 24) });
  expect(short.runtime).toBe(0);
  expect(run(formula, { ...ideal, idle: 10, custom: one(100, 0) }).runtime).toBe(100 * 3600);
});

it('reports an overloaded supply and leaves fuel blank', () => {
  const r = run(formula, {
    appliances: [{ kind: 'heater' }],
    source: 'generator',
    rating: 1000,
  });
  expect(r.fit).toContain('Overloaded');
  expect(r.fuelNeeded).toBeNull();
  expect(r.drain).toEqual([]);
});

it('refuses impossible input', () => {
  expect(refusal(formula, { appliances: [] })).toContain('at least one');
  expect(refusal(formula, { ...ideal, custom: one(100, 0) })).toContain('Nothing draws');
  expect(refusal(formula, { ...ideal, custom: one(100, 1, 50) })).toContain('Starting watts');
});
