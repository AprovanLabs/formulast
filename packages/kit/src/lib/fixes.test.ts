import { describe, expect, it } from 'vitest';
import { LIMITS } from '../core/fields';
import { ics } from './clock';
import { csvGrid, gridCsv, inertCell, parseCsv, writeCsv } from './csv';
import { budget, calc, fnOf, linear, notepad, parse, print, showQuantity } from './expr';
import { gammaTails, poissonPmf, poissonTails } from './stats';
import { convert, spinPower } from './units';
import { abbrAt, installZones, offsetAt, toLocal, transitions, zoneName, zoneNames } from './zones';
import { TZ_LINKS } from './zones-data';

const q = (s: string, degrees = false) =>
  showQuantity(parse(s, { units: true, variables: [], degrees }).quantity());

describe('linear', () => {
  it.each([
    'if(x > 10, 5, x)',
    'min(x, 10)',
    'max(x, -5)',
    'abs(x + 5)',
    'if(x > 100, 1000000, 0) + 3x',
    'if(x > 5, 0, 1) * 100',
    'x / y',
    'x ^ 2',
  ])('refuses %s', (s) => expect(() => linear(parse(s))).toThrow(/linear/));

  it('reads coefficients from the tree', () => {
    expect(linear(parse('3toString + 2y'))).toEqual({ constant: 0, terms: { toString: 3, y: 2 } });
    expect(linear(parse('-(2x - 4) / 2 + sqrt(9) * y + 50% * z'))).toEqual({
      constant: 2,
      terms: { x: -1, y: 3, z: 0.5 },
    });
    expect(linear(parse('avg(x, y) + x'))).toEqual({ constant: 0, terms: { x: 1.5, y: 0.5 } });
    expect(linear(parse('x + 10%')).terms.x).toBeCloseTo(1.1);
    expect(linear(parse('2x', { degrees: true })).terms).toEqual({ x: 2 });
  });
});

describe('chained comparisons', () => {
  it('hold when every link holds', () => {
    const inside = fnOf('if(0<x<2,1,0)');
    expect([-3, 1, 3].map(inside)).toEqual([0, 1, 0]);
    expect(calc('3 > 2 > 1')).toBe(1);
    expect(calc('1 < 5 < 3')).toBe(0);
    expect(calc('0 <= 1 < 2 <= 2')).toBe(1);
    expect(calc('not 1 < 5 < 3')).toBe(1);
    expect(calc('(1 < 2) == 1')).toBe(1);
    expect(calc(print(parse('0 < 1 < 2').ast))).toBe(1);
    let deep = 'x';
    for (let i = 0; i < 14; i++) deep = `0<(${deep})<1`;
    expect(() => parse(deep)).toThrow(/too long|nested/);
  });
});

