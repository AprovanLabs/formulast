import { check, defineFormula, f } from 'formulast';
import {
  cosSin,
  linear,
  maybe,
  maybeText,
  optCoord,
  ratio,
  shifted,
  tidy,
} from '../_shared/analytic';
import { angle, clean, coord, MAX, need, show, tuple } from '../_shared/geo';

type Line = { a: number; b: number; c: number }; // a x + b y = c

const through = (x: number, y: number, dx: number, dy: number): Line => {
  const a = dy;
  const b = -dx;
  return { a, b, c: a * x + b * y };
};
const slopeOf = (l: Line) => (l.b === 0 ? null : -l.a / l.b || 0);
const standard = (l: Line) => {
  const [a, b, c] = tidy([l.a, l.b, l.c]);
  return `${linear([
    [a, 'x'],
    [b, 'y'],
  ])} = ${show(c)}`;
};
function slopeIntercept(l: Line) {
  const m = slopeOf(l);
  if (m === null) return `x = ${show(l.c / l.a)}`;
  return `y = ${linear([
    [m, 'x'],
    [l.c / l.b, ''],
  ])}`;
}
const coef = (m: number) => (show(m) === '1' ? '' : show(m) === '-1' ? '-' : show(m));
const paren = (name: string, c: number) => (show(c) === '0' ? name : `(${shifted(name, c)})`);

const pt = { given: ['points', 'slope', 'angle'] };

