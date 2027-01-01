import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

describe('calendar heatmap', () => {
  it('handles a single day and constant values', () => {
    const one = run(formula, { data: '2027-05-05,3' });
    expect([one.longest, one.gap, one.bestWeekday]).toEqual([1, null, 'Wednesday']);
    const flat = run(formula, { data: '2027-05-05,3\n2027-05-06,3\n2027-05-09,3\n2027-05-10,3' });
    expect(flat.longestFrom).toBe('2027-05-05');
    expect(flat.peak).toBe('2027-05-05');
    expect(flat.gap).toBe(2);
  });

  it('reports no streak when nothing is active', () => {
    const o = run(formula, { data: '2027-05-05,0\n2027-05-06,-2' });
    expect(o.longest).toBe(0);
    expect(o.longestFrom).toBeNull();
    expect(o.average).toBeNull();
    expect(o.streaks).toEqual([]);
  });

  it('runs across a leap day and reads timestamps', () => {
    const o = run(formula, {
      data: 'when\tcount\n2028/2/28\t1\n2028-02-29T10:00:00\t1\n2028-03-01 08:00\t1',
    });
    expect(o.longest).toBe(3);
    expect(o.months[1].total).toBe(2);
  });

  it('picks the later year on a tie', () => {
    const o = run(formula, { data: '2026-06-01,1\n2027-06-01,2' });
    expect(o.peak).toBe('2027-06-01');
    expect(o.skipped).toBe(1);
  });

  it('refuses bad rows', () => {
    expect(refusal(formula, { data: '2027-02-30,1' })).toContain('not a date');
    expect(refusal(formula, { data: '2027-02-03,__proto__' })).toContain('not a number');
    expect(refusal(formula, { data: '2027-02-03,NA' })).toContain('No row has a value');
    expect(refusal(formula, { data: '2027-02-03,1e20' })).toContain('outside the range');
  });
});