describe('unit expressions', () => {
  it.each([
    ['20 °C > 50 °F', '1'],
    ['0 °C == 32 °F', '1'],
    ['max(20 °C, 50 °F)', '20 °C'],
    ['avg(20 °C, 68 °F)', '20 °C'],
    ['min(0 °C, 20 °F)', '-6.6667 °C'],
    ['100 °F - 20 °C', '32 °F'],
    ['20 °C + 9 °F', '25 °C'],
    ['30 °C - 20 °C', '10 °C'],
    ['30 °C - 20 °C to °F', '18 °F'],
    ['30 °C - 20 °C to K to °F', '18 °F'],
    ['(310 K to °C) - (300 K to °C) to °F', '18 °F'],
    ['(30 °C to K) - (20 °C to K) to °F', '18 °F'],
    ['300 K - 10 K to °C', '16.85 °C'],
    ['20 °C + 5 K', '25 °C'],
    ['5 K + 20 °C', '25 °C'],
    ['20 °C - 10 K', '10 °C'],
    ['(30 °C - 20 °C) > 5 °C', '1'],
    ['(30 °C - 20 °C) == 10 °C', '1'],
    ['max(30 °C - 20 °C, 5 °C)', '10 °C'],
    ['max(5 °C, 30 °C - 20 °C)', '10 °C'],
    ['avg(30 °C - 20 °C, 20 °C)', '15 °C'],
    ['sum(30 °C - 20 °C, 18 °F)', '20 °C'],
    ['100 °F - 20 °C to °C', '17.778 °C'],
    ['20 °C + (30 °C - 20 °C) to °F', '86 °F'],
    ['(30 °C - 20 °C) + 20 °C to °F', '86 °F'],
    ['30 °C - (30 °C - 20 °C) to °F', '68 °F'],
    ['1 m / 9.81 m/s^2', '0.10194 s^2'],
    ['100 km / 50 km/h', '7,200 s'],
    ['100 km / 50 km/h to h', '2 h'],
    ['2 pi sqrt(1 m / 9.81 m/s^2)', '2.0061 s'],
    ['2 * 1 h 30 min', '3 h'],
    ['3 * 5 ft 3 in to in', '189 in'],
    ['-5 ft 3 in to in', '-63 in'],
    ['2 h 30 min 15 s to s', '9,015 s'],
    ['4200 J/kg·K * 2 kg * 1 K to J', '8,400 J'],
    ['4200 J/(kg K) to J/(kg K)', '4,200 J/(kg·K)'],
    ['1/2 L to mL', '500 mL'],
    ['1 1/2 L to mL', '1,500 mL'],
    ['1 m in in', '39.37 in'],
    ['20 in in cm', '50.8 cm'],
    ['100 $ + 10%', '110 $'],
    ['100 $', '100 $'],
    ['100 $ - 5 $', '95 $'],
    ['100 $ - 10%', '90 $'],
    ['(2 + 3) $ - 1 $', '4 $'],
    ['$-5 + $2', '-3 $'],
    ['10% of $20', '2 $'],
    ['10 m/(s)^2', '10 m/s^2'],
    ['3 kg/(m*s)^2', '3 kg/(m·s)^2'],
    ['5 W/(m K)^2 to W/(m K)^2', '5 W/((m·K)^2)'],
    ['1/20 ms to Hz', '50 Hz'],
    ['10 km/h·h to km', '10 km'],
    ['cbrt(-8 m^3)', '-2 m'],
    ['60 rpm / 1 Hz', '1'],
    ['(60 rpm)^1 to Hz', '1 Hz'],
    ['sqrt((60 rpm)^2) to Hz', '1 Hz'],
    ['1 / 60 rpm', '1 s'],
    ['(60 rpm)^-1', '1 s'],
    ['1 / (1 / 60 rpm) to rpm', '60 rpm'],
    ['1/(1 s) to rpm', '60 rpm'],
    ['1/(2 s) to rev/min', '30 rev/min'],
    ['60 rpm to 1/s to Hz', '1 Hz'],
    ['1 Hz^2 to rpm^2', '3,600 rpm^2'],
    ['60 W/Hz to W/rpm', '1 W/rpm'],
    ['2*pi*50 Hz to rad/s', '314.16 rad/s'],
    ['50 Hz * 2*pi to rad/s', '314.16 rad/s'],
    ['tau * 50 Hz to rad/s', '314.16 rad/s'],
    ['2*pi*50 Hz to Hz', '50 Hz'],
    ['1/(2*pi*50 Hz)', '0.0031831 s'],
    ['3 Hz * 2 s to rev', '6 rev'],
    ['60 rpm to rad/s', '6.2832 rad/s'],
    ['2 rev/s to rpm', '120 rpm'],
    ['60 rpm to Hz', '1 Hz'],
    ['60 rpm to rev/min', '60 rev/min'],
    ['1 Hz to rpm', '60 rpm'],
    ['10 rev/s to Hz', '10 Hz'],
    ['100 N*m * 3000 rpm to kW', '31.416 kW'],
    ['1 m < 200 cm < 3 m', '1'],
  ])('%s is %s', (s, want) => expect(q(s)).toBe(want));

  it('applies degrees once', () => {
    expect(q('sin(30 deg)', true)).toBe('0.5');
    expect(q('sin(30)', true)).toBe('0.5');
    expect(q('asin(0.5) to deg', true)).toBe('30 deg');
    expect(q('asin(0.5)', true)).toBe('30');
    expect(q('sin(asin(0.5))', true)).toBe('0.5');
    expect(q('30 deg + asin(0.5)', true)).toBe('60 deg');
    expect(q('asin(0.5) + 30 deg', true)).toBe('60');
    expect(q('asin(0.5) == 30 deg', true)).toBe('1');
    expect(q('max(asin(0.5), 40 deg)', true)).toBe('40');
    expect(q('60 deg / asin(0.5)', true)).toBe('2');
    expect(q('sin(pi/6 rad)', true)).toBe('0.5');
    expect(q('sin(2 * (pi/12 rad))', true)).toBe('0.5');
    expect(q('sin(abs(pi/6 rad))', true)).toBe('0.5');
    expect(q('sin(2*pi*1 Hz*0.25 s)', true)).toBe('1');
  });

  it('refuses to subtract a temperature from a difference', () => {
    expect(() => q('300 K - 20 °C')).toThrow(/temperature first/);
  });

  it('converts between cycles and turns', () => {
    expect(convert(1, 'rpm', 'rev/min')).toBeCloseTo(1);
    expect(convert(60, 'rpm', 'rad/s')).toBeCloseTo(2 * Math.PI);
    expect(convert(2, 'rev/s', 'rpm')).toBeCloseTo(120);
    expect(convert(60, 'rpm', 'Hz')).toBeCloseTo(1);
    expect(convert(60, 'W/Hz', 'W/rpm')).toBeCloseTo(1);
    expect(convert(1, 'Hz^2', 'rpm^2')).toBeCloseTo(3600);
    expect(convert(1, '1/rpm', '1/Hz')).toBeCloseTo(60);
    expect([spinPower('rpm'), spinPower('W/Hz'), spinPower('Hz^2')]).toEqual([1, -1, 2]);
  });
});

