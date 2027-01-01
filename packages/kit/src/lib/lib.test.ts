import { describe, expect, it } from 'vitest';
import { dateTimeSeconds, mean, stdev } from '../core';
import * as bytes from './bytes';
import * as clock from './clock';
import * as csv from './csv';
import * as expr from './expr';
import * as geo from './geo';
import * as money from './money';
import { random } from './random';
import * as stats from './stats';
import * as units from './units';
import * as zones from './zones';

describe('bytes', () => {
  it('round-trips UTF-8, hex, and base64', () => {
    const t = 'aé€😀';
    expect(bytes.utf8(t)).toEqual([...Buffer.from(t)]);
    expect(bytes.fromUtf8(bytes.utf8(t))).toBe(t);
    expect(bytes.fromUtf8([0xc0, 0x80])).toBeNull();
    expect(bytes.parseHex('0xde ad')).toEqual([0xde, 0xad]);
    expect(bytes.toHex([1, 255])).toBe('01ff');
    for (const s of ['', 'a', 'ab', 'abc', 'abcd']) {
      const b = bytes.utf8(s);
      expect(bytes.toBase64(b)).toBe(Buffer.from(s).toString('base64'));
      expect(bytes.toBase64(b, true)).toBe(Buffer.from(s).toString('base64url'));
      expect(bytes.fromBase64(bytes.toBase64(b, true))).toEqual(b);
    }
  });
});

describe('csv', () => {
  it('reads and writes quoted cells', () => {
    const rows = [
      ['a', 'b,c'],
      ['say "hi"', 'two\nlines'],
    ];
    expect(csv.parseCsv(csv.writeCsv(rows))).toEqual(rows);
    expect(csv.parseCsv('a;b\r\n1;\r\n')).toEqual([
      ['a', 'b'],
      ['1', ''],
    ]);
    expect(() => csv.parseCsv('"open')).toThrow(/never closes/);
  });
  it('builds grids', () => {
    const g = csv.csvGrid('name,n\nAnn,3\n007,\nBo');
    expect(g.rows).toEqual([
      ['Ann', 3],
      ['007', null],
      ['Bo', null],
    ]);
    expect(csv.numbersIn(g, csv.columnIndex(g, ' N '))).toEqual([3]);
    expect(() => csv.numbersIn(g, 0)).toThrow(/needs numbers/);
    expect(csv.gridOf(csv.records(g))).toEqual(g);
    expect(csv.matrix([[1, 2]]).columns).toEqual(['1', '2']);
  });
});

describe('clock', () => {
  it('reads and writes durations and times', () => {
    expect(clock.readDuration('1h 30m')).toBe(5400);
    expect(clock.readDuration('90')).toBe(5400);
    expect(clock.readDuration('1:30')).toBe(5400);
    expect(clock.readDuration('1:30', 1)).toBe(90);
    expect(clock.readDuration('PT1H30M')).toBe(5400);
    expect(clock.readDuration('soon')).toBeNull();
    expect(clock.writeDuration(90061)).toBe('1 d 1 h 1 min 1 s');
    expect(clock.isoDuration(5400)).toBe('PT1H30M');
    expect(clock.parseTime('2:30 pm')).toBe(52200);
    expect(clock.time12(0)).toBe('12:00 AM');
    expect(clock.addSeconds('2027-12-31T23:30', 3600)).toBe('2028-01-01T00:30');
    expect(clock.writeTime(-60)).toBe('23:59');
  });
  it('handles calendars and spans', () => {
    expect(clock.nthWeekday(2027, 11, 3, 4)).toBe('2027-11-25');
    expect(clock.addWorkdays('2027-01-01', 1)).toBe('2027-01-04');
    expect(clock.calendarSpan('2027-01-15', '2027-03-20')).toEqual({ months: 2, days: 5 });
    const a = [{ start: 0, end: 10 }];
    const b = [
      { start: 2, end: 4 },
      { start: 8, end: 12 },
    ];
    expect(clock.subtractSpans(a, b)).toEqual([
      { start: 0, end: 2 },
      { start: 4, end: 8 },
    ]);
    expect(clock.intersectSpans(a, b)[1]).toEqual({ start: 8, end: 10 });
  });
  it('writes calendar files', () => {
    const t = clock.ics([
      { title: 'Lunch, then; talk', start: '2027-03-01T12:00', description: 'é'.repeat(80) },
      { title: 'Off', start: '2027-03-02' },
    ]);
    expect(t).toContain('SUMMARY:Lunch\\, then\\; talk');
    expect(t).toContain('DTEND:20270301T130000');
    expect(t).toContain('DTEND;VALUE=DATE:20270303');
    for (const l of t.split('\r\n')) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
  });
});

