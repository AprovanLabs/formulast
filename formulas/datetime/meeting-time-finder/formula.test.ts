import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import cases from './reference.cases.json';

const pair = (a: object, b: object, more: object = {}) => ({
  people: [a, b] as any,
  date: '2027-05-12',
  ...more,
});

describe('meeting time finder', () => {
  // Computed by a separate Python implementation on zoneinfo.
  it('agrees with the reference ranking', () => {
    for (const [inputs, want] of cases as any[]) {
      const o = run(formula, inputs);
      expect(o.ranked).toHaveLength(want.length);
      o.ranked.forEach((r: any, k: number) => {
        expect([r.start, r.inside, r.outside]).toEqual([want[k][0], want[k][2], want[k][3]]);
        expect(r.score).toBeCloseTo(want[k][1], 3);
      });
    }
  });

  it('finds the only shared hour across a half-hour zone', () => {
    // 13:30-14:30 UTC is 19:00-20:00 in Kolkata.
    const o = run(
      formula,
      pair(
        { zone: 'UTC', start: '13:30', end: '20:00' },
        { zone: 'Asia/Kolkata', start: '12:00', end: '20:00' },
        { step: 'm60' },
      ),
    );
    expect(o.best).toBe('2027-05-12T13:30');
    expect(o.inside).toBe(2);
    expect(o.overlap).toEqual([{ start: '2027-05-12T13:30', end: '2027-05-12T14:30' }]);
  });

  it('carries a Friday night shift into Saturday', () => {
    const o = run(
      formula,
      pair(
        { zone: 'UTC', start: '22:00', end: '04:00', days: 'Fri' },
        { zone: 'UTC', start: '02:00', end: '08:00', days: 'Sat' },
        { date: '2027-05-15', duration: 7200 },
      ),
    );
    expect(o.best).toBe('2027-05-15T02:00');
    expect(o.score).toBe(100);
  });

  it('follows daylight saving', () => {
    const q = (date: string) =>
      run(formula, pair({ zone: 'America/New_York' }, { zone: 'Europe/London' }, { date }))
        .overlap[0];
    expect(q('2027-03-10')).toEqual({ start: '2027-03-10T09:00', end: '2027-03-10T12:00' });
    expect(q('2027-03-17')).toEqual({ start: '2027-03-17T09:00', end: '2027-03-17T13:00' });
  });

  it('reports days off and handles odd names', () => {
    const o = run(
      formula,
      pair(
        { name: 'constructor', zone: 'UTC' },
        { name: 'Meeting', zone: 'UTC' },
        { date: '2027-05-16' },
      ),
    );
    expect(o.score).toBe(0);
    expect(o.everyone[0].status).toBe('Day off');
    expect(o.timeline[0].name).not.toBe('Meeting');
  });

  it('refuses bad input', () => {
    expect(
      refusal(formula, pair({ zone: 'UTC' }, { zone: 'UTC' }, { date: '2041-01-01' })),
    ).toContain('2025');
    expect(refusal(formula, pair({ zone: 'UTC', days: ',,' }, { zone: 'UTC' }))).toContain(
      'weekday',
    );
    expect(refusal(formula, { people: [{ zone: 'UTC' }], date: '2027-05-12' })).toContain(
      'at least 2',
    );
  });
});
