import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import cases from './rrule.cases.json';

const unfold = (t: string) => t.replace(/\r\n /g, '').split('\r\n');
const unesc = (t: string) => t.replace(/\\([\\;,nN])/g, (_, c) => (/n/i.test(c) ? '\n' : c));
const prop = (t: string, k: string) =>
  unfold(t)
    .filter((l) => l.startsWith(`${k}:`) || l.startsWith(`${k};`))
    .map((l) => l.slice(l.indexOf(':') + 1));
const ev = { title: 'Sync', start: '2027-02-03T10:00' };

describe('calendar file', () => {
  // Counted with python-dateutil.
  it('counts repeats as the rule expands', () => {
    for (const [inputs, n, last] of cases as any[]) {
      const o = run(formula, inputs);
      expect([o.occurrences, o.lastDate]).toEqual([n, last]);
    }
  });

  it('escapes and folds text', () => {
    const description = `One, two; three\\four\n${'Grüße 🎉 日本語 '.repeat(20)}`.trim();
    const o = run(formula, {
      events: [{ ...ev, title: 'A, B; C', description }],
      name: 'END:VCALENDAR',
    });
    for (const line of o.file.split('\r\n'))
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(prop(o.file, 'SUMMARY')).toEqual(['A\\, B\\; C']);
    expect(unesc(prop(o.file, 'DESCRIPTION')[0])).toBe(description);
    expect(prop(o.file, 'X-WR-CALNAME')).toEqual(['END:VCALENDAR']);
  });

  it('cannot be injected through text', () => {
    const o = run(formula, { events: [{ ...ev, description: 'x\r\nEND:VEVENT\u0007' }] });
    expect(unfold(o.file).filter((l) => l === 'END:VEVENT')).toHaveLength(1);
    expect(o.file).not.toContain('\u0007');
  });

  it('gives stable, distinct UIDs', () => {
    const a = prop(run(formula, { events: [ev, ev] }).file, 'UID');
    const b = prop(run(formula, { events: [{ ...ev, title: 'Other' }] }).file, 'UID');
    expect(new Set([...a, ...b]).size).toBe(3);
    expect(prop(run(formula, { events: [ev] }).file, 'UID')[0]).toBe(a[0]);
  });

  it('writes floating, UTC, and zoned times', () => {
    expect(run(formula, { events: [ev] }).file).toContain('DTSTART:20270203T100000\r\n');
    const utc = run(formula, { events: [ev], zone: 'UTC' }).file;
    expect(utc).toContain('DTSTART:20270203T100000Z');
    expect(utc).not.toContain('VTIMEZONE');
    const o = run(formula, {
      events: [ev, { ...ev, title: '__proto__' }],
      zone: 'Europe/Paris',
      perEvent: [{ event: '__PROTO__', zone: 'Asia/Tokyo' }],
    });
    expect(prop(o.file, 'TZID')).toEqual(['Europe/Paris', 'Asia/Tokyo']);
    expect(o.file).toContain('DTEND;TZID=Asia/Tokyo:20270203T110000');
  });

  it('writes all-day ends exclusively', () => {
    const o = run(formula, {
      allDay: [{ title: 'Trip', start: '2027-12-30', end: '2027-12-31' }],
      repeat: 'yearly',
      ends: 'until',
      until: '2030-01-01',
    });
    expect(o.file).toContain('DTEND;VALUE=DATE:20280101');
    expect(o.details[0].rrule).toBe('FREQ=YEARLY;UNTIL=20300101');
  });

  it('handles open-ended and skipping repeats', () => {
    const o = run(formula, {
      allDay: [{ title: 'Close', start: '2027-01-31' }],
      repeat: 'monthly',
      ends: 'never',
    });
    expect(o.occurrences).toBeNull();
    expect(o.preview[1].at).toBe('2027-03-31');
    expect(o.notes[0]).toContain('skip');
  });

  it('notes skipped clock times', () => {
    const o = run(formula, {
      events: [{ title: 'x', start: '2027-03-14T02:30' }],
      zone: 'America/New_York',
    });
    expect(o.notes[0]).toContain('does not exist');
  });

  it('refuses bad input', () => {
    const no = (x: any) => refusal(formula, x);
    expect(no({ events: [{ ...ev, end: ev.start }] })).toContain('end after');
    expect(no({ events: [{ ...ev, title: ' ' }] })).toContain('title');
    expect(no({ allDay: [{ title: 'x', start: '2027-02-02', end: '2027-02-01' }] })).toContain(
      'before',
    );
    expect(no({ events: [ev], repeat: 'daily', ends: 'until' })).toContain('last date');
    expect(no({ events: [ev], repeat: 'daily', ends: 'until', until: '2027-01-01' })).toContain(
      'before it starts',
    );
    expect(no({ events: [ev], perEvent: [{ event: 'nope' }] })).toContain('No event');
    expect(no({ events: [ev], perEvent: [{ event: 'Sync', count: 3 }] })).toContain('repeats');
    expect(no({ events: [{ ...ev, start: '2040-01-01T10:00' }], zone: 'Asia/Tokyo' })).toContain(
      '2035',
    );
    expect(
      no({
        events: [{ title: 'x', start: '2027-03-14T02:30', end: '2027-03-14T03:15' }],
        zone: 'America/New_York',
      }),
    ).toContain('clock change');
  });
});
