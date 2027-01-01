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

  it('rejoins unquoted thousands commas', () => {
    const o = run(formula, { data: 'date,sales\n2027-03-14,1,500\n2027-03-15,800' });
    expect(o.total).toBe(2300);
    expect(o.peak).toBe('2027-03-14');
    expect(run(formula, { data: 'date,v\n2027-03-14,$1,500\n2027-03-15,800,' }).total).toBe(2300);
    expect(run(formula, { data: 'date,v,note\n2027-03-14,5,hi' }).total).toBe(5);
    expect(refusal(formula, { data: 'date,v\n2027-03-14,5,7' })).toContain('quotes');
  });

  it('reads decimal commas in semicolon files', () => {
    const o = run(formula, { data: 'date;weight\n2027-03-14;1,250\n2027-03-15;0,750' });
    expect(o.total).toBeCloseTo(2);
    expect(run(formula, { data: '2027-03-14;1,250\n2027-03-15;2,5' }).total).toBeCloseTo(3.75);
  });

  it('reads values after a space and only real times after a date', () => {
    const o = run(formula, { data: '2027-03-14 5\n2027-03-15 10' });
    expect([o.total, o.peakValue]).toEqual([15, 10]);
    expect(run(formula, { data: 'date km\n2027-03-14 08:30   1,500\n2027-03-15 2' }).total).toBe(
      1502,
    );
    const stamps = [
      '2027-03-14T10:00:00.123Z',
      '2027-03-14T10:00:00+02:00',
      '2027-03-14 10:00:00-0500',
      '2027-03-14 3:15 PM',
      '2027-03-14 10:00 UTC',
    ];
    expect(run(formula, { data: stamps.join('\n') }).total).toBe(5);
    expect(run(formula, { data: '2027-03-14 ,5' }).total).toBe(5);
  });

  it('picks the best weekday among those with data', () => {
    const o = run(formula, { data: '2027-03-13,-2\n2027-03-14,-5', threshold: -10 });
    expect(o.bestWeekday).toBe('Saturday');
  });

  it('ignores rounding in same-day sums at the threshold', () => {
    const o = run(formula, { data: '2027-03-14,1.1\n2027-03-14,2.2', threshold: 3.3 });
    expect([o.active, o.longest]).toEqual([0, 0]);
    expect(run(formula, { data: '2027-03-14,0.3\n2027-03-14,-0.1\n2027-03-14,-0.2' }).active).toBe(
      0,
    );
    expect(run(formula, { data: '2027-03-14,1.1\n2027-03-14,2.21', threshold: 3.3 }).active).toBe(
      1,
    );
  });

  it('keeps extra columns apart when there is no header', () => {
    const data = '2027-03-14,5,120\n2027-03-15,7,95\n2027-03-16,9,140';
    expect(run(formula, { data }).total).toBe(21);
    expect(run(formula, { data: data.replace(/,/g, ', ') }).total).toBe(21);
    expect(run(formula, { data: 'date\n2027-03-14,5\n2027-03-15,6' }).total).toBe(11);
  });

  it('ignores any time and zone after a date', () => {
    const times = [
      ' 10:00:00',
      ' 10:00',
      ' 3:15 PM',
      ' 10:00:00 +0000 UTC',
      ' 10:00:00 -0700 PDT',
      ' 10:00:00.000 -0700 America/Los_Angeles',
      ' 10:00 UTC+1',
      ' 10:00:00 GMT+0100',
      ' 10:00 utc',
      'T10:00:00Z',
      ' 10:00:00 -07',
      ' 10:00:00 +0100',
    ];
    for (const t of times) {
      for (const d of [',', ', ', '\t', ';']) {
        const body = `2027-03-14${t}${d}5\n2027-03-15${t}${d}6`;
        expect(run(formula, { data: body }).total).toBe(11);
        expect(run(formula, { data: `date${d}v\n${body}` }).total).toBe(11);
      }
      expect(run(formula, { data: `2027-03-14${t}\n2027-03-15${t}` }).total).toBe(2);
    }
    expect(run(formula, { data: '2027-03-14\n\n2027-03-15' }).total).toBe(2);
  });

  it('skips any first row that does not start with a digit', () => {
    for (const h of [
      ',0',
      'date,0',
      'Unnamed: 0,km',
      'Column1,Column2',
      'created_at,2026',
      'Week of,2026',
      'Q1 2027,sales',
    ])
      expect(run(formula, { data: `${h}\n2027-03-14,5\n2027-03-15,6` }).total).toBe(11);
  });
});
