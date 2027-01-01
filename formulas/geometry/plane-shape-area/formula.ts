import { check, defineFormula, f, radians } from 'formulast';
import { dimension, ellipsePerimeter, labels, need, out, UNITS } from '../_shared/geo';

const SHAPES = {
  rectangle: ['Length', 'Width'],
  square: ['Side'],
  triangle: ['First side', 'Second side', 'Third side'],
  circle: ['Radius'],
  trapezoid: ['Base', 'Top', 'Height'],
  parallelogram: ['Base', 'Slanted side', 'Height'],
  rhombus: ['First diagonal', 'Second diagonal'],
  kite: ['Axis diagonal', 'Cross diagonal', 'One side'],
  ellipse: ['Full width', 'Full height'],
  ring: ['Outer radius', 'Inner radius'],
  sector: ['Radius'],
};

const EXTRA = {
  rectangle: 'Diagonal',
  square: 'Diagonal',
  triangle: 'Height on the first side',
  circle: 'Diameter',
  trapezoid: 'Slanted side',
  parallelogram: 'Longer diagonal',
  rhombus: 'Side',
  kite: 'Other side',
  ellipse: 'Eccentricity',
  ring: 'Ring width',
  sector: 'Arc length',
};

export default defineFormula({
  title: 'Area of plane shapes',
  summary: 'Calculates the area and perimeter of common flat shapes.',
  about:
    'Choose a shape and fill in the measurements it asks for. Measure everything in one unit and the area comes out in that unit squared. Heights are perpendicular to the base. The trapezoid is treated as isosceles, with equal slanted sides. For a kite, the axis diagonal runs along its line of symmetry. The ring’s perimeter adds both edges.',
  tags: [
    'area',
    'perimeter',
    'rectangle',
    'trapezoid',
    'parallelogram',
    'rhombus',
    'annulus',
    'sector',
    'square footage',
    'how to calculate area',
  ],
  equation:
    'rectangle A = l × w\ntriangle A = ½bh\ntrapezoid A = ½(a + b)h\nparallelogram A = bh\nrhombus, kite A = ½d₁d₂\ncircle A = πr²; ellipse A = πab\nring A = π(R² − r²); sector A = πr²θ/360',
  inputs: {
    shape: f.choice({
      label: 'Shape',
      default: 'rectangle',
      options: {
        rectangle: 'Rectangle',
        square: 'Square',
        triangle: 'Triangle',
        circle: 'Circle',
        trapezoid: 'Trapezoid',
        parallelogram: 'Parallelogram',
        rhombus: 'Rhombus',
        kite: 'Kite',
        ellipse: 'Ellipse',
        ring: 'Ring',
        sector: 'Sector',
      },
    }),
    first: dimension(SHAPES, 0, 'First measurement', UNITS),
    second: f.optional(dimension(SHAPES, 1, 'Second measurement')),
    third: f.optional(dimension(SHAPES, 2, 'Third measurement')),
    angle: f.optional(
      f.number({
        label: 'Sector angle',
        unit: '°',
        min: 0.001,
        max: 360,
        when: { shape: 'sector' },
      }),
    ),
  },
  outputs: {
    area: out('Area'),
    perimeter: out('Perimeter'),
    extra: f.number({ label: 'Extra measurement', follows: labels('shape', EXTRA) }),
  },
  compute: ({ shape, first: a, second, third, angle }) => {
    const B = (w: string) => need(second, 'second', w);
    const C = (w: string) => need(third, 'third', w);
    const res = (area: number, perimeter: number, extra: number) => ({
      area,
      perimeter,
      extra,
    });
    switch (shape) {
      case 'rectangle': {
        const b = B('width');
        return res(a * b, 2 * (a + b), Math.hypot(a, b));
      }
      case 'square':
        return res(a * a, 4 * a, a * Math.SQRT2);
      case 'triangle': {
        const b = B('second side');
        const c = C('third side');
        const [z, y, x] = [a, b, c].sort((m, n) => m - n);
        check(x - y < z, 'These sides can’t form a triangle.');
        const area = Math.sqrt((x + (y + z)) * (z - (x - y)) * (z + (x - y)) * (x + (y - z))) / 4;
        return res(area, a + b + c, (2 * area) / a);
      }
      case 'circle':
        return res(Math.PI * a * a, 2 * Math.PI * a, 2 * a);
      case 'trapezoid': {
        const b = B('top');
        const h = C('height');
        const leg = Math.hypot(h, (a - b) / 2);
        return res(((a + b) / 2) * h, a + b + 2 * leg, leg);
      }
      case 'parallelogram': {
        const b = B('side');
        const h = C('height');
        check(h <= b, 'The height can’t exceed the slanted side.', 'third');
        return res(a * h, 2 * (a + b), Math.hypot(a + Math.sqrt((b - h) * (b + h)), h));
      }
      case 'rhombus': {
        const b = B('second diagonal');
        const s = Math.hypot(a, b) / 2;
        return res((a * b) / 2, 4 * s, s);
      }
      case 'kite': {
        const b = B('cross diagonal');
        const s = C('side length');
        const half = b / 2;
        check(s > half, 'The side must be longer than half the cross diagonal.', 'third');
        const d1 = Math.sqrt((s - half) * (s + half));
        check(d1 < a, 'That side is too long for these diagonals.', 'third');
        const long = Math.hypot(a - d1, half);
        return res((a * b) / 2, 2 * (s + long), long);
      }
      case 'ellipse': {
        const b = B('full height');
        return res(
          (Math.PI * a * b) / 4,
          ellipsePerimeter(a / 2, b / 2),
          Math.sqrt(1 - (Math.min(a, b) / Math.max(a, b)) ** 2),
        );
      }
      case 'ring': {
        const b = B('inner radius');
        check(b < a, 'The inner radius must be smaller than the outer radius.', 'second');
        return res(Math.PI * (a - b) * (a + b), 2 * Math.PI * (a + b), a - b);
      }
      default: {
        const t = radians(need(angle, 'angle', 'sector angle'));
        return res((a * a * t) / 2, a * t + (angle === 360 ? 0 : 2 * a), a * t);
      }
    }
  },
  examples: [
    {
      title: 'Rectangular room',
      inputs: { shape: 'rectangle', first: 5, second: 4 },
      outputs: { area: 20, perimeter: 18, extra: 6.403124237 },
    },
    {
      title: 'Trapezoid',
      inputs: { shape: 'trapezoid', first: 10, second: 4, third: 4 },
      outputs: { area: 28, perimeter: 24, extra: 5 },
    },
    {
      title: 'Triangle from three sides',
      inputs: { shape: 'triangle', first: 13, second: 14, third: 15 },
      outputs: { area: 84, perimeter: 42 },
    },
    {
      title: 'Parallelogram',
      inputs: { shape: 'parallelogram', first: 8, second: 5, third: 4 },
      outputs: { area: 32, perimeter: 26, extra: 11.70469991 },
    },
    {
      title: 'Rhombus',
      inputs: { shape: 'rhombus', first: 6, second: 8 },
      outputs: { area: 24, perimeter: 20 },
    },
    {
      title: 'Kite',
      inputs: { shape: 'kite', first: 20, second: 12, third: 10 },
      outputs: { area: 120, extra: 13.41640786, perimeter: 46.83281573 },
    },
    {
      title: 'Ellipse',
      inputs: { shape: 'ellipse', first: 10, second: 6 },
      outputs: { area: 47.1238898, perimeter: 25.52699886, extra: 0.8 },
    },
    {
      title: 'Ring',
      inputs: { shape: 'ring', first: 5, second: 3 },
      outputs: { area: 50.26548246, perimeter: 50.26548246 },
    },
    {
      title: 'Quarter sector',
      inputs: { shape: 'sector', first: 4, angle: 90 },
      outputs: { area: 12.56637061, perimeter: 14.28318531 },
    },
  ],
  refusals: [{ inputs: { shape: 'ring', first: 3, second: 5 }, message: 'smaller' }],
});
