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

describe('mixed amounts act as one value', () => {
  it.each([
    ['10 ft - 5 ft 6 in', 4.5],
    ['2 h 30 min * 3', 7.5],
    ['8 h 30 min / 2', 4.25],
    ['-5 ft 3 in', -5.25],
    [`10ft-5ft6in`, 4.5],
    [`10 ft − 5'6"`, 4.5],
    ['1 h 2 min 3 s * 2 to s', 7446],
    ['(2) h 30 min * 2', 5],
    ['10 / 2 1/2', 4],
    ['-2 1/2 h', -2.5],
    ['2½ h * 2', 5],
    ['2 h 30 1/2 min * 2 to min', 301],
  ])('%s', (e, want) => near(ev(e).value, want));

  // Each template puts the same 2.5 h in another position.
  const templates = [
    '@ + 1 h',
    '1 h + @',
    '@ - 1 h',
    '9 h - @',
    '@ * 3',
    '3 * @',
    '3 x @',
    '@ / 4',
    '9 h / @',
    '@ / 30 min',
    '6 km / @',
    '-@',
    '+@',
    '- -@',
    '(@)^2',
    'pow(@, 2)',
    '20% of @',
    '@ + 20%',
    '@ - 20%',
    '@ % 2 h',
    '9 h % @',
    'mod(9 h, @)',
    'abs(-@)',
    'max(1 h, @)',
    'sum(@, @)',
    'round(@)',
    'if(1, @, 1 h)',
    'if(0, 1 h, @)',
    '@ > 2 h',
    '2 h < @',
    '@ == 150 min',
    '2 h != @',
    '@ to min',
    '@ in min',
  ];
  it.each(templates)('%s', (t) => {
    const want = ev(t.replace(' x ', ' * ').replaceAll('@', '(2.5 h)'));
    const got = ev(t.replaceAll('@', '2 h 30 min'));
    near(got.siValue, want.siValue);
    expect(got.dimension).toBe(want.dimension);
  });

  it('works through variables and refuses loose numbers', () => {
    near(ev('a h 30 min * 2', { variables: 'a = 2' }).value, 5);
    near(ev('t * 2', { variables: 't = 2 h 30 min' }).value, 5);
    expect(refusal(formula, { expression: '2 h 30' })).toContain('Put a unit after 30');
  });
});

