import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { age: 40, retireAge: 65, saved: 100000, spending: 5000 };
const flat = { ...base, before: 0, after: 0, inflation: 0 };
const close = (a: number, b: number, tol = 1e-7) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

it('needs no growth arithmetic at zero return', () => {
  const r = run(formula, { ...flat, legacy: 60000 });
  close(r.target, 5000 * 360 + 60000);
  close(r.needed, (1860000 - 100000) / 300);
  close(r.remaining, 60000);
  expect(r.runsOut).toBeNull();
});

it('round-trips the needed saving through the current pace', () => {
  const cases: Record<string, number>[] = [
    {},
    { income: 2000, incomeFrom: 70 },
    { legacy: 1e5, after: 1 },
  ];
  for (const extra of cases) {
    const { needed } = run(formula, { ...base, ...extra });
    const r = run(formula, { ...base, ...extra, saving: needed });
    close(r.affordable, 5000);
    expect(r.extra).toBe(0);
    expect(r.earliest).toBe(65);
  }
});

it('funds the wait for other income', () => {
  const r = run(formula, { ...flat, income: 2000, incomeFrom: 70 });
  close(r.target, 5000 * 60 + 3000 * 300);
  const s = run(formula, { ...flat, income: 2000, incomeFrom: 70, method: 'rate' });
  close(s.target, (3000 * 12) / 0.04 + 2000 * 60);
});

it('treats income that already started as immediate', () => {
  const a = run(formula, { ...base, income: 2000 });
  const b = run(formula, { ...base, income: 2000, incomeFrom: 50 });
  close(a.target, b.target);
  const c = run(formula, { ...base, income: 2000, incomeFrom: 110 });
  close(c.target, run(formula, base).target);
});

it('needs nothing when income or savings already suffice', () => {
  const r = run(formula, { ...base, income: 6000 });
  expect(r.needed).toBe(0);
  expect(r.target).toBe(0);
  const s = run(formula, { ...base, saved: 5e6 });
  expect(s.needed).toBe(0);
  expect(s.status).toContain('already');
});

it('runs out at once with nothing saved', () => {
  const r = run(formula, { ...base, saved: 0, saving: 0 });
  expect(r.runsOut).toBe(65);
  expect(r.affordable).toBe(0);
  expect(r.earliest).toBeNull();
  expect(r.firstRate).toBeNull();
});

it('handles the shortest plan', () => {
  const r = run(formula, { age: 60, retireAge: 61, endAge: 62, saved: 0, spending: 1000 });
  expect(r.path).toHaveLength(3);
  expect(r.grid).toHaveLength(5);
});

it('refuses impossible timelines and runaway figures', () => {
  expect(refusal(formula, { ...base, retireAge: 40 })).toContain('after your current age');
  expect(refusal(formula, { ...base, endAge: 60 })).toContain('end after you retire');
  expect(refusal(formula, { ...base, age: 16, retireAge: 90 })).toContain('70 years');
  expect(refusal(formula, { ...base, age: 20, retireAge: 30, endAge: 120 })).toContain('80 years');
  expect(refusal(formula, { ...base, saved: 1e9, before: 15, inflation: 0 })).toContain(
    'too large',
  );
});

it('says when a withdrawal-rate target runs out early', () => {
  const i = { age: 40, retireAge: 50, spending: 4000, saved: 500000, method: 'rate' };
  const r = run(formula, { ...i, saving: 3000 });
  expect(r.extra).toBe(0);
  expect(r.status).not.toContain('On track');
  expect(r.status).toContain('run out at 89.1');
  expect(r.earliest).toBe(51);
  expect(run(formula, { ...i, saving: 3000, retireAge: 51 }).runsOut).toBeNull();
  for (const saving of [null, 1000, 3000]) {
    const { status } = run(formula, { ...i, saving });
    expect(status).toMatch(/runs? out/);
    const enough = Number(/Saving \$([\d,]+)/.exec(status)![1].replace(/,/g, ''));
    expect(enough).toBe(3685);
    expect(run(formula, { ...i, saving: enough }).runsOut).toBeNull();
  }
  expect(run(formula, { ...i, saved: 1e6, after: 3, saving: 0 }).status).toContain('run out');
  expect(run(formula, { ...i, saving: 5000 }).status).toBe('On track at your current pace.');
});

it('counts other income in supported spending when savings are gone', () => {
  const i = { ...base, saved: 0, saving: 0, income: 2000 };
  close(run(formula, i).affordable, 2000);
  close(run(formula, { ...i, method: 'rate' }).affordable, 2000);
  close(run(formula, { ...i, saved: 1000, legacy: 1e6 }).affordable, 2000);
  close(run(formula, { ...i, incomeFrom: 50 }).affordable, 2000);
  expect(run(formula, { ...i, incomeFrom: 70 }).affordable).toBe(0);
  expect(run(formula, { ...i, incomeFrom: 100 }).affordable).toBe(0);
});
