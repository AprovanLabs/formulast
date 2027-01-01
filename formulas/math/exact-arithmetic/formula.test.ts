import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const ev = (expression: string, o = {}) => run(formula, { expression, ...o });
const fr = (e: string, o = {}) => ev(e, o).fraction;
const no = (expression: string, o = {}) => refusal(formula, { expression, ...o });

describe('exact arithmetic', () => {
  it('matches values computed with Python fractions', () => {
    const cases: [string, string][] = [
      ['1 + 2 * 3 - 4 / 8', '13/2'],
      ['-2^2', '-4'],
      ['(-2)^2', '4'],
      ['2^3^2', '512'],
      ['2 ** -3', '1/8'],
      ['2^-1^2', '1/2'],
      ['--3 - -3', '6'],
      ['0^0', '1'],
      ['1.5e3 + 2.5E-2 + .5 + 5.', '60221/40'],
      ['50% * 80', '40'],
      ['7 mod 3', '1'],
      ['-7 mod 3', '2'],
      ['7 mod -3', '-2'],
      ['mod(5.5, 2)', '3/2'],
      ['0! + 5! + factorial(3)', '127'],
      ['abs(-3/4)', '3/4'],
      ['gcd(12, -18, 30)', '6'],
      ['gcd(0, 0)', '0'],
      ['lcm(4, 6)', '12'],
      ['lcm(0, 6)', '0'],
      ['floor(-7/2)', '-4'],
      ['ceil(-7/2)', '-3'],
      ['ceil(7/2)', '4'],
      ['round(5/2)', '3'],
      ['round(-5/2)', '-3'],
      ['round(2.675, 2)', '67/25'],
      ['round(1250, -2)', '1300'],
      ['sqrt(9/16)', '3/4'],
      ['sqrt(0)', '0'],
      ['6 × 7 ÷ 2 − 1', '20'],
      [
        '123456789012345678901234567890 * 987654321098765432109876543210',
        '121932631137021795226185032733622923332237463801111263526900',
      ],
    ];
    for (const [e, want] of cases) expect([e, fr(e)]).toEqual([e, want]);
    expect(fr('round(5/2)', { rounding: 'even' })).toBe('2');
    expect(fr('round(7/2)', { rounding: 'even' })).toBe('4');
    expect(fr('17 % 5', { percentSign: 'mod' })).toBe('2');
  });

  it('writes decimals', () => {
    expect(ev('1/3').decimal).toBe('0.(3)');
    expect(ev('-1/6').decimal).toBe('-0.1(6)');
    expect(ev('22/7')).toMatchObject({ decimal: '3.(142857)', period: 6 });
    expect(ev('1/1024', { places: 3 }).decimal).toBe('0.0009765625');
    expect(ev('1/97', { places: 10 })).toMatchObject({
      decimal: '0.0103092783…',
      roundedValue: '0.0103092784',
    });
    expect(ev('1/97', { places: 96 }).period).toBe(96);
    expect(ev('1/97', { places: 95 }).period).toBe(null);
  });

  it('marks inexact roots', () => {
    const o = ev('sqrt(2) * sqrt(2)', { places: 10 });
    expect(o.decimal).toBe('≈ 2');
    expect(o.data.exact).toBe(false);
    expect(ev('floor(sqrt(10))').result).toBe('≈ 3');
    expect(ev('sqrt(2e-40)', { places: 5 }).decimal).toBe(`≈ 0.${'0'.repeat(19)}14142`);
    expect(ev('sqrt(2) * 10^200').data.exact).toBe(false);
    expect(no('sqrt(2)', { roots: 'refuse' })).toContain('irrational');
    expect(fr('sqrt(16)', { roots: 'refuse' })).toBe('4');
  });

  it('adds percentages to each other', () => {
    expect(ev('100% + 8% - 3%')).toMatchObject({ decimal: '1.05' });
    expect(ev('200 + (10%)')).toMatchObject({ decimal: '200.1' });
  });

  it('refuses bad input', () => {
    const cases: [string, string][] = [
      ['', 'Enter'],
      ['1/0', 'zero'],
      ['1 mod 0', 'zero'],
      ['0^-1', 'negative power'],
      ['2(3)', 'Missing operator'],
      ['1,000', 'comma'],
      ['(1+2', 'closing'],
      ['1+', 'too early'],
      ['pi', 'Unknown name'],
      ['constructor(1)', 'Unknown name'],
      ['(-1)!', 'zero or more'],
      ['3!!', 'Double'],
      ['7 % 3', 'mod'],
      ['200 + 10%', 'ambiguous'],
      ['200 - 10%', 'ambiguous'],
      ['sqrt(-1)', 'negative'],
      ['gcd(1/2, 2)', 'whole'],
      ['abs(1, 2)', '1 argument'],
      ['0x10', 'decimal'],
      ['1.2.3', 'Malformed'],
      ['2^4000', '1,000 digits'],
      ['9^9^9', '1,000 digits'],
      ['450!', '449'],
      ['1e5000', '±1000'],
      [`${'('.repeat(100)}1${')'.repeat(100)}`, 'nested'],
    ];
    for (const [e, m] of cases) expect(no(e)).toContain(m);
    expect(ev('449!').digitCount).toBe(998);
  });

  it('raises approximations to large powers', () => {
    expect(ev('sqrt(2)^20').decimal).toBe('≈ 1024');
    expect(ev('(-sqrt(2))^21').decimal).toBe('≈ -1448.15468787004932997292925359');
    expect(ev('sqrt(2)^-10').decimal).toBe('≈ 0.03125');
    expect(ev('sqrt(2)^1000').decimal).toMatch(/^≈ 32733906078961418700131896968/);
    expect(ev('sqrt(1/2)^100000').decimal).toBe('≈ 0');
    expect(no('sqrt(2)^100000')).toContain('1,000 digits');
    expect(no('sqrt(2)^10^300')).toContain('1,000 digits');
  });
});
