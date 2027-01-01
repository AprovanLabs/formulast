import { check, defineFormula, f } from 'formulast';
import { out } from '../_shared/num';

const num = (label: string, help?: string) => f.number({ label, help, min: -1e100, max: 1e100 });

export default defineFormula({
  title: 'Linear interpolation',
  summary: 'Estimates a value between two known points along a straight line.',
  about:
    'Give two known points and either an x to find y or a y to find x. This is the standard way to read between rows of a table, such as a steam table or a calibration chart. It assumes the quantity changes evenly between the points. Outside the known range the same line is extended, which is extrapolation and far less trustworthy.',
  tags: [
    'interpolate',
    'lerp',
    'extrapolation',
    'extrapolate',
    'table lookup',
    'slope',
    'between two points',
    'how to interpolate a value',
  ],
  equation: 'y = y₁ + (x − x₁)(y₂ − y₁) ÷ (x₂ − x₁)\nx = x₁ + (y − y₁)(x₂ − x₁) ÷ (y₂ − y₁)',
  solve: { inputs: ['x', 'y'], count: 1 },
  inputs: {
    x1: num('x₁'),
    y1: num('y₁'),
    x2: num('x₂'),
    y2: num('y₂'),
    x: f.optional(num('x', 'The x at which to find y.')),
    y: f.optional(num('y', 'The y at which to find x.')),
  },
  outputs: {
    result: out('Result'),
    solved: f.text({ label: 'Solved for' }),
    kind: f.text({ label: 'Type' }),
    fraction: f.percent({ label: 'Position between the points', decimals: 2 }),
    slope: out('Slope'),
    intercept: out('y-intercept'),
  },
  compute: ({ x1, y1, x2, y2, x, y }) => {
    check(x1 !== x2, 'x₂ must differ from x₁.', 'x2');
    check(
      (x === null) !== (y === null),
      'Enter either an x or a y to look up, not both.',
      x === null ? 'x' : 'y',
    );
    const slope = (y2 - y1) / (x2 - x1);
    let t: number;
    let result: number;
    if (x !== null) {
      t = (x - x1) / (x2 - x1);
      result = y1 + t * (y2 - y1);
    } else {
      check(y1 !== y2, 'The line is flat, so x can’t be found from y.', 'y2');
      t = (y! - y1) / (y2 - y1);
      result = x1 + t * (x2 - x1);
    }
    check(
      [result, slope, t, y1 - slope * x1].every((v) => Number.isFinite(v) && Math.abs(v) < 1e300),
      'These values are too extreme to interpolate.',
    );
    return {
      result,
      solved: x !== null ? 'y' : 'x',
      kind: t >= 0 && t <= 1 ? 'Interpolation' : 'Extrapolation',
      fraction: t * 100,
      slope,
      intercept: y1 - slope * x1,
    };
  },
  examples: [
    {
      title: 'Between table rows',
      inputs: { x1: 20, y1: 2.339, x2: 30, y2: 4.246, x: 24 },
      outputs: { result: 3.1018, fraction: 40, slope: 0.1907, kind: 'Interpolation' },
    },
    {
      title: 'Finding x from y',
      inputs: { x1: 0, y1: 32, x2: 100, y2: 212, y: 77 },
      outputs: { result: 25, solved: 'x', slope: 1.8, intercept: 32 },
    },
    {
      title: 'Beyond the known range',
      inputs: { x1: 1, y1: 10, x2: 3, y2: 20, x: 5 },
      outputs: { result: 30, kind: 'Extrapolation', fraction: 200 },
    },
  ],
  refusals: [{ inputs: { x1: 1, y1: 1, x2: 1, y2: 2, x: 1 }, message: 'must differ' }],
});
