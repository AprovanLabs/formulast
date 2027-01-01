import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

// 2027-03-01 is a Monday.
const BASE = Date.UTC(2027, 2, 1);
const at = (m: number) => new Date(BASE + m * 60000).toISOString().slice(0, 16);
const clock = (m: number) => at(m).slice(11, 16);

function rng(seed: number) {
  let s = seed;
  return (n: number) => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return Math.floor((s / 2147483648) * n);
  };
}

describe('common free time', () => {
  it('matches a minute-by-minute brute force', () => {
    const r = rng(7);
    const STEP = 15;
    for (let c = 0; c < 60; c++) {
      const n = 1 + r(5);
      const people = Array.from({ length: n }, (_, k) => `p${k}`);
      const lo = r(20) * STEP;
      const hi = lo + (40 + r(300)) * STEP;
      const a = r(24) * 60;
      const b = r(4) ? r(48) * 30 : a;
      const every = r(2) === 0;
      const need = 1 + r(n);
      const len = (1 + r(8)) * STEP;
      const pad = r(3) ? 0 : STEP;
      const must = r(3) ? -1 : r(n);
      const busy = Array.from({ length: r(14) }, () => {
        const s = r(400) * STEP;
        return { p: r(n), s, e: s + (1 + r(20)) * STEP };
      });

      // Brute force over 15-minute cells.
      const cells = (hi - lo) / STEP;
      const shiftAt = (m: number) => {
        const len1 = b > a ? b - a : b - a + 1440;
        for (const d of [Math.floor(m / 1440) - 1, Math.floor(m / 1440)]) {
          const wd = ((d % 7) + 7) % 7;
          if ((every || wd < 5) && m >= d * 1440 + a && m < d * 1440 + a + len1) return true;
        }
        return false;
      };
      const open = Array.from({ length: cells }, (_, k) => shiftAt(lo + k * STEP));
      const free = people.map((_, p) =>
        open.map((o, k) => {
          const m = lo + k * STEP;
          return o && !busy.some((x) => x.p === p && x.s - pad <= m && m < x.e + pad);
        }),
      );
      const want: unknown[] = [];
      const L = len / STEP;
      for (let k = 0; k + L <= cells; ) {
        const who = people.map((_, p) => p).filter((p) => free[p].slice(k, k + L).every(Boolean));
        if (who.length >= need && (must < 0 || who.includes(must))) {
          let e = k;
          while (e < cells && who.every((p) => free[p][e])) e++;
          want.push([at(lo + k * STEP), at(lo + e * STEP), who.map((p) => people[p]).join(', ')]);
          k = e;
        } else k++;
      }

      const o = run(formula, {
        people,
        busy: busy.map((x) => ({ person: people[x.p], start: at(x.s), end: at(x.e) })),
        from: at(lo),
        to: at(hi),
        dayStart: clock(a),
        dayEnd: clock(b),
        days: every ? 'every' : 'monFri',
        quorum: need,
        duration: len * 60,
        buffer: pad * 60,
        required: must < 0 ? [] : [people[must]],
      });
      expect(o.slots.map((s: any) => [s.start, s.end, s.who])).toEqual(want);
      o.perPerson.forEach((row: any, p: number) => {
        expect(row.free).toBe(free[p].filter(Boolean).length * STEP * 60);
      });
    }
  });

  const day = { from: '2027-03-01T09:00', to: '2027-03-01T17:00' };

  it('counts people with no busy time', () => {
    const o = run(formula, {
      ...day,
      people: ['__proto__', 'constructor'],
      busy: [{ person: 'toString' }, { person: 'CONSTRUCTOR', start: at(540), end: at(600) }],
    });
    expect(o.group).toBe(3);
    expect(o.slots[0].who).toBe('__proto__, constructor, toString');
    expect(o.earliest).toBe('2027-03-01T10:00');
  });

  it('needs the same people throughout a quorum slot', () => {
    const o = run(formula, {
      from: '2027-03-01T09:00',
      to: '2027-03-01T11:00',
      quorum: 1,
      duration: 7200,
      busy: [
        { person: 'A', start: at(540), end: at(600) },
        { person: 'B', start: at(600), end: at(660) },
      ],
    });
    expect(o.count).toBe(0);
  });

  it('joins touching all-day shifts and sorts by length', () => {
    const o = run(formula, {
      from: '2027-03-01T00:00',
      to: '2027-03-03T00:00',
      dayStart: '00:00',
      dayEnd: '00:00',
      order: 'longest',
      busy: [{ person: 'A', start: at(120), end: at(180) }],
    });
    expect(o.earliest).toBe('2027-03-01T00:00');
    expect(o.slots[0].length).toBe(45 * 3600);
  });

  it('explains an empty window', () => {
    const o = run(formula, { people: ['A'], from: '2027-03-06T09:00', to: '2027-03-07T17:00' });
    expect(o.note).toContain('No working hours');
  });

  it('names must-attend people when no slot works', () => {
    const reported = {
      people: ['A', 'B', 'C'],
      required: ['A'],
      quorum: 2,
      busy: [{ person: 'A', start: '2027-04-12T09:00', end: '2027-04-12T17:00' }],
      from: '2027-04-12T09:00',
      to: '2027-04-12T17:00',
    };
    expect(run(formula, reported).note).toBe('No 30 min stretch has A free. A must attend.');

    const off = (person: string, a: number, b: number) => ({
      person,
      start: at(a * 60),
      end: at(b * 60),
    });
    const note = (required: string[], busy: any[], quorum = 3) =>
      run(formula, { ...day, people: ['A', 'B', 'C', 'D'], required, busy, quorum }).note;
    expect(note(['A', 'B'], [off('A', 9, 17), off('B', 9, 17)])).toBe(
      'No 30 min stretch has A or B free. They must attend.',
    );
    expect(note(['A', 'B'], [off('A', 9, 13), off('B', 13, 17)])).toBe(
      'No 30 min stretch has A and B free together. They must all attend.',
    );
    expect(note(['A'], [off('A', 9, 13), off('C', 13, 17), off('D', 13, 17)])).toBe(
      'No 30 min stretch has 3 of 4 people free, including A.',
    );
    expect(note([], [off('A', 9, 17), off('B', 9, 17)])).toBe(
      'No 30 min stretch has 3 of 4 people free.',
    );
    expect(run(formula, { ...day, busy: [off('A', 9, 17)] }).note).toBe(
      'No 30 min stretch has A free.',
    );
  });

  it('counts must-attend people who outnumber the quorum', () => {
    const o = run(formula, {
      ...day,
      people: ['A', 'B', 'C'],
      required: ['A', 'B'],
      quorum: 1,
    });
    expect(o.needed).toBe(2);
    expect(o.attendance).toBe('2 of 3 people');
  });

  it('refuses bad input', () => {
    expect(refusal(formula, day)).toContain('at least one person');
    expect(refusal(formula, { ...day, people: ['A', ' a '] })).toContain('twice');
    expect(refusal(formula, { ...day, busy: [{ person: 'A', start: at(0) }] })).toContain('both');
    expect(refusal(formula, { ...day, people: ['A'], to: day.from })).toContain('end after');
    expect(refusal(formula, { ...day, people: ['A'], to: '2027-09-01T00:00' })).toContain('62');
    expect(refusal(formula, { ...day, people: ['A'], required: ['B'] })).toContain('not in');
    expect(
      refusal(formula, { ...day, people: ['A'], days: 'custom', customDays: 'Funday' }),
    ).toContain('not a weekday');
  });
});