describe('work limits', () => {
  it('charges more for units and bounds notes and grids', () => {
    const spent = (units: boolean) => {
      const b = budget();
      parse('x * 3 / 2', { units, budget: b }).evaluate({ x: 1 });
      return LIMITS.exprSteps - b.left;
    };
    expect(spent(false)).toBe(5);
    expect(spent(true)).toBeGreaterThanOrEqual(15);
    const many = Array.from({ length: 1000 }, (_, i) => `a${i}=1`).join('\n');
    expect(() => notepad(many)).toThrow(/500 lines/);
    const lines = notepad('a = 1\nb = 2\nc = 3', { budget: budget(100) });
    expect(lines[2].error).toMatch(/too much work/);
    const wide = `${Array.from({ length: 500 }, (_, i) => `c${i}`).join(',')}\n${'1\n'.repeat(200)}`;
    expect(() => csvGrid(wide)).toThrow(/cells/);
  });
  it('keeps a variable named total', () => {
    expect(notepad('total = 4\n\ntotal')[1].result?.value).toBe(4);
  });
});

describe('remainders and percentages', () => {
  const v = (s: string) => calc(s, { a: 10, b: 3 });
  it.each([
    ['a % (b + 1)', 2],
    ['a%(b+1)', 2],
    ['a % -3', 1],
    ['a % -b', 1],
    ['a % √16', 2],
    ['a % b', 1],
    ['10% - 3', -2.9],
    ['10% -3', -2.9],
    ['10 % - 3', -2.9],
    ['200 - 10%', 180],
    ['(50%) * 4', 2],
    ['50% of (a)', 5],
  ])('%s = %d', (s, want) => expect(v(s)).toBeCloseTo(want));
});

describe('calendars and zones', () => {
  const uid = (t: string) => /UID:(.*)/.exec(t)![1];
  const at = '2027-01-04T09:00';
  it('gives events distinct, stable IDs', () => {
    const a = ics([{ title: 'Dentist', start: at }]);
    expect(uid(a)).not.toBe(uid(ics([{ title: 'Team standup', start: at }])));
    expect(uid(a)).not.toBe(uid(ics([{ title: 'Dentist', start: at }], { name: 'Work' })));
    expect(uid(a)).toBe(uid(ics([{ title: 'Dentist', start: at }])));
    const twice = ics([
      { title: 'A', start: at },
      { title: 'A', start: at },
    ]);
    expect(new Set(twice.match(/UID:.*/g)).size).toBe(2);
    expect(uid(ics([{ title: 'A', start: at, uid: 'mine@x' }]))).toBe('mine@x');
  });
  it('describes the zone it names', () => {
    installZones();
    const t = ics([{ title: 'A', start: at }], { zone: 'America/Chicago' });
    expect(t).toContain('BEGIN:VTIMEZONE\r\nTZID:America/Chicago');
    expect(t).toContain('RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU');
    expect(t).toContain('RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU');
    expect(ics([{ title: 'A', start: at }], { zone: 'Asia/Gaza' })).toContain('RDATE:');
    expect(ics([{ title: 'A', start: at }])).not.toContain('VTIMEZONE');
  });
  it('keeps changes the yearly rule invents out of Havana', () => {
    expect(toLocal(1797336000, 'America/Havana')).toBe('2026-12-15T08:00');
    expect(abbrAt('America/Havana', 1797336000)).toBe('CDT');
    expect(transitions('America/Havana', 2026)).toHaveLength(1);
    expect(transitions('America/Havana', 2035)).toHaveLength(2);
  });
  it('keeps zone names as written', () => {
    const t = (zone: string) => ics([{ title: 'A', start: at }], { zone });
    expect(t('Eastern Standard Time')).toContain('DTSTART;TZID=Eastern Standard Time:2027');
    expect(t('(UTC-05:00) Eastern')).toContain('DTSTART;TZID="(UTC-05:00) Eastern":2027');
    expect(t('X"\r\nY')).toContain('DTSTART;TZID=XY:2027');
  });
  it('knows every IANA name', () => {
    expect(zoneName('US/Hawaii')).toBe('Pacific/Honolulu');
    expect(zoneName('US/Arizona')).toBe('America/Phoenix');
    expect(zoneName('Canada/Eastern')).toBe('America/Toronto');
    expect(zoneName('Japan')).toBe('Asia/Tokyo');
    expect(zoneName('Zulu')).toBe('UTC');
    expect(zoneName('toString')).toBeNull();
    const u = 1797336000;
    expect(offsetAt('Etc/GMT+5', u)).toBe(-5 * 3600);
    expect(offsetAt('Etc/GMT-14', u)).toBe(14 * 3600);
    expect(offsetAt('EST5EDT', u)).toBe(offsetAt('America/New_York', u));
    expect(zoneNames()).not.toContain('Etc/GMT+5');
    for (const [, n] of TZ_LINKS.split(' ').map((l) => l.split('='))) expect(zoneName(n)).toBe(n);
  });
  it('knows the names browsers report', () => {
    expect(zoneName('America/Cordoba')).toBe('America/Argentina/Cordoba');
    expect(zoneName('Pacific/Truk')).toBe('Pacific/Chuuk');
    const known = new Set(zoneNames());
    for (const z of Intl.supportedValuesOf('timeZone')) expect(known.has(zoneName(z)!)).toBe(true);
  });
});