describe('temperature differences', () => {
  it('convert without the offset', () => {
    const o = ev('30 °C - 20 °C to °F');
    expect(o).toMatchObject({ result: '18 °F', note: 'This is a temperature difference.' });
    near(o.alternatives[0].value, 10);
    near(ev('30 °C - 20 °C', { target: '°F' }).value, 18);
    near(ev('5 °C/min * 10 min to °C').value, 50);
    near(ev('5 °C/min * 10 min', { target: '°C' }).value, 50);
    near(ev('d * 2', { variables: 'd = 30 °C - 20 °C', target: '°F' }).value, 36);
  });

  // Each expression is a difference of `k` kelvin.
  it.each([
    ['D', 10],
    ['-D', -10],
    ['D + 5 K', 15],
    ['5 K + D', 15],
    ['D - 5 K', 5],
    ['15 K - D', 5],
    ['D - 4 °C', 6],
    ['D + D', 20],
    ['D - (25 °C - 20 °C)', 5],
    ['0 + D', 10],
    ['D * 2', 20],
    ['2 * D', 20],
    ['D / 4', 2.5],
    ['D + 10%', 11],
    ['D - 10%', 9],
    ['50% of D', 5],
    ['D ^ 1', 10],
    ['(D^2)^0.5', 10],
    ['sqrt(D * D)', 10],
    ['pow(D, 1)', 10],
    ['D / 5 min * 5 min', 10],
    ['D * 2 kg / 2 kg', 10],
    ['1 / (1 / D)', 10],
    ['abs(-D)', 10],
    ['min(D, 5 K)', 5],
    ['max(D, 12 °C)', 12],
    ['sum(D, D)', 20],
    ['avg(D, 20 K)', 15],
    ['median(D, 20 K, 30 K)', 20],
    ['hypot(D * 0.3, D * 0.4)', 5],
    ['clamp(D, 1 K, 5 K)', 5],
    ['mod(D, 3 K)', 1],
    ['D % 3 K', 1],
    ['round(D / 3)', 3],
    ['floor(D / 3)', 3],
    ['ceil(D / 3)', 4],
    ['trunc(D / 3)', 3],
    ['if(1, 5 K, D)', 5],
    ['if(0, D, 5 °C)', 5],
    ['(30 °C to K) - (20 °C to K)', 10],
    ['(30 °C to K) - 20 °C', 10],
    ['5 °C / 1 min * 2 min', 10],
    ['5 (°C/min) * 2 min', 10],
    ['5 °C min^-1 * 2 min', 10],
    ['(5 °C/min to K/s) * 120 s', 10],
    ['(5 K/min to °C/min) * 2 min', 10],
    ['1 / (0.1 °C^-1)', 10],
    ['10 W / (2 W/°C)', 5],
  ])('%s', (t, k) => {
    const e = t.replaceAll('D', '(30 °C - 20 °C)');
    const f = k * 1.8;
    for (const [more, want] of [
      [{}, k],
      [{ system: 'metric' }, k],
      [{ system: 'si' }, k],
      [{ system: 'us' }, f],
      [{ target: '°C' }, k],
      [{ target: '°F' }, f],
      [{ target: 'K' }, k],
    ] as const) {
      const o = ev(e, more);
      near(o.value, want);
      expect(o.note).toContain('difference');
      for (const a of o.alternatives) near(a.value, a.unit === '°F' ? f : k);
    }
    near(ev(`(${e}) to °F`).value, f);
  });

  it('compare and shift sensibly', () => {
    expect(ev('(30 °C - 20 °C) > 5 °C').result).toBe('True');
    expect(ev('(30 °C - 20 °C) == 18 °F').result).toBe('True');
    near(ev('(30 °C - 20 °C) / 5 °C').value, 2);
    near(ev('(30 °C - 20 °C to K) to °F').value, 18);
    near(ev('30 °C - 20 °C to °F to K', { system: 'us' }).value, 10);
    near(ev('30 C - 20 C to F').value, 18);
    near(ev('30 C - 20 C', { target: 'F' }).value, 18);
    expect(ev('stdev(20 °C, 30 °C) to °F').note).toContain('difference');
    near(ev('20 °C + (30 °C - 20 °C) to °F').value, 86);
    near(ev('(30 °C - 20 °C) + (5 °C to K) to °C').value, 15);
    expect(
      refusal(formula, { expression: '(30 °C - 20 °C) - t', variables: 't = 5 °C' }),
    ).toContain('absolute temperature');
  });
});

it('shows kelvin as an absolute temperature in every system', () => {
  const o = ev('300 K', { system: 'metric' });
  expect(o).toMatchObject({ result: '26.85 °C', note: null });
  expect(o.alternatives).toContainEqual({ unit: '°F', value: 80.33 });
  const us = ev('300 K', { system: 'us' });
  expect(us).toMatchObject({ result: '80.33 °F', note: null });
  expect(us.alternatives).toContainEqual({ unit: '°C', value: 26.85 });
  for (const system of ['auto', 'si'] as const) {
    const k = ev('300 K', { system });
    expect(k).toMatchObject({ result: '300 K', note: null });
    expect(k.alternatives).toContainEqual({ unit: '°F', value: 80.33 });
  }
  expect(ev('20 °C', { system: 'si' }).alternatives).toContainEqual({ unit: '°F', value: 68 });
});

describe('percentages', () => {
  it.each([
    ['10% + 5% + 2%', '17%'],
    ['10% + 5% + 2% + 1%', '18%'],
    ['10% - 5% - 2%', '3%'],
    ['(10% + 5%) + 2%', '17%'],
    ['10% + (5% + 2%)', '17%'],
    ['-10% + 5%', '-5%'],
    ['10% / 2 + 5%', '10%'],
    ['50% * 50% + 5%', '30%'],
    ['50% of 50% + 5%', '30%'],
    ['sum(10%, 5%) + 5%', '20%'],
    ['avg(10%, 20%) + 5%', '20%'],
    ['max(10%, 20%) - 5%', '15%'],
    ['abs(-10%) + 5%', '15%'],
    ['round(10.4%) + 5%', '15%'],
    ['if(1, 10%, 20%) + 5%', '15%'],
    ['(0.1 to %) + 5%', '15%'],
    ['10 percent + 5 pct + 2%', '17%'],
    ['(5+5)% + 5%', '15%'],
    ['10% + 0 + 5%', '15%'],
    ['500 ppm + 500 ppm + 1000 ppm', '2,000 ppm'],
    ['10% + 10000 ppm', '11%'],
    ['100 + 10% + 10%', '121'],
    ['100 - 10% - 10%', '81'],
    ['100 + (5% + 5%)', '110'],
    ['100 m + 10% + 10%', '121 m'],
    ['$100 + 10% - 10%', '$99.00'],
    ['20% of 50 + 10%', '11'],
    ['7 % 3', '1'],
  ])('%s', (e, want) => expect(ev(e).result).toBe(want));

  it('carry through variables', () => {
    const variables = 'r = 10%';
    expect(ev('r + 5%', { variables }).result).toBe('15%');
    expect(ev('r + r + 5%', { variables }).result).toBe('25%');
    expect(ev('100 + r', { variables }).result).toBe('110');
    expect(ev('n% + 5%', { variables: 'n = 10' }).result).toBe('15%');
    expect(ev('0.5 to mm/m').dimension).toBe('Dimensionless');
  });
});