describe('expr', () => {
  it.each([
    ['2 + 3 * 4', 14],
    ['2 ^ 3 ^ 2', 512],
    ['-2 ^ 2', -4],
    ['2x + 3(x - 1)', 12],
    ['200 + 10%', 220],
    ['15% of 80', 12],
    ['10 % 3', 1],
    ['5!', 120],
    ['if(x > 2 and not false_, 1, 0)', 1],
    ['x > 5 ? 1 : max(2, 7)', 7],
    ['log(8, 2) + log(100)', 5],
  ])('%s = %d', (s, want) => expect(expr.calc(s, { x: 3, false_: 0 })).toBeCloseTo(want));

  it('refuses mistakes and excess', () => {
    expect(() => expr.calc('(1 +')).toThrow(/ends too soon/);
    expect(() => expr.calc('y')).toThrow(/Unknown name/);
    expect(() => expr.calc('constructor(1)')).toThrow(/Unknown function/);
    expect(() => expr.parse('__proto__')).toThrow(/can't be used/);
    expect(() => expr.calc('1 / 0')).toThrow(/finite/);
    expect(() => expr.calc(`${'('.repeat(40)}1${')'.repeat(40)}`)).toThrow(/nested/);
    expect(() => expr.calc(`${'1+'.repeat(500)}1`)).toThrow(/too long/);
    expect(() => expr.parse('1 < 2', { logic: false })).toThrow(/not allowed/);
    const g = expr.fnOf('x * 2', 'x', { budget: expr.budget(10) });
    expect(g(2)).toBe(4);
    expect(() => [1, 2, 3, 4].map(g)).toThrow(/too much work/);
  });

  it('takes extra functions and degrees', () => {
    const functions = { twice: { args: [1, 1] as [number, number], fn: (x: number) => 2 * x } };
    expect(expr.calc('twice(sin(90))', {}, { functions, degrees: true })).toBeCloseTo(2);
  });

  it.each([
    ['3 ft * 20 in to m²', '0.46452 m^2'],
    ['5 km in miles', '3.1069 miles'],
    ['100 km/h to mph', '62.137 mph'],
    ['100 km / 2 h to km/h', '50 km/h'],
    ['5 ft 3 in to cm', '160.02 cm'],
    ['20 °C to °F', '68 °F'],
    ['$20 per hour * 8 h', '160 $'],
    ['10 N * 2 m', '20 J'],
    ['12 V / 4 ohm', '3 A'],
  ])('%s is %s', (s, want) =>
    expect(expr.showQuantity(expr.parse(s, { units: true, variables: [] }).quantity())).toBe(want),
  );

  it('catches mismatched units', () =>
    expect(() => expr.parse('3 m + 2 s', { units: true }).quantity()).toThrow(/Can't add/));

  it('reads relations, linear terms, and notepads', () => {
    const r = expr.relation('3x + 2y - 4 <= 10');
    expect(r.op).toBe('<=');
    expect(expr.linear(r.left)).toEqual({ constant: -4, terms: { x: 3, y: 2 } });
    expect(() => expr.linear(expr.parse('x * y'))).toThrow(/linear/);
    const lines = expr.notepad('a = 4\na * 2 # note\n2\ntotal\n\nnope');
    expect(lines.map((l) => l.result?.value ?? l.error)).toEqual([
      4,
      8,
      2,
      10,
      expect.stringMatching(/Unknown name/),
    ]);
  });
});

describe('other helpers', () => {
  it('computes money', () => {
    expect(money.payment(300000, 0.005, 360)).toBeCloseTo(1798.65, 2);
    expect(money.irr([-100, 110])).toBeCloseTo(0.1, 8);
    expect(money.npv(0.1, [-100, 110])).toBeCloseTo(0, 8);
    expect(money.allocate(100, [1, 1, 1])).toEqual([33.34, 33.33, 33.33]);
    expect(money.moneyText(5, 'EUR')).toBe('€5.00');
  });
  it('repeats draws', () => {
    const [a, b] = [random(7), random(7)];
    expect(a.shuffle([1, 2, 3, 4])).toEqual(b.shuffle([1, 2, 3, 4]));
    const xs = Array.from({ length: 5000 }, () => a.normal(10, 2));
    expect(mean(xs)).toBeCloseTo(10, 0);
    expect(stdev(xs)).toBeCloseTo(2, 0);
    expect(a.weighted([0, 5, 0])).toBe(1);
  });
  it('evaluates distributions', () => {
    expect(stats.normCdf(1.96)).toBeCloseTo(0.975, 4);
    expect(stats.tInv(0.975, 10)).toBeCloseTo(2.2281, 3);
    expect(stats.chi2Inv(0.95, 1)).toBeCloseTo(3.8415, 3);
    expect(stats.fInv(0.95, 5, 10)).toBeCloseTo(3.3258, 3);
    expect(stats.binomPmf(5, 10, 0.5)).toBeCloseTo(0.24609, 4);
    expect(stats.poissonTails(2, 3)[0]).toBeCloseTo(0.42319, 4);
  });
  it('navigates', () => {
    const a = { lat: 51.5, lon: -0.12 };
    const b = { lat: 40.7, lon: -74 };
    expect(geo.distance(a, b) / 1000).toBeCloseTo(5570, -2);
    const c = geo.destination(a, geo.bearing(a, b), geo.distance(a, b));
    expect(geo.distance(b, c)).toBeLessThan(1);
    expect(geo.compass(95)).toBe('E');
  });
  it('converts units', () => {
    expect(units.convert(1, 'mi', 'km')).toBeCloseTo(1.609344);
    expect(units.convert(212, '°F', '°C')).toBeCloseTo(100);
    expect(units.convert(36, 'km/h', 'm/s')).toBeCloseTo(10);
    expect(units.convert(1, 'kWh', 'MJ')).toBeCloseTo(3.6);
    expect(() => units.convert(1, 'kg', 'm')).toThrow(/Can't convert/);
  });
});

describe('zones', () => {
  const at = dateTimeSeconds;
  it('applies daylight saving', () => {
    expect(zones.offsetAt('America/Chicago', at('2027-01-15T12:00'))).toBe(-6 * 3600);
    expect(zones.offsetAt('America/Chicago', at('2027-07-15T12:00'))).toBe(-5 * 3600);
    expect(zones.abbrAt('Europe/Paris', at('2027-07-15T12:00'))).toBe('CEST');
    expect(zones.isSummerTime('Australia/Sydney', at('2027-01-15T12:00'))).toBe(true);
    expect(zones.convertZone('2027-03-20T12:00', 'America/New_York', 'Europe/London')).toBe(
      '2027-03-20T16:00',
    );
    expect(zones.transitions('Europe/London', 2027)).toHaveLength(2);
    expect(zones.offsetText(19800)).toBe('UTC+05:30');
  });
  it('settles gaps and overlaps', () => {
    const gap = zones.toUtc('2027-03-14T02:30', 'America/New_York');
    expect(gap.kind).toBe('gap');
    expect(zones.toLocal(gap.utc, 'America/New_York')).toBe('2027-03-14T03:30');
    expect(zones.toUtc('2027-11-07T01:30', 'America/New_York')).toEqual({
      utc: at('2027-11-07T05:30'),
      kind: 'overlap',
    });
  });
  it('refuses unknown zones and far years', () => {
    expect(zones.zoneName('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(() => zones.offsetAt('Mars/Base', at('2027-01-01T00:00'))).toThrow(/Unknown/);
    expect(() => zones.toUtc('1990-01-01T00:00', 'UTC')).toThrow(/cover/);
    for (const z of zones.zoneNames())
      expect(Math.abs(zones.offsetAt(z, at('2030-06-01T00:00')))).toBeLessThanOrEqual(14 * 3600);
  });
});
