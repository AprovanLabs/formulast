import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const go = (netlist: string, measure?: string) =>
  run(formula, measure === undefined ? { netlist } : { netlist, measure });
const no = (netlist: string, measure?: string) =>
  refusal(formula, measure === undefined ? { netlist } : { netlist, measure });
const close = (a: number, b: number) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(1e-9 * Math.max(Math.abs(b), 1e-12));

describe('dc circuit solver', () => {
  it('reads SPICE suffixes, comments, and continuations', () => {
    const o = go(
      '* title\nv1 IN 0 dc 5V ; supply\nr1 in mid\n+ 1meg\nR2 MID gnd 1e6\n.op\n.end\nR9 x y 1',
      'mid',
    );
    close(o.voltage, 2.5);
    close(o.resistance, 5e5);
    close(go('V1 a 0 1\nR1 a 0 4k7', 'a').power, 1 / 4700);
    close(go('V1 a 0 1\nR1 a 0 500m').power, 2);
  });

  it('accepts names that collide with object keys', () => {
    const o = go(
      'V1 __proto__ 0 3\nR1 __proto__ constructor 10\nR2 constructor 0 10',
      'constructor',
    );
    close(o.voltage, 1.5);
  });

  it('handles zero sources and ground probes', () => {
    const o = go('V1 a 0 0\nR1 a 0 10', 'a');
    expect(o.power).toBe(0);
    expect(o.resistance).toBe(0);
    expect(o.shortCurrent).toBeNull();
    expect(o.hottest).toBeNull();
    expect(go('R1 a 0 10', '0').voltage).toBe(0);
  });

  it('handles a chain of voltage sources and wide resistor ranges', () => {
    const o = go('V1 a 0 1\nV2 b a 2\nV3 c b 3\nR1 c d 1e-3\nR2 d 0 1e6', 'd');
    close(o.voltage, 6);
  });

  it('solves the largest allowed circuit', () => {
    const p = formula.spec.probes![0];
    expect(run(formula, p as Record<string, any>).elements.length).toBeGreaterThan(80);
  });

  it('refuses lines made only of separators', () => {
    for (const junk of [',', '()', ' , ( ) ', ',, ; note', ',\n+ )'])
      expect(no(`V1 1 0 5\n${junk}`)).toMatch(/Line 2: "[(), ]+" isn’t an element/);
    expect(no('(')).toContain('Line 1');
    expect(no('V1 (1,0) 5\nR1 1 0 r=\n')).toContain('can’t read');
  });

  it('refuses bad netlists', () => {
    expect(no('')).toContain('at least one');
    expect(no('R1 a b 1')).toContain('ground');
    expect(no('R1 a 0 1\nr1 a 0 2')).toContain('twice');
    expect(no('R1 a 0 1M')).toContain('meg');
    expect(no('R1 a 0 0')).toContain('short');
    expect(no('R1 a a 5')).toContain('same node');
    expect(no('C1 a 0 1u')).toContain('open circuits');
    expect(no('V1 a 0 5\nV2 b a 1\nV3 b 0 2')).toContain('loop');
    expect(no('I1 0 a 1\nR1 a b 5')).toContain('floats');
    expect(no('.param x=1')).toContain('supported');
    expect(no('R1 a 0 5', 'zz')).toContain('No node');
    expect(no('V1 a 0 abc')).toContain('can’t read');
    expect(no(Array.from({ length: 101 }, (_, i) => `R${i} a 0 1`).join('\n'))).toContain('100');
  });
});