describe('exponents and grouped units', () => {
  it.each([
    ['5 m^(1/2)', '5 m^(0.5)'],
    ['9 m^(3/2)', '9 m^(1.5)'],
    ['5 m^0.5', '5 m^(0.5)'],
    ['5 m^.5', '5 m^(0.5)'],
    ['5 m**(1/2)', '5 m^(0.5)'],
    ['5 m^(-1/2)', '5/m^(0.5)'],
    ['5 m^((1+2)/2)', '5 m^(1.5)'],
    ['5 m^(1+1)', '5 m²'],
    ['5 m^+2', '5 m²'],
    ['5 m ^ 2', '5 m²'],
    ['5 m^2^1', '5 m²'],
    ['5 m^sqrt(4)', '5 m²'],
    ['5 m²', '5 m²'],
    ['5 m2', '5 m²'],
    ['5 m^(-2)', '5/m²'],
    ['5 m⁻¹', '5/m'],
    ['5 kg/m^(1/2)', '5 kg/m^(0.5)'],
    ['5 m^(1/2)/s', '5 m^(0.5)/s'],
    ['5 m^(1/2) to cm^(1/2)', '50 cm^(0.5)'],
    ['(4 m)^(1/2)', '2 m^(0.5)'],
    ['2^(1+2) m', '8 m'],
    ['3 (m/s)^2', '3 m²/s²'],
    ['3(m/s)²', '3 m²/s²'],
    ['(3 m/s)^2', '9 m²/s²'],
    ['3 (m/s)^-1', '3 s/m'],
    ['3 (m/s)^(1/2)', '3 m^(0.5)/s^(0.5)'],
    ['3 ((m/s)^2)^0.5', '3 m/s'],
    ['3 (kg (m/s)^2)', '3 J'],
    ['3 kg/(m*s)^2', '3 kg/(m²·s²)'],
    ['3 W/(m²·K)', '3 W/(m²·K)'],
    ['3 [m/s]^2', '3 m²/s²'],
    ['3 (m per s)^2', '3 m²/s²'],
    ['3 (1/s)^2', '3 Hz²'],
    ['(2+1) (m/s)^2', '3 m²/s²'],
    ['3 (m/s)^2 to (km/h)^2', '38.88 km²/h²'],
    ['20 (°C)^1 to °F', '68 °F'],
  ])('%s', (e, want) => expect(ev(e).result).toBe(want));

  it('work with targets and variables', () => {
    expect(ev('3 (m/s)^2').read).toBe('3 (m/s)²');
    near(ev('3 (m/s)^2', { target: '(km/h)^2' }).value, 38.88);
    near(ev('5 m^(1/2)', { target: 'cm^(1/2)' }).value, 50);
    expect(ev('5 m^(n/2)', { variables: 'n = 3' }).result).toBe('5 m^(1.5)');
  });

  it.each([
    ['5 m^', 'exponent'],
    ['5 m^(', '")"'],
    ['5 m^()', '")"'],
    ['5 m^(2 m)', 'plain number'],
    ['5 m^100', 'between -12 and 12'],
    ['3 (m/s', '")"'],
    ['3 ()^2', '")"'],
    ['3 (m/s)^2 to s', "Can't convert"],
    ['5 m to', 'after "to"'],
    [`${'('.repeat(100)}1 m${')'.repeat(100)}`, 'nested'],
    [`2${'^2'.repeat(100)}`, 'nested'],
  ])('refuses %s', (expression, msg) => expect(refusal(formula, { expression })).toContain(msg));
});

