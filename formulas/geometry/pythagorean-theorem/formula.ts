import { check, defineFormula, degrees } from 'formulast';
import { angle, maybeLength, out } from '../_shared/geo';

export default defineFormula({
  title: 'Pythagorean theorem',
  summary: 'Finds the missing side of a right triangle from the other two.',
  about:
    'Fill in any two sides and leave the third blank. The legs a and b meet at the right angle, and the hypotenuse c is the long side across from it. Use it for diagonals, ladder reach, or checking that a corner is square. The altitude is the perpendicular distance from the right angle to the hypotenuse.',
  tags: [
    'pythagoras',
    'hypotenuse',
    'right triangle',
    'a2 + b2 = c2',
    'diagonal',
    'missing side',
    'triangle',
    'how to find the hypotenuse',
  ],
  equation: 'a² + b² = c²\na = √(c² − b²)\naltitude to c = ab ÷ c',
  solve: { inputs: ['a', 'b', 'c'], count: 2 },
  inputs: { a: maybeLength('Leg a'), b: maybeLength('Leg b'), c: maybeLength('Hypotenuse c') },
  outputs: {
    missing: out('Missing side'),
    legA: out('Leg a'),
    legB: out('Leg b'),
    hypotenuse: out('Hypotenuse c'),
    angleA: angle('Angle opposite a'),
    angleB: angle('Angle opposite b'),
    area: out('Area'),
    perimeter: out('Perimeter'),
    altitude: out('Altitude to the hypotenuse'),
  },
  compute: ({ a, b, c }) => {
    const n = [a, b, c].filter((v) => v !== null).length;
    check(n === 2, 'Fill in exactly two sides and leave the unknown one blank.');
    const other = (x: number, h: number, field: string) => {
      check(x < h, 'A leg must be shorter than the hypotenuse.', field);
      return Math.sqrt((h - x) * (h + x));
    };
    const A = a ?? other(b!, c!, 'b');
    const B = b ?? other(a!, c!, 'a');
    const C = c ?? Math.hypot(A, B);
    const t = degrees(Math.atan2(A, B));
    return {
      missing: a === null ? A : b === null ? B : C,
      legA: A,
      legB: B,
      hypotenuse: C,
      angleA: t,
      angleB: 90 - t,
      area: (A * B) / 2,
      perimeter: A + B + C,
      altitude: (A * B) / C,
    };
  },
  examples: [
    {
      title: 'Diagonal of a room',
      inputs: { a: 3, b: 4 },
      outputs: { missing: 5, area: 6, altitude: 2.4, angleA: 36.86989765 },
    },
    {
      title: 'Ladder against a wall',
      inputs: { a: 1.5, c: 6 },
      outputs: { missing: 5.809475019, angleB: 75.52248781 },
    },
    {
      title: 'Finding leg a',
      inputs: { b: 12, c: 13 },
      outputs: { missing: 5, perimeter: 30 },
    },
  ],
  refusals: [{ inputs: { a: 5, c: 4 }, message: 'shorter than the hypotenuse' }],
});
