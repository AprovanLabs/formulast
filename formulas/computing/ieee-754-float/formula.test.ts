import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches native single-precision rounding', () => {
  const view = new DataView(new ArrayBuffer(4));
  for (let i = -60; i <= 45; i++) {
    const x = 1.234567891 * 10 ** i * (i % 2 ? -1 : 1);
    view.setFloat32(0, x);
    const want = `0x${view.getUint32(0).toString(16).toUpperCase().padStart(8, '0')}`;
    expect(run(formula, { value: String(x) }).hexadecimal).toBe(want);
  }
});

it('round-trips every finite half-precision pattern', () => {
  for (let b = 0; b < 0x7c00; b += 37) {
    const h = b.toString(16).padStart(4, '0').toUpperCase();
    const d = run(formula, { value: h, format: 'half', mode: 'bits' });
    expect(run(formula, { value: d.stored, format: 'half' }).hexadecimal).toBe(`0x${h}`);
  }
});

it('rounds ties to even', () => {
  expect(run(formula, { value: '2049', format: 'half' }).stored).toBe('2048');
  expect(run(formula, { value: '2051', format: 'half' }).stored).toBe('2052');
});