describe('csv guards', () => {
  it('guards formulas and leaves numbers', () => {
    expect(inertCell('=1+1')).toBe("'=1+1");
    expect(inertCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(inertCell('-2+3')).toBe("'-2+3");
    for (const c of ['-5', '+1.5e3', '-$1,200.50', '-12%', '-', 'plain', -3, null])
      expect(inertCell(c)).toBe(c);
    expect(writeCsv([['=A1', 2]], ',', { safe: true })).toBe("'=A1,2");
    expect(writeCsv([['=A1', 2]])).toBe('=A1,2');
  });
});

describe('large gamma shapes', () => {
  it('stays accurate', () => {
    expect(poissonTails(1e8, 1e8)[0]).toBeCloseTo(0.5000266, 6);
    expect(poissonTails(100_050_000, 1e8)[1] / 2.871722645e-7).toBeCloseTo(1, 6);
    expect(poissonPmf(1e8, 1e8) / 3.9894228e-5).toBeCloseTo(1, 6);
    // Both methods agree where they meet.
    const [lo] = gammaTails(1e5, 1e5);
    const [hi] = gammaTails(1e5 + 1e-6, 1e5 + 1e-6);
    expect(hi).toBeCloseTo(lo, 8);
    const far = gammaTails(1e5 + 1e-6, 1e5 + 1200)[1] / gammaTails(1e5, 1e5 + 1200)[1];
    expect(far).toBeCloseTo(1, 5);
    const low = gammaTails(1e5 + 1e-6, 1e5 - 1200)[0] / gammaTails(1e5, 1e5 - 1200)[0];
    expect(low).toBeCloseTo(1, 5);
  });
});

describe('CSV rows', () => {
  it('refuses text after a closing quote', () => {
    expect(() => parseCsv('a,b\n"x"y,2')).toThrow(/Row 2 has text after a closing quote/);
    expect(() => parseCsv('"6" pipe",2')).toThrow(/closing quote/);
    expect(parseCsv('"x" ,2\n5" pipe,3')).toEqual([
      ['x', '2'],
      ['5" pipe', '3'],
    ]);
  });
  it('keeps empty rows in one column', () => {
    expect(parseCsv('\nscore\n\n4\n\n\n5\n\n')).toEqual([
      ['score'],
      [''],
      ['4'],
      [''],
      [''],
      ['5'],
    ]);
    expect(parseCsv('score\n""')).toEqual([['score'], ['']]);
    expect(parseCsv('a,b\n\n1,2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    const g = { columns: ['score'], rows: [[4], [null], [5], [null]] };
    expect(csvGrid(gridCsv(g))).toEqual(g);
    expect(writeCsv([['']])).toBe('');
  });
});