export default defineFormula({
  title: 'Line equation',
  summary:
    'Finds the slope and every standard form of a straight line, with its parallel and perpendicular.',
  about:
    'Describe a line by two points, a point and a slope or angle, a slope and y-intercept, or the standard form Ax + By = C. The result gives the same line in slope-intercept, point-slope, standard, general, intercept, and two-point form wherever each one applies. A vertical line has no slope, and a line through the origin or parallel to an axis has no intercept form. Add another point to get the parallel and perpendicular lines through it; otherwise the perpendicular passes through the first point on the line. Equations are shown to six significant figures.',
  tags: [
    'slope',
    'equation of a line',
    'slope intercept form',
    'point slope form',
    'standard form',
    'y intercept',
    'perpendicular line',
    'parallel line',
    'rise over run',
    'what is the slope between points',
  ],
  equation:
    'm = (y₂ − y₁) ÷ (x₂ − x₁)\ny = mx + b\ny − y₁ = m(x − x₁)\nAx + By = C\nx/a + y/b = 1\nperpendicular slope = −1/m',
  sources: [
    {
      title: 'OpenStax College Algebra 2e, 4.1 Linear Functions',
      url: 'https://openstax.org/books/college-algebra-2e/pages/4-1-linear-functions',
    },
  ],
  inputs: {
    given: f.choice({
      label: 'Describe the line by',
      default: 'points',
      options: {
        points: 'Two points',
        slope: 'A point and a slope',
        angle: 'A point and an angle',
        intercept: 'Slope and y-intercept',
        standard: 'Standard form Ax + By = C',
      },
    }),
    x1: optCoord('x₁', pt),
    y1: optCoord('y₁', pt),
    x2: optCoord('x₂', { given: 'points' }),
    y2: optCoord('y₂', { given: 'points' }),
    m: optCoord('Slope (m)', { given: ['slope', 'intercept'] }),
    intercept: optCoord('y-intercept (b)', { given: 'intercept' }),
    incline: f.optional(
      f.number({
        label: 'Angle from the x-axis',
        unit: '°',
        min: -360,
        max: 360,
        when: { given: 'angle' },
      }),
    ),
    coefA: optCoord('A', { given: 'standard' }),
    coefB: optCoord('B', { given: 'standard' }),
    coefC: optCoord('C', { given: 'standard' }),
    px: f.optional(
      f.number({
        label: 'Other point x',
        help: 'For parallel and perpendicular lines through this point.',
        min: -MAX,
        max: MAX,
      }),
    ),
    py: f.optional(coord('Other point y')),
  },
  outputs: {
    slopeIntercept: f.text({ label: 'Slope-intercept form' }),
    slope: maybe('Slope'),
    slopeFraction: f.text({ label: 'Slope as a fraction' }),
    yIntercept: maybe('y-intercept'),
    xIntercept: maybe('x-intercept'),
    inclination: angle('Angle of inclination'),
    pointSlope: maybeText('Point-slope form'),
    standardForm: f.text({ label: 'Standard form' }),
    generalForm: f.text({ label: 'General form' }),
    interceptForm: maybeText('Intercept form'),
    twoPointForm: maybeText('Two-point form'),
    parallel: maybeText('Parallel line'),
    perpendicular: f.text({ label: 'Perpendicular line' }),
    perpendicularSlope: maybe('Perpendicular slope'),
    through: f.text({ label: 'Perpendicular passes through' }),
  },
  compute: (i) => {
    let l: Line;
    let x0: number;
    let y0: number;
    let x1: number;
    let y1: number;
    if (i.given === 'intercept') {
      const m = need(i.m, 'm', 'slope');
      x0 = 0;
      y0 = need(i.intercept, 'intercept', 'y-intercept');
      l = through(0, y0, 1, m);
    } else if (i.given === 'standard') {
      const a = need(i.coefA, 'coefA', 'coefficient A');
      const b = need(i.coefB, 'coefB', 'coefficient B');
      const c = need(i.coefC, 'coefC', 'constant C');
      check(a !== 0 || b !== 0, 'A and B can’t both be 0.', 'coefA');
      l = { a, b, c };
      if (b !== 0) [x0, y0] = [0, c / b];
      else [x0, y0] = [c / a, 0];
    } else {
      x0 = need(i.x1, 'x1', 'first x');
      y0 = need(i.y1, 'y1', 'first y');
      if (i.given === 'points') {
        const dx = need(i.x2, 'x2', 'second x') - x0;
        const dy = need(i.y2, 'y2', 'second y') - y0;
        check(
          dx !== 0 || dy !== 0,
          'The two points are the same. Choose a different second point.',
          'x2',
        );
        l = through(x0, y0, dx, dy);
      } else if (i.given === 'slope') l = through(x0, y0, 1, need(i.m, 'm', 'slope'));
      else {
        const [c, s] = cosSin(need(i.incline, 'incline', 'angle'));
        l = through(x0, y0, c, s);
      }
    }
    const size = Math.max(Math.abs(x0), Math.abs(y0), 1);
    const big = Math.max(Math.abs(l.a), Math.abs(l.b));
    l = { a: l.a, b: l.b, c: clean(l.c, big * size) };
    if (i.given === 'points') [x1, y1] = [i.x2!, i.y2!];
    else if (l.b === 0) [x1, y1] = [x0, y0 + 1];
    else [x1, y1] = [x0 + 1, y0 - l.a / l.b];
    const m = slopeOf(l);
    const yb = l.b === 0 ? null : l.c / l.b || 0;
    const xa = l.a === 0 ? null : l.c / l.a || 0;
    let inc = m === null ? 90 : (Math.atan(m) * 180) / Math.PI;
    if (inc < 0) inc += 180;
    const [ga, gb, gc] = tidy([l.a, l.b, l.c]);
    check(
      (i.px === null) === (i.py === null),
      'Enter both coordinates of the other point, or neither.',
      i.px === null ? 'px' : 'py',
    );
    const qx = i.px ?? x0;
    const qy = i.py ?? y0;
    const fix = (k: Line): Line => ({
      ...k,
      c: clean(k.c, big * Math.max(Math.abs(qx), Math.abs(qy), 1)),
    });
    const par = fix({ a: l.a, b: l.b, c: l.a * qx + l.b * qy });
    const perp = fix({ a: l.b, b: -l.a, c: l.b * qx - l.a * qy });
    return {
      slopeIntercept: slopeIntercept(l),
      slope: m,
      slopeFraction: m === null ? 'Undefined' : ratio(m),
      yIntercept: yb,
      xIntercept: xa,
      inclination: inc,
      pointSlope:
        m === null ? null : `${shifted('y', y0)} = ${m === 0 ? '0' : coef(m) + paren('x', x0)}`,
      standardForm: standard(l),
      generalForm: `${linear([
        [ga, 'x'],
        [gb, 'y'],
        [-gc, ''],
      ])} = 0`,
      interceptForm:
        xa && yb
          ? `x/${xa < 0 ? `(${show(xa)})` : show(xa)} + y/${yb < 0 ? `(${show(yb)})` : show(yb)} = 1`
          : null,
      twoPointForm:
        m === null || m === 0
          ? null
          : `(${shifted('y', y0)})/(${show(clean(y1 - y0, size))}) = (${shifted('x', x0)})/(${show(clean(x1 - x0, size))})`,
      parallel: i.px === null ? null : slopeIntercept(par),
      perpendicular: slopeIntercept(perp),
      perpendicularSlope: slopeOf(perp),
      through: tuple([qx, qy]),
    };
  },
  examples: [
    {
      title: 'Line through two points',
      inputs: { x1: 1, y1: 2, x2: 5, y2: 10 },
      outputs: {
        slopeIntercept: 'y = 2x',
        slope: 2,
        yIntercept: 0,
        standardForm: '2x - y = 0',
        pointSlope: 'y - 2 = 2(x - 1)',
        perpendicular: 'y = -0.5x + 2.5',
      },
    },
    {
      title: 'Falling line with a fractional slope',
      inputs: { x1: -3, y1: 6, x2: 3, y2: 2, px: 0, py: 0 },
      outputs: {
        slopeIntercept: 'y = -0.666667x + 4',
        slopeFraction: '-2/3',
        xIntercept: 6,
        standardForm: '2x + 3y = 12',
        interceptForm: 'x/6 + y/4 = 1',
        parallel: 'y = -0.666667x',
        perpendicular: 'y = 1.5x',
      },
    },
    {
      title: 'Vertical line',
      inputs: { x1: 4, y1: 1, x2: 4, y2: 7 },
      outputs: { slopeIntercept: 'x = 4', slope: null, inclination: 90, perpendicular: 'y = 1' },
    },
    {
      title: 'Point and slope',
      inputs: { given: 'slope', x1: 2, y1: -1, m: 3 },
      outputs: { slopeIntercept: 'y = 3x - 7', pointSlope: 'y + 1 = 3(x - 2)' },
    },
    {
      title: 'Point and angle',
      inputs: { given: 'angle', x1: 0, y1: 5, incline: 135 },
      outputs: { slopeIntercept: 'y = -x + 5', slope: -1, xIntercept: 5 },
    },
    {
      title: 'Slope and intercept',
      inputs: { given: 'intercept', m: 0.5, intercept: -3 },
      outputs: { xIntercept: 6, standardForm: 'x - 2y = 6', generalForm: 'x - 2y - 6 = 0' },
    },
    {
      title: 'From standard form',
      inputs: { given: 'standard', coefA: 3, coefB: 4, coefC: 24 },
      outputs: { slopeIntercept: 'y = -0.75x + 6', xIntercept: 8, yIntercept: 6 },
    },
  ],
  refusals: [{ inputs: { x1: 1, y1: 1, x2: 1, y2: 1 }, message: 'same' }],
});
