import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const ev = (expression: string, more = {}) => run(formula, { expression, ...more });
const near = (got: number, want: number, tol = 1e-9) =>
  expect(Math.abs(got - want)).toBeLessThanOrEqual(tol * Math.max(1e-12, Math.abs(want)));

describe('agrees with pint', () => {
  it.each([
    ['5 ft 11 in to cm', 180.34],
    [`5'11" to cm`, 180.34],
    ['2 kg * 9.81 m/s^2 to N', 19.62],
    ['12 V / 4 Ω to A', 3],
    ['1 acre to ha', 0.40468564224],
    ['60 mph to knots', 52.13857451403888],
    ['1 hp to W', 745.6998715822701],
    ['2000 kcal to MJ', 8.368],
    ['10 gal/min to L/s', 0.630901964],
    ['62.4 lb/ft^3 to kg/m^3', 999.5521145351132],
    ['3000 mAh * 3.7 V to Wh', 11.1],
    ['1 GiB to MB', 1073.741824],
    ['30° to rad', 0.5235987755982988],
    ['sqrt(9 ft^2) to m', 0.9144],
    ['4186 J/(kg K) * 2 kg * 80 K to kJ', 669.76],
    ['-40 °C to °F', -40],
    ['1 ly to au', 63241.077084266275],
    ['18 g/mol to kg/mol', 0.018],
    ['1 cup to mL', 236.5882365],
    ['100 lbf ft to N m', 135.58179483314007],
    ['30 mi/gal to L/100km', 7.840486111111108],
    ['2 pi sqrt(1 m / 9.81 m/s^2)', 2.0060666807106475],
    ['1 atm in kPa', 101.325],
  ])('%s', (e, want) => near(ev(e).value, want));

  it('is close on BTU', () => near(ev('12000 BTU/h to kW').value, 3.5168533333, 1e-6));
});

it('names dimensions and keeps familiar units', () => {
  expect(ev('3 ft * 20 in')).toMatchObject({
    result: '5 ft²',
    dimension: 'Area',
    exponents: { m: 2 },
  });
  expect(ev('60 mph * 2 h').result).toBe('120 mi');
  expect(ev('2 kg * 9.81 m/s^2')).toMatchObject({
    result: '19.62 N',
    base: 'kg·m/s²',
    formula: 'M·L/T²',
  });
  expect(ev('1 km / 250 m')).toMatchObject({ value: 4, dimension: 'Dimensionless' });
  expect(ev('1 m to ft').alternatives.some((a: any) => a.unit === 'in')).toBe(true);
});

it('reads everyday spellings', () => {
  near(ev('1,000 m in km').value, 1);
  near(ev('6 ft in in').value, 72);
  near(ev('200 sq ft -> ft2').value, 200);
  near(ev('10 kilometers to m').value, 10000);
  near(ev('20 $/h * 8 h').value, 160);
  near(ev('1.5 kW * 3 h * $0.16/kWh').value, 0.72);
  expect(ev('0.25 to %').result).toBe('25%');
  expect(ev('1 km > 3000 ft').result).toBe('True');
  near(ev('5 m + 0').value, 5);
  near(ev('(1 km to m) * 2').value, 2000);
});

it('handles temperatures', () => {
  near(ev('20 °C - 5 K').value, 15);
  near(ev('20 °C + 5 °C').value, 25);
  const d = ev('30 °C - 20 °C');
  near(d.value, 10);
  expect(d.note).toContain('difference');
  near(d.alternatives[0].value, 18);
  near(ev('5 °C/min * 10 min').value, 50);
  near(ev('(20 °C to K) * 2').value, 586.3);
  expect(refusal(formula, { expression: '2 * 20 °C' })).toContain('absolute temperature');
  expect(refusal(formula, { expression: '20 C + 5 K' })).toContain('coulomb');
});

it('reads conversions between bare C, F, and K as temperatures', () => {
  const o = ev('100 C to F');
  expect(o).toMatchObject({ value: 212, unit: '°F', dimension: 'Temperature' });
  expect(o.read).toBe('100 °C → °F');
  expect(o.note).toContain('Read C as °C and F as °F');
  near(ev('-40F in C').value, -40);
  near(ev('20 C to K').value, 293.15);
  near(ev('300 K -> F').value, 80.33);
  near(ev('(20 C to K) * 2').value, 586.3);
  expect(ev('(20 C to K) * 2').note).toContain('Read C as °C');
  near(ev('avg(20 C, 30 C) to F').value, 77);
  const t = ev('100 C', { target: 'F' });
  near(t.value, 212);
  expect(t.note).toContain('temperatures');
  const v = ev('t * 2', { variables: 't = 20 C to K' });
  near(v.value, 586.3);
  expect(v.note).toContain('Read C as °C');
});

it('leaves other uses of C and F alone', () => {
  expect(ev('5 C').dimension).toBe('Charge');
  expect(ev('2 F').dimension).toBe('Capacitance');
  near(ev('5 C to mC').value, 5000);
  near(ev('2 F to mF').value, 2000);
  near(ev('3600 C to Ah').value, 1);
  near(ev('6 C / 2 V to F').value, 3);
  near(ev('3 C/s to A').value, 3);
  expect(ev('300 K to K').note).toBeNull();
  expect(ev('20 °C to °F').note).toBeNull();
  expect(refusal(formula, { expression: '20 C to °F' })).toContain('coulomb');
  expect(refusal(formula, { expression: '20 C/s to F' })).toContain("Can't convert");
});

it('follows the preferred system', () => {
  expect(ev('100 m', { system: 'us' }).unit).toBe('ft');
  expect(ev('3 km', { system: 'si' }).result).toBe('3,000 m');
  expect(ev('10 ft', { system: 'metric' }).unit).toBe('m');
  expect(ev('1/3', { precision: 3 }).result).toBe('0.333');
});

it.each([
  ['5 kg + 3 m', "Can't add mass (kg) and length (m)"],
  ['10 km to L', "Can't convert length (km) to volume (L)"],
  ['10 kg to N', 'lbf'],
  ['sin(3 m)', 'plain number'],
  ['5 m to 2 m', "Can't read"],
  ['3 blargs', 'Unknown unit'],
  ['1 m / 0', 'no finite result'],
  ['max(1 m, 2 s)', "Can't combine"],
])('refuses %s', (expression, msg) => expect(refusal(formula, { expression })).toContain(msg));

it('guards variables', () => {
  near(ev('a * 2', { variables: 'a = 3 m' }).value, 6);
  expect(refusal(formula, { expression: 'a', variables: 'a = 1; a = 2' })).toContain('twice');
  expect(refusal(formula, { expression: '1', variables: '__proto__ = 1' })).toContain(
    "can't be used",
  );
});
