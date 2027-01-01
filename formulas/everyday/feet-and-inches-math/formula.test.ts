import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const inches = (expression: string) => run(formula, { expression }).inches;

it('reads common ways of writing lengths', () => {
  expect(inches('8\' - 3"')).toBe(93);
  expect(inches('5\'6"')).toBe(66);
  expect(inches('5\'-6"')).toBe(66);
  expect(inches('5 feet 7')).toBe(67);
  expect(inches('3 1/2 in x 4')).toBe(14);
  expect(inches("2' × 3")).toBe(72);
  expect(inches('5’ 3¾”')).toBe(63.75);
  expect(inches('254 mm')).toBeCloseTo(10, 9);
  expect(inches('2 yd')).toBe(72);
});

it('treats bare numbers as inches', () => {
  expect(inches('12 + 6')).toBe(18);
  expect(inches('10 / 4')).toBe(2.5);
  expect(inches('3 * 4')).toBe(12);
});

it('subtracts at a spaced hyphen before a fraction', () => {
  expect(inches('10 - 1/2')).toBe(9.5);
  expect(inches('48 - 3/4"')).toBe(47.25);
  expect(inches('10 - ½')).toBe(9.5);
  expect(inches('10-1/2')).toBe(10.5);
  expect(inches('10-½')).toBe(10.5);
  expect(inches('-½')).toBe(-0.5);
});
