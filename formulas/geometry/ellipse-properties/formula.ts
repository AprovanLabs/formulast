import { defineFormula, f } from 'formulast';
import { ellipsePerimeter, labels, length, linked, out } from '../_shared/geo';

export default defineFormula({
  title: 'Ellipse area and perimeter',
  summary: 'Calculates the area, perimeter, eccentricity, and foci of an ellipse.',
  about:
    'Enter the two axes of an ellipse, either as full lengths across or as half lengths from the center. The order doesn’t matter. An ellipse’s perimeter has no simple exact formula, so it is computed with the arithmetic–geometric mean method, which is exact to machine precision. The string length is what you need to draw the ellipse with two pins at the foci and a loop of string around both.',
  tags: [
    'ellipse',
    'oval',
    'circumference of ellipse',
    'eccentricity',
    'foci',
    'semi-major axis',
    'perimeter',
    'how to find the area of an oval',
  ],
  equation: 'A = πab\nP = 4a E(e), e = √(1 − b²/a²)\nc = √(a² − b²)\nlatus rectum = 2b²/a',
  sources: [
    {
      title:
        'NIST Digital Library of Mathematical Functions, §19.8 and §19.30 (elliptic integrals)',
      url: 'https://dlmf.nist.gov/19.8',
    },
  ],
  inputs: {
    measure: f.choice({
      label: 'Measurements are',
      default: 'full',
      options: { full: 'Full axes (across)', semi: 'Semi-axes (center to edge)' },
    }),
    first: linked(length('First axis'), {
      follows: labels('measure', { full: 'First full axis', semi: 'First semi-axis' }),
    }),
    second: linked(length('Second axis'), {
      follows: labels('measure', { full: 'Second full axis', semi: 'Second semi-axis' }),
    }),
  },
  outputs: {
    area: out('Area'),
    perimeter: out('Perimeter'),
    major: out('Semi-major axis (a)'),
    minor: out('Semi-minor axis (b)'),
    eccentricity: out('Eccentricity'),
    focus: out('Center to each focus'),
    flattening: out('Flattening'),
    latusRectum: out('Latus rectum'),
    loop: out('Loop length for drawing'),
  },
  compute: ({ measure, first, second }) => {
    const k = measure === 'full' ? 0.5 : 1;
    const a = Math.max(first, second) * k;
    const b = Math.min(first, second) * k;
    const c = Math.sqrt((a - b) * (a + b));
    return {
      area: Math.PI * a * b,
      perimeter: ellipsePerimeter(a, b),
      major: a,
      minor: b,
      eccentricity: c / a,
      focus: c,
      flattening: 1 - b / a,
      latusRectum: (2 * b * b) / a,
      loop: 2 * (a + c),
    };
  },
  examples: [
    {
      title: 'Oval tabletop',
      inputs: { first: 2, second: 1.2 },
      outputs: {
        area: 1.884955592,
        perimeter: 5.105399773,
        eccentricity: 0.8,
        focus: 0.8,
        loop: 3.6,
      },
    },
    {
      title: 'From semi-axes',
      inputs: { measure: 'semi', first: 5, second: 13 },
      outputs: { major: 13, focus: 12, perimeter: 59.3775184, latusRectum: 3.846153846 },
    },
    {
      title: 'A very flat ellipse',
      inputs: { measure: 'semi', first: 100, second: 1 },
      outputs: { perimeter: 400.109833 },
    },
    {
      title: 'A circle',
      inputs: { measure: 'semi', first: 3, second: 3 },
      outputs: { perimeter: 18.84955592, eccentricity: 0 },
    },
  ],
});
