import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const base: Record<string, any> = {
  start: '2027-03-01T23:00',
  items: [
    { topic: 'One', length: 1800, owner: 'constructor' },
    { topic: '', length: 900, kind: 'break' },
    { topic: 'Two, three', length: 2700, owner: '__proto__' },
  ],
};

describe('agenda builder', () => {
  it('runs past midnight', () => {
    const o = run(formula, base);
    expect(o.finish).toBe('2027-03-02T00:30');
    expect(o.schedule[1].topic).toBe('Break');
    expect(o.owners.map((x: any) => x.owner)).toEqual(['__proto__', 'constructor']);
  });

  it('marks items past the target', () => {
    const o = run(formula, { ...base, target: '2027-03-01T23:20' });
    expect(o.overrun).toBe(4200);
    expect(o.schedule.map((s: any) => s.late)).toEqual([
      '10 min over',
      'After target',
      'After target',
    ]);
    expect(run(formula, { ...base, target: '2027-03-02T00:30' }).status).toBe('Ends right on time');
  });

  it('writes one event or one per item', () => {
    const one = run(formula, base).file;
    expect(one.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(one).toContain('DTEND:20270302T003000\r\n');
    const each = run(formula, { ...base, exportAs: 'each' }).file;
    expect(new Set(each.match(/UID:.*/g)).size).toBe(3);
    expect(each).toContain('SUMMARY:Two\\, three');
  });

  it('keeps elapsed time across a clock change', () => {
    const o = run(formula, {
      start: '2027-03-14T01:30',
      zone: 'America/New_York',
      items: [{ topic: 'Deploy', length: 3600 }],
    });
    expect(o.finish).toBe('2027-03-14T03:30');
    expect(o.file).toContain('DTSTART:20270314T063000Z');
    expect(o.file).toContain('DTEND:20270314T073000Z');
  });

  it('never adds an automatic break at the end or beside another', () => {
    const o = run(formula, {
      start: base.start,
      autoBreaks: true,
      breakEvery: 1800,
      items: [
        { topic: 'Long', length: 3600 },
        { kind: 'break', length: 600 },
        { topic: 'Next', length: 3600 },
      ],
    });
    expect(o.blocks).toHaveLength(3);
    expect(o.owners).toEqual([]);
  });

  it('refuses bad input', () => {
    expect(refusal(formula, { ...base, items: [{ topic: ' ', length: 600 }] })).toContain(
      'needs a topic',
    );
    expect(refusal(formula, { ...base, target: '2027-04-01T00:00' })).toContain('within a week');
  });
});
