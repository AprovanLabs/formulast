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
  expect(r.drain[0].typical).toBe(100);
  expect(r.drain.at(-1).typical).toBeCloseTo(0, 9);
});

it('counts one surge or all of them', () => {
  const appliances = [
    { kind: 'fridge', count: 2 },
    { kind: 'fan', count: 3 },
  ];
  expect(run(formula, { appliances }).surge).toBe(440 + 1040);
  expect(run(formula, { appliances, starting: 'all' }).surge).toBe(440 + 2080 + 240);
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
  expect(long.drain.at(-1).hour).toBe(36);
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