describe('money', () => {
  it.each([
    ['$0.015/kWh', 6, '$0.015/kWh'],
    ['$0.015/kWh', 2, '$0.015/kWh'],
    ['$0.015/kWh', 12, '$0.015/kWh'],
    ['$3.459/gal', 6, '$3.459/gal'],
    ['$3.459/gal', 3, '$3.46/gal'],
    ['$20/h', 6, '$20.00/h'],
    ['$1234.567/kg', 6, '$1,234.57/kg'],
    ['$1234.567/kg', 8, '$1,234.567/kg'],
    ['$7/d to $/h', 6, '$0.2917/h'],
    ['$0.000012/Wh', 6, '$0.000012/Wh'],
    ['-$0.015/kWh', 6, '-$0.015/kWh'],
    ['$0/h', 6, '$0.00/h'],
    ['$0.015', 6, '$0.015'],
    ['$0.5', 6, '$0.50'],
    ['$0.9999999', 6, '$1.00'],
    ['$0', 6, '$0.00'],
    ['$10/3', 6, '$3.33'],
    ['$10/3', 8, '$3.3333333'],
    ['$12.3', 2, '$12.30'],
    ['$1,234,567.891', 6, '$1,234,567.89'],
    ['$1e-8', 6, '$1e-8'],
    ['$1e16', 6, '$1e16'],
    ['0.125 dollars per hour', 6, '$0.125/h'],
    ['$5/kg/h', 6, '$5.00/(kg·h)'],
    ['$(10/8)/h', 6, '$1.25/h'],
    ['$5/$2', 6, '2.5'],
    ['$5 USD', 6, '$5.00'],
    ['sum($1,000, $2,000)', 6, '$3,000.00'],
  ])('%s at %d digits', (e, precision, want) => expect(ev(e, { precision }).result).toBe(want));

  it('reads back what was typed', () => {
    expect(ev('$1e-8').read).toBe('$1e-8');
    expect(ev('-$2').read).toBe('-$2');
    expect(ev('$a/h', { variables: 'a = 0.125' }).result).toBe('$0.125/h');
    near(ev('$5 $3').value, 8);
  });
});

it('refuses two numbers side by side', () => {
  for (const expression of ['2 500 m', '2 3 m', '1 000 000'])
    expect(refusal(formula, { expression })).toContain('Put an operator before');
});

describe('angular speed', () => {
  it.each([
    ['60 rpm to rev/min', 60],
    ['60 rpm to rad/s', 2 * Math.PI],
    ['60 rpm to Hz', 1],
    ['1 Hz to rpm', 60],
    ['2 kilohertz to rev/s', 2000],
    ['100 N*m * 3000 rpm to kW', 10 * Math.PI],
    ['60 rpm + 1 Hz to Hz', 2],
    ['1 Hz - 30 rpm to rpm', 30],
    ['max(1 Hz, 90 rpm) to Hz', 1.5],
    ['if(1, 1 Hz, 90 rpm) to rpm', 60],
    ['60 rpm / 1 Hz', 1],
    ['(60 rpm to 1/s) to Hz', 1],
    ['6 rev / 2 min to rpm', 3],
    ['3 rev * 2 / s to Hz', 6],
    ['5 rpm * 2 min to rev', 10],
    ['3 Hz * 2 s to rev', 6],
    ['2 * (3 Hz * 2 s) to rev', 12],
    ['sqrt((60 rpm)^2) to Hz', 1],
    ['1 / (1 / 60 rpm) to Hz', 1],
    ['30° to rad', Math.PI / 6],
  ])('%s', (e, want) => near(ev(e).value, want));

  it('is shown apart from frequency', () => {
    expect(ev('60 rpm == 1 Hz').result).toBe('True');
    expect(ev('6 rev / 2 min').result).toBe('3 rev/min');
    expect(ev('6 rad / 2 s').result).toBe('3 rad/s');
    expect(ev('60 rpm', { target: 'Hz' }).result).toBe('1 Hz');
    const o = ev('60 rpm', { system: 'si' });
    expect([o.dimension, o.unit]).toEqual(['Angular speed', 'rad/s']);
    expect(ev('60 rpm').alternatives).toContainEqual({ unit: 'Hz', value: 1 });
    expect(ev('1 Hz').alternatives).toContainEqual({ unit: 'rpm', value: 60 });
    expect(ev('1 / 2 s').unit).toBe('Hz');
  });
});

it('tells remainders from percentages', () => {
  expect(ev('10 % (3 + 1)').result).toBe('2');
  expect(ev('10 % -3').result).toBe('1');
  expect(ev('10% + 5%').result).toBe('15%');
  expect(ev('200 m - 10%').result).toBe('180 m');
});

