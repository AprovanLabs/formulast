import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const close = (a: number, b: number, tol = 1e-6) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(Math.abs(b), 1e-9));
const EI = 200e6 * 5000e-8;
const base = { length: 6, inertia: 5000 };
const udl = [{ start: 0, end: 6, load: 10 }];

describe('multi-load beam', () => {
  it('matches textbook cases', () => {
    const a = run(formula, { ...base, distributedLoads: udl });
    close(a.maxMoment, (10 * 36) / 8);
    close(a.maxMomentAt, 3);
    close(a.maxDeflection, ((5 * 10 * 6 ** 4) / (384 * EI)) * 1000);
    const b = run(formula, { ...base, support: 'fixed', distributedLoads: udl });
    close(b.maxMoment, (-10 * 36) / 12);
    close(b.maxDeflection, ((10 * 6 ** 4) / (384 * EI)) * 1000);
    // Triangular load rising to the right: Mmax = wL²/(9√3) at L/√3.
    const c = run(formula, {
      ...base,
      distributedLoads: [{ start: 0, end: 6, load: 0, endLoad: 12 }],
    });
    close(c.maxMoment, (12 * 36) / (9 * Math.sqrt(3)));
    close(c.maxMomentAt, 6 / Math.sqrt(3));
    // End couple.
    const d = run(formula, { ...base, moments: [{ at: 6, moment: -30 }] });
    close(d.maxMoment, 30);
    close(d.maxDeflection, ((30 * 36) / (9 * Math.sqrt(3) * EI)) * 1000);
  });

  it('mirrors a cantilever fixed at the right', () => {
    const l = run(formula, { ...base, support: 'cantilever', pointLoads: [{ at: 6, load: 5 }] });
    const r = run(formula, {
      ...base,
      support: 'custom',
      supports: [{ at: 6, kind: 'fixed' }],
      pointLoads: [{ at: 0, load: 5 }],
    });
    close(r.maxDeflection, l.maxDeflection);
    close(r.maxMoment, l.maxMoment);
    close(r.reactions[0].moment, 30);
  });

  it('handles a load directly over a support', () => {
    const o = run(formula, { ...base, pointLoads: [{ at: 0, load: 5 }] });
    expect(o.maxDeflection).toBe(0);
    expect(o.spanRatio).toBeNull();
    close(o.reactions[0].force, 5);
  });

  it('handles coincident and cancelling loads', () => {
    const o = run(formula, {
      ...base,
      pointLoads: [
        { at: 3, load: 5 },
        { at: 3, load: -5 },
      ],
    });
    expect(o.maxMoment).toBe(0);
  });

  it('is independent of units', () => {
    const m = run(formula, { ...base, distributedLoads: udl });
    const ft = 1 / 0.3048;
    const kip = 1 / 4.4482216152605;
    const u = run(formula, {
      units: 'us',
      length: 6 * ft,
      inertia: 5000 / 2.54 ** 4,
      modulus: (200 * 1000) / 6.894757293168,
      distributedLoads: [{ start: 0, end: 6 * ft, load: (10 * kip) / ft }],
    });
    close(u.maxDeflection * 25.4, m.maxDeflection);
  });

  it('solves the worst case', () => {
    const o = run(formula, {
      ...formula.spec.examples[0].inputs,
      ...formula.spec.probes![0],
    } as Record<string, any>);
    expect(o.reactions).toHaveLength(8);
  });

  it('refuses bad geometry', () => {
    const p = { ...base, pointLoads: [{ at: 1, load: 1 }] };
    expect(
      refusal(formula, { ...base, distributedLoads: [{ start: 3, end: 2, load: 1 }] }),
    ).toContain('end after');
    expect(
      refusal(formula, { ...p, support: 'custom', supports: [{ at: 1 }, { at: 1 }] }),
    ).toContain('apart');
    expect(
      refusal(formula, { ...p, support: 'custom', supports: [{ at: 1 }, { at: 9 }] }),
    ).toContain('past the end');
  });
});

it('keeps the leftmost of tied peaks when converted inputs are rounded', () => {
  const o = run(formula, {
    ...base,
    length: 19.685,
    pointLoads: [
      { at: 6.5617, load: 10 },
      { at: 13.1234, load: 10 },
    ],
    distributedLoads: [{ start: 0, end: 19.6851, load: 1 }],
  });
  expect(o.maxShearAt).toBe(0);
});
