import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const near = (got: string, want: string) =>
  expect(Math.abs(min(got) - min(want))).toBeLessThanOrEqual(2);

// Reference times from the US Naval Observatory.
it('matches USNO times for Chicago and Tokyo', () => {
  const a = run(formula, { date: '2026-06-21', latitude: 41.88, longitude: -87.63, utcOffset: -5 });
  near(a.dawn, '04:41');
  near(a.noon, '12:52');
  near(a.dusk, '21:04');
  const b = run(formula, { date: '2027-01-15', latitude: 35.68, longitude: 139.69, utcOffset: 9 });
  near(b.dawn, '06:23');
  near(b.sunrise, '06:51');
  near(b.noon, '11:50');
  near(b.sunset, '16:51');
  near(b.dusk, '17:18');
});

it('finds twilight during polar night', () => {
  const r = run(formula, { date: '2026-12-21', latitude: 69.65, longitude: 18.96, utcOffset: 1 });
  near(r.dawn, '09:31');
  near(r.dusk, '13:53');
});

it('keeps the worked examples within two minutes of almanac times', () => {
  const cases = [
    [{ date: '2026-06-21', latitude: 41.88, longitude: -87.63, utcOffset: -5 }, 316, 1229],
    [{ date: '2026-12-21', latitude: -33.87, longitude: 151.21, utcOffset: 11 }, 341, 1205],
    [{ date: '2026-03-20', latitude: 51.48, longitude: 0, utcOffset: 0 }, 363, 1093],
  ] as const;
  for (const [inputs, rise, set] of cases) {
    const r = run(formula, inputs);
    expect(Math.abs(r.sunriseMinutes - rise)).toBeLessThanOrEqual(2);
    expect(Math.abs(r.sunsetMinutes - set)).toBeLessThanOrEqual(2);
  }
});

it('reports the events of days when polar day begins or ends', () => {
  // USNO: set 00:48, rise 01:58.
  const a = run(formula, {
    date: '2026-05-10',
    latitude: 71.29,
    longitude: -156.79,
    utcOffset: -9,
  });
  near(a.sunset, '00:48');
  near(a.sunrise, '01:58');
  expect(a.times).toBe(`Sets ${a.sunset}, rises ${a.sunrise}`);
  expect(a.daylightHours).toBeCloseTo(24 - 70 / 60, 1);

  // USNO: rise 00:42 only.
  const b = run(formula, { date: '2026-04-18', latitude: 78.2, longitude: 15.6, utcOffset: 1 });
  near(b.sunrise, '00:42');
  expect(b.sunset).toBeNull();
  expect(b.times).toBe(`Rises ${b.sunrise} and stays up`);
  expect(Math.abs(b.daylightHours * 60 - (1440 - 42))).toBeLessThanOrEqual(2);

  // USNO: set 23:36 only.
  const c = run(formula, { date: '2026-07-25', latitude: 69.65, longitude: 18.96, utcOffset: 1 });
  near(c.sunset, '23:36');
  expect(c.sunrise).toBeNull();
  expect(c.times).toBe(`Up until ${c.sunset}`);
  expect(Math.abs(c.daylightHours * 60 - 1416)).toBeLessThanOrEqual(3);
});
