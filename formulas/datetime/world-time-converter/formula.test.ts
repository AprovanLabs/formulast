import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import cases from './zoneinfo.cases.json';

describe('world time converter', () => {
  // Computed with Python zoneinfo on IANA 2026f.
  it('agrees with zoneinfo, including gaps and overlaps', () => {
    for (const [at, from, repeated, kind, unix, rows] of cases as any[]) {
      const o = run(formula, { at, from, repeated, to: rows.map((r: any) => ({ zone: r[0] })) });
      expect([o.adjustment, o.unix]).toEqual([kind, unix]);
      expect(
        o.details.map((d: any, k: number) => [
          d.zone,
          d.local,
          o.times[k].abbr,
          d.offsetSeconds,
          d.dayShift,
        ]),
      ).toEqual(rows);
      if (kind !== 'exact')
        expect(o.notes[0]).toMatch(kind === 'gap' ? /does not exist/ : /happens twice/);
    }
  });

  const base = {
    at: '2027-03-14T12:00',
    from: 'America/New_York',
    to: [{ zone: 'Europe/London' }],
  };

  it('lists 23 hours on the day clocks go forward', () => {
    const o = run(formula, base);
    expect(o.hourly.labels).toHaveLength(23);
    expect(o.hourly.labels.slice(1, 3)).toEqual(['01:00', '03:00']);
    expect(o.hourly.rows[22]).toEqual(['03:00 (+1)']);
    expect(o.notes.join(' ')).toContain('already applied');
    expect(o.notes.join(' ')).toContain('London: clocks go forward 1 h at 01:00 on Sun Mar 28');
  });

  it('starts the day after a skipped midnight', () => {
    const o = run(formula, { ...base, at: '2027-09-05T12:00', from: 'America/Santiago' });
    expect(o.hourly.labels[0]).toBe('01:00');
    expect(o.hourly.labels).toHaveLength(23);
  });

  it('tells repeated places apart and accepts aliases', () => {
    const o = run(formula, {
      ...base,
      from: 'US/Eastern',
      to: [
        { zone: 'Asia/Calcutta', label: '__proto__' },
        { zone: 'Asia/Kolkata', label: '__proto__' },
      ],
    });
    expect(o.times.map((t: any) => t.place)).toEqual(['__proto__', '__proto__ (2)']);
    expect(o.details[0].zone).toBe('Asia/Kolkata');
  });

  it('works at both ends of the supported years', () => {
    run(formula, {
      at: '2025-01-01T00:00',
      from: 'Pacific/Kiritimati',
      to: [{ zone: 'Pacific/Pago_Pago' }],
    });
    run(formula, {
      at: '2035-12-31T23:59',
      from: 'Pacific/Pago_Pago',
      to: [{ zone: 'Europe/Paris' }],
    });
  });

  it('refuses unknown zones and far dates', () => {
    expect(refusal(formula, { ...base, from: 'Mars/Olympus' })).toContain('time zone');
    expect(refusal(formula, { ...base, at: '2024-12-31T12:00' })).toContain('2025 to 2035');
  });
});
