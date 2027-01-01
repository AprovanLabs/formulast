import { addDays, dayNumber, fromDayNumber } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { CROPS } from './crops';
import formula from './formula';
import { countBack, sowFor } from './schedule';

const base = { lastFrost: '2027-04-25', firstFrost: '2027-10-20', crops: [{ crop: 'tomato' }] };
const span = (s: [number, number]) => s.map(fromDayNumber);

describe('planting schedule', () => {
  it('matches the Rutgers tomato example (May 15, 6–8 weeks)', () => {
    expect(span(sowFor(dayNumber('2027-05-15'), [6, 8]))).toEqual(['2027-03-20', '2027-04-03']);
  });

  it('matches published fall count-backs', () => {
    expect(addDays('2027-10-15', -countBack(50, 0, 14, true))).toBe('2027-07-29');
    expect(addDays('2027-10-15', -countBack(75, 0, 14, false))).toBe('2027-07-18');
    expect(addDays('2027-10-10', -countBack(37, 14, 14, false))).toBe('2027-08-06');
  });

  it('schedules every listed crop in a long season', () => {
    const keys = [...CROPS.keys()];
    for (let i = 0; i < keys.length; i += 20) {
      const crops = keys.slice(i, i + 20).map((crop) => ({ crop }));
      const o = run(formula, { lastFrost: '2027-03-01', firstFrost: '2027-11-30', crops });
      expect(o.plan).toHaveLength(crops.length);
    }
  });

  it('keeps tender harvests inside the frost-free season', () => {
    const o = run(formula, {
      ...base,
      season: 'both',
      crops: [{ crop: 'pepper' }, { crop: 'cucumber' }, { crop: 'bushBean' }],
    });
    for (const w of o.windows)
      if (w.task !== 'indoors') expect(w.end <= base.firstFrost).toBe(true);
  });

  it('writes all-day events with an exclusive end', () => {
    const o = run(formula, { ...base, crops: [{ crop: 'pea' }] });
    expect(o.calendar).toContain('DTSTART;VALUE=DATE:20270328');
    expect(o.calendar).toContain('DTEND;VALUE=DATE:20270412');
    const one = run(formula, { ...base, crops: [{ crop: 'pea' }], events: 'opening' });
    expect(one.calendar).toContain('DTEND;VALUE=DATE:20270329');
  });

  it('numbers duplicates and accepts odd names', () => {
    const o = run(formula, {
      ...base,
      crops: [{ crop: 'pea' }, { crop: 'pea', days: 60 }],
      addOwn: true,
      ownCrops: ['__proto__', 'constructor', 'Pea (2)', 'pea'].map((name) => ({ name, days: 50 })),
    });
    const names = o.plan.map((p: any) => p.crop.toLowerCase());
    expect(new Set(names).size).toBe(6);
  });

  it('skips crops that do not fit and says so', () => {
    const o = run(formula, {
      lastFrost: '2027-06-01',
      firstFrost: '2027-09-01',
      crops: [{ crop: 'sweetPotato' }, { crop: 'radish' }],
    });
    expect(o.plan).toHaveLength(1);
    expect(o.notes).toContain('Sweet potato');
    expect(o.deadlines[0].latest).toBeNull();
  });

  it('plans one crop when no separate fall planting fits', () => {
    const o = run(formula, { ...base, firstFrost: '2027-09-20', season: 'both' });
    expect(o.plan).toHaveLength(1);
    expect(o.windows.every((w: any) => w.season === 'spring')).toBe(true);
    expect(o.calendar).not.toContain('(fall)');
    expect(o.notes).toContain('no room for a separate fall planting');
    expect(o.deadlines[0].latest).toBeNull();
    // On its own, the same date is still a valid latest planting.
    expect(run(formula, { ...base, firstFrost: '2027-09-20', season: 'fall' }).plan).toHaveLength(
      1,
    );
  });

  it('starts a fall planting after the spring one', () => {
    // Latest tomato planting is 122 days before Sep 23, so May 24.
    const o = run(formula, { ...base, firstFrost: '2027-09-23', season: 'both' });
    const fall = o.windows.filter((w: any) => w.season === 'fall');
    expect(fall[0]).toMatchObject({ task: 'indoors', start: '2027-03-29', end: '2027-04-12' });
    expect(fall[1]).toMatchObject({ task: 'transplant', start: '2027-05-24', end: '2027-05-24' });
    expect(o.deadlines[0].latest).toBe('2027-05-24');
  });

  it('never overlaps spring and fall plantings for any crop', () => {
    const keys = [...CROPS.keys()];
    for (let len = 100; len <= 240; len += 20)
      for (let i = 0; i < keys.length; i += 16)
        run(formula, {
          ...base,
          firstFrost: addDays(base.lastFrost, len),
          season: 'both',
          crops: [{ crop: 'radish' }, ...keys.slice(i, i + 16).map((crop) => ({ crop }))],
        });
  });

  it('fits the largest calendar', () => {
    const o = run(formula, { ...base, ...(formula.spec.probes![0] as any) });
    expect(o.calendar.length).toBeLessThanOrEqual(50000);
  });

  it('refuses impossible input', () => {
    expect(refusal(formula, { ...base, crops: [] })).toContain('at least one crop');
    expect(refusal(formula, { ...base, firstFrost: '2029-01-01' })).toContain('one year');
    expect(
      refusal(formula, { ...base, addOwn: true, ownCrops: [{ name: ' ', days: 40 }] }),
    ).toContain('name');
  });
});
