import { dateTimeSeconds } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { azimuthOf, blocker, elevationOf, type Ray, type Scene, scan, sky, total } from './model';

const base = { latitude: 45, longitude: 0, date: '2027-06-21', zone: 'UTC', height: 3 };
const wall: Scene = {
  kind: 'wall',
  east: 0,
  north: 2,
  above: 0,
  height: 3,
  width: 10,
  bearing: 90,
  clear: 0,
};
const ray = (az: number, el: number): Ray => {
  const [a, e] = [(az * Math.PI) / 180, (el * Math.PI) / 180];
  return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)];
};

it('matches the NREL solar position algorithm', () => {
  // pvlib SPA for Chicago, 2027-06-21 15:00 UTC.
  const t = dateTimeSeconds('2027-06-21T15:00');
  const r = sky(41.88, -87.63, t + 7200)(t);
  expect(Math.abs(elevationOf(r) - 49.874)).toBeLessThan(0.05);
  expect(Math.abs(azimuthOf(r) - 103.569)).toBeLessThan(0.05);
});

describe('wall', () => {
  const hit = blocker(wall);
  it('blocks below the edge angle and clears above it', () => {
    const edge = (Math.atan(3 / 2) * 180) / Math.PI;
    expect(hit(ray(180, edge - 0.1))).toBe(true);
    expect(hit(ray(180, edge + 0.1))).toBe(false);
    expect(hit(ray(0, 10))).toBe(false);
  });
  it('lets light past its ends', () => {
    const end = (Math.atan(5 / 2) * 180) / Math.PI;
    expect(hit(ray(180 - end + 0.1, 5))).toBe(true);
    expect(hit(ray(180 - end - 0.1, 5))).toBe(false);
  });
  it('ignores a spot on its line or above it', () => {
    expect(blocker({ ...wall, north: 0 })(ray(180, 10))).toBe(false);
    expect(blocker({ ...wall, above: 4 })(ray(180, 10))).toBe(false);
  });
});

describe('tree', () => {
  const tree: Scene = { ...wall, kind: 'tree', north: 10, height: 10, width: 4, clear: 6 };
  const hit = blocker(tree);
  it('blocks through the crown and passes under it', () => {
    expect(hit(ray(180, (Math.atan(8 / 10) * 180) / Math.PI))).toBe(true);
    expect(hit(ray(180, 10))).toBe(false);
    expect(hit(ray(180, 70))).toBe(false);
    expect(hit(ray(0, 40))).toBe(false);
  });
  it('shades straight up from under the crown and from inside it', () => {
    expect(blocker({ ...tree, north: 0 })([0, 0, 1])).toBe(true);
    expect(blocker({ ...tree, north: 0, above: 8 })(ray(0, 10))).toBe(true);
  });
});

it('finds two changes inside one step', () => {
  const spans = scan((t) => (t < 1010 ? 0 : t < 1050 ? 1 : 2), 0, 2000, 500, 20);
  expect(spans.map((s) => s.state)).toEqual([0, 1, 2]);
  expect(total(spans, 1)).toBeCloseTo(40, 1);
});

it('doesn’t depend on the unit', () => {
  const a = run(formula, { ...base, north: 2, length: 10 });
  const b = run(formula, { ...base, units: 'us', height: 30, north: 20, length: 100 });
  expect(b.sun).toBe(a.sun);
});

it('gives about twelve hours at the equinox on the equator', () => {
  const r = run(formula, { ...base, latitude: 0, date: '2027-03-20', north: -500, above: 10 });
  expect(r.shade).toBe(0);
  expect(Math.abs(r.sun - 12 * 3600)).toBeLessThan(300);
  expect(r.place).toContain('S of');
});

it('handles a spot enclosed by a crown and an empty year', () => {
  const r = run(formula, {
    ...base,
    obstacle: 'tree',
    height: 10,
    clear: 0,
    north: 0,
    above: 5,
  });
  expect(r.sun).toBe(0);
  expect(r.first).toBeNull();
  expect(r.hourly.rows).toEqual([]);
  expect(r.place).toContain('center');
});

it('keeps the hourly grid consistent with the monthly totals', () => {
  const r = run(formula, formula.spec.examples[0].inputs as any);
  r.hourly.rows.forEach((row: number[], m: number) => {
    const wide = Number(r.hourly.columns[1]) - Number(r.hourly.columns[0]);
    const h = (wide * row.reduce((a, b) => a + b, 0)) / 60;
    expect(Math.abs(h - r.months[m].sun)).toBeLessThan(0.15);
  });
});

it('refuses impossible input', () => {
  expect(refusal(formula, { ...base, date: '2020-01-01' })).toContain('2025');
  expect(refusal(formula, { ...base, obstacle: 'tree', clear: 5 })).toContain('clearance');
});
