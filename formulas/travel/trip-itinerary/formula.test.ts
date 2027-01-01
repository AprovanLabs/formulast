import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { breakPoints, departureFor, finish, layout, type Rules, wake } from './plan';

const rules: Rules = { every: 120, pause: 15, even: false, grace: 15, perDay: 0, resume: 480 };
const trip = (stops: any[], extra = {}) =>
  run(formula, { time: '2027-06-01T22:00', stops, ...extra });

describe('trip itinerary', () => {
  it('places breaks', () => {
    expect(breakPoints(120, rules)).toEqual([]);
    expect(breakPoints(135, rules)).toEqual([]);
    expect(breakPoints(136, rules)).toEqual([120]);
    expect(breakPoints(121, { ...rules, grace: 0 })).toEqual([120]);
    expect(breakPoints(300, { ...rules, even: true })).toEqual([100, 200]);
  });

  it('wakes at the next morning start', () => {
    expect(wake(20 * 60, 360, 480)).toBe(1440 + 480);
    expect(wake(2 * 60, 360, 480)).toBe(480);
    expect(wake(3 * 60, 360, 480)).toBe(1440 + 480);
  });

  it('round-trips forward and backward planning', () => {
    const stops = [
      { place: 'A', drive: 9000, stay: 1800 },
      { place: 'B', drive: 12000 },
    ];
    const there = trip(stops);
    expect(trip(stops, { plan: 'arrive', time: there.arrival }).departure).toBe(there.departure);
  });

  it('leaves at the latest morning start that arrives in time over nights', () => {
    const legs = [
      { drive: 480, stay: 1500, night: false },
      { drive: 500, stay: 0, night: true },
      { drive: 200, stay: 0, night: false },
    ];
    const pieces = layout(legs, { ...rules, perDay: 480 });
    for (let target = 100000; target < 101440; target += 97) {
      const d = departureFor(pieces, target, 480);
      expect(d % 1440).toBe(480);
      expect(finish(pieces, d, 480)).toBeLessThanOrEqual(target);
      expect(finish(pieces, d + 1440, 480)).toBeGreaterThan(target);
    }
  });

  it('keeps backward plans with long overnight stays off the night', () => {
    const back = (stay: number, more = {}, overnight = true) =>
      trip(
        [
          { place: 'Hotel', drive: 18000, stay, overnight },
          { place: 'Venue', drive: 10800 },
        ],
        { plan: 'arrive', time: '2027-06-10T14:00', ...more },
      );
    const o = back(28800);
    expect([o.departure, o.arrival]).toEqual(['2027-06-09T08:00', '2027-06-10T11:15']);
    for (const hours of [7, 8, 12, 16, 20, 24, 40]) {
      for (const t of [back(hours * 3600), back(hours * 3600, { perDay: 18000 }, false)]) {
        expect(t.departure).toMatch(/T08:00$/);
        expect(t.arrival <= '2027-06-10T14:00').toBe(true);
      }
    }
  });

  it('handles the shortest trip, duplicates, and odd names', () => {
    const o = trip([{ place: '__proto__', drive: 60, stay: 600, overnight: true }]);
    expect(o.total).toBe(60);
    expect(o.notes).toContain('left out');
    const d = trip(
      ['Home', 'home', 'Home (stop 2)', 'constructor'].map((place) => ({ place, drive: 600 })),
    );
    expect(new Set(d.timeline.map((t: any) => t.leg.toLowerCase())).size).toBe(4);
  });

  it('ends the day at a stop reached exactly at the limit', () => {
    const o = trip(
      [
        { place: 'A', drive: 4 * 3600 },
        { place: 'B', drive: 3600 },
      ],
      { time: '2027-06-01T08:00', perDay: 4 * 3600, breaks: 'none' },
    );
    expect(o.itinerary[0].leave).toBe('2027-06-02T08:00');
    expect(o.arrival).toBe('2027-06-02T09:00');
  });

  it('ends an overnight stay at the later of the stay and the morning start', () => {
    const stops = (stay: number, overnight = true) => [
      { place: 'Hotel', drive: 21600, stay, overnight },
      { place: 'Home', drive: 7200 },
    ];
    const at = (stay: number, more = {}, overnight = true) =>
      trip(stops(stay, overnight), { time: '2027-06-01T08:00', breaks: 'none', ...more });
    const long = at(86400);
    expect(long.itinerary[0].leave).toBe('2027-06-02T14:00');
    expect(long.notes).toContain('stay ends');
    expect(at(3600).itinerary[0].leave).toBe('2027-06-02T08:00');
    expect(at(86400, { perDay: 6 * 3600 }, false).itinerary[0].leave).toBe('2027-06-02T14:00');
    const back = at(86400, { plan: 'arrive', time: '2027-06-02T16:00' });
    expect(back.departure).toBe('2027-06-01T08:00');
  });

  it('fits the largest trip', () => {
    const o = run(formula, { time: '2027-06-01T08:00', ...(formula.spec.probes![0] as any) });
    expect(o.calendar.length).toBeLessThanOrEqual(50000);
    expect(o.notes.length).toBeLessThanOrEqual(2000);
  });

  it('refuses impossible trips', () => {
    expect(
      refusal(formula, { time: '2027-06-01T08:00', stops: [{ place: '', drive: 600 }] }),
    ).toContain('name');
    const far = Array.from({ length: 6 }, () => ({ place: 'X', drive: 86400 }));
    expect(refusal(formula, { time: '2027-06-01T08:00', stops: far })).toContain('120 hours');
  });
});