describe('compound and inverse rotation', () => {
  it.each([
    ['1 W/Hz to W/rpm', 1 / 60],
    ['1 W/rpm to W/Hz', 60],
    ['1 W/Hz + 0.5 W/rpm to W/Hz', 31],
    ['1 W/rpm + 60 W/Hz to W/rpm', 2],
    ['1 Hz^2 to rpm^2', 3600],
    ['3600 rpm^2 to Hz^2', 1],
    ['(2 Hz)^2 to (rad/s)^2', 16 * Math.PI ** 2],
    ['(60 rpm)^2 / 60 rpm to Hz', 1],
    ['1 / 60 rpm to s', 1],
    ['1/3000rpm to ms', 20],
    ['1 / 2 rev/s to s', 0.5],
    ['(60 rpm)^-1 to s', 1],
    ['1 / (1 / 60 rpm) to rpm', 60],
    ['60 rpm * (1 / 60 rpm)', 1],
    ['(1 / 60 rpm) * 60 rpm', 1],
    ['1 / 60 rpm to 1/rpm', 1 / 60],
    ['1 / 2 rad/s to s', 0.5],
  ])('%s', (e, want) => near(ev(e).value, want));

  it('shows the time for one turn', () => {
    expect(ev('1 / 60 rpm').result).toBe('1 s');
    near(ev('1 W/Hz', { target: 'W/rpm' }).value, 1 / 60);
  });

  it.each([
    ['60 rpm * 1 min', '60 rev'],
    ['1000 rpm * 3 min', '3,000 rev'],
    ['2 min * 30 rpm', '60 rev'],
    ['round(61.2 rpm * 1 min)', '61 rev'],
    ['(60 rpm to 1/s) * 1 min', '60 rev'],
    ['3 rad/s * 2 s', '6 rad'],
    ['10 °/s * 3 s', '30°'],
  ])('%s counts turns', (e, want) => {
    const o = ev(e);
    expect([o.result, o.dimension]).toEqual([want, 'Angle']);
    expect(o.alternatives.map((a: { unit: string }) => a.unit)).not.toContain('%');
  });
});

describe('a dollar sign after an amount', () => {
  it.each([
    ['100 dollars - 5 dollars', 95],
    ['100 USD - 5 USD', 95],
    ['100 $ - 5 $', 95],
    ['100$-5$', 95],
    ['$100 USD - $5', 95],
    ['100 dollars - 10%', 90],
    ['(60 + 40) $ - 5 $', 95],
    ['$-5 + $10', 5],
    ['$10 + $-5', 5],
    ['max($-5, $-2)', -2],
  ])('%s', (e, want) => near(ev(e).value, want));

  it('subtracts after a variable', () => {
    near(ev('cost $ - 5 $', { variables: 'cost = 100' }).value, 95);
    expect(refusal(formula, { expression: '100 $ - 5' })).toContain("Can't subtract");
  });
});

describe('ratios', () => {
  it.each([
    ['360° / 15°', 24],
    ['90° / 45°', 2],
    ['(60 rpm * 1 min) / 10 rev', 6],
    ['1 rev / 90°', 4],
    ['180° / (pi * 1 rad)', 1],
    ['90 deg / 0.5 rev', 0.5],
    ['(3 rad/s * 2 s) / 2 rad', 3],
    ['asin(1) / 45°', 2],
    ['180° / atan2(1, 0)', 2],
    ['12 rev / (3 Hz * 2 s)', 2],
    ['(3 Hz * 2 s) / 2 rev', 3],
    ['(6 Hz * 2 s) / (3 Hz * 2 s)', 2],
    ['(30°)^2 / (15°)^2', 4],
    ['2 km / 500 m', 4],
    ['2 h / 30 min', 4],
    ['1 L / 250 mL', 4],
    ['$10 / $4', 2.5],
    ['300 K / 150 K', 2],
    ['36 km/h / 5 m/s', 2],
    ['2 kHz / 500 Hz', 4],
    ['120 rpm / 60 rpm', 2],
    ['120 rpm / 2 rev/s', 1],
    ['120 rpm / 1 Hz', 2],
    ['(1 / 60 rpm) / 0.5 s', 2],
  ])('%s is a plain number', (e, want) => {
    const o = ev(e);
    near(o.value, want);
    expect([o.unit, o.dimension]).toEqual([null, 'Dimensionless']);
  });

  it('keeps units where only one side is an angle', () => {
    expect(ev('90° / 2').result).toBe('45°');
    expect(ev('90° / 50%').result).toBe('180°');
    expect(ev('400° % 360°').result).toBe('40°');
    expect(ev('50% / 25%').result).toBe('200%');
    near(ev('360° / 15° to %').value, 2400);
  });
});
