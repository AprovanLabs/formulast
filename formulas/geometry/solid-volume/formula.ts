import { check, defineFormula, f } from 'formulast';
import { length, maybeLength, need, out, UNITS } from '../_shared/geo';

const PI = Math.PI;

export default defineFormula({
  title: 'Volume of solids',
  summary: 'Calculates the volume and surface area of common three-dimensional shapes.',
  about:
    'Choose a solid; its label lists the measurements to fill in, in order, and unused fields are ignored. Volume comes out in cubic units and area in square units. Cones, pyramids, and frustums are right solids, and the prism has an isosceles cross-section. Surface area covers every face, including bases. The ellipsoid takes its three semi-axes, and its surface area uses Knud Thomsen’s approximation, accurate to about 1% for most shapes.',
  tags: [
    'volume',
    'surface area',
    'cylinder',
    'sphere',
    'cone',
    'cube',
    'pyramid',
    'frustum',
    'torus',
    'how to calculate volume',
  ],
  equation:
    'box V = lwh\ncylinder V = πr²h; A = 2πr(r + h)\nsphere V = 4⁄3 πr³; A = 4πr²\ncone V = ⅓πr²h; A = πr(r + √(r² + h²))\nfrustum V = ⅓πh(R² + Rr + r²)\npyramid V = ⅓lwh\nspherical cap V = ⅓πh²(3r − h)\ntorus V = 2π²Rr²; A = 4π²Rr\nellipsoid V = 4⁄3 πabc',
  sources: [
    {
      title:
        'D. Zwillinger (ed.), CRC Standard Mathematical Tables and Formulae, chapter on geometry',
    },
  ],
  inputs: {
    shape: f.choice({
      label: 'Solid',
      default: 'cylinder',
      options: {
        cylinder: 'Cylinder: radius, height',
        box: 'Box: length, width, height',
        cube: 'Cube: edge',
        sphere: 'Sphere: radius',
        hemisphere: 'Hemisphere: radius',
        cone: 'Cone: radius, height',
        frustum: 'Frustum: bottom radius, top radius, height',
        pyramid: 'Pyramid: base length, base width, height',
        prism: 'Triangular prism: base, triangle height, length',
        cap: 'Spherical cap: sphere radius, cap height',
        torus: 'Torus: ring radius, tube radius',
        ellipsoid: 'Ellipsoid: three semi-axes',
      },
    }),
    first: length('First measurement', UNITS),
    second: maybeLength('Second measurement'),
    third: maybeLength('Third measurement'),
  },
  outputs: {
    volume: out('Volume'),
    surface: out('Total surface area'),
    lateral: f.optional(out('Lateral surface area', 'The sides, without the flat bases.')),
  },
  compute: ({ shape, first: a, second, third }) => {
    const B = (w: string) => need(second, 'second', w);
    const C = (w: string) => need(third, 'third', w);
    const res = (volume: number, surface: number, lateral: number | null = null) => ({
      volume,
      surface,
      lateral,
    });
    switch (shape) {
      case 'cylinder': {
        const h = B('height');
        return res(PI * a * a * h, 2 * PI * a * (a + h), 2 * PI * a * h);
      }
      case 'box': {
        const b = B('width');
        const h = C('height');
        return res(a * b * h, 2 * (a * b + b * h + a * h), 2 * h * (a + b));
      }
      case 'cube':
        return res(a ** 3, 6 * a * a, 4 * a * a);
      case 'sphere':
        return res((4 / 3) * PI * a ** 3, 4 * PI * a * a);
      case 'hemisphere':
        return res((2 / 3) * PI * a ** 3, 3 * PI * a * a, 2 * PI * a * a);
      case 'cone': {
        const h = B('height');
        const side = PI * a * Math.hypot(a, h);
        return res((PI * a * a * h) / 3, side + PI * a * a, side);
      }
      case 'frustum': {
        const b = B('top radius');
        const h = C('height');
        const side = PI * (a + b) * Math.hypot(a - b, h);
        return res((PI * h * (a * a + a * b + b * b)) / 3, side + PI * (a * a + b * b), side);
      }
      case 'pyramid': {
        const b = B('base width');
        const h = C('height');
        const side = a * Math.hypot(h, b / 2) + b * Math.hypot(h, a / 2);
        return res((a * b * h) / 3, side + a * b, side);
      }
      case 'prism': {
        const h = B('triangle height');
        const l = C('length');
        const side = (a + 2 * Math.hypot(h, a / 2)) * l;
        return res((a * h * l) / 2, side + a * h, side);
      }
      case 'cap': {
        const h = B('cap height');
        check(h <= 2 * a, 'The cap can’t be taller than the sphere’s diameter.', 'second');
        const side = 2 * PI * a * h;
        return res((PI * h * h * (3 * a - h)) / 3, side + PI * h * (2 * a - h), side);
      }
      case 'torus': {
        const r = B('tube radius');
        check(r <= a, 'The tube radius can’t exceed the ring radius.', 'second');
        return res(2 * PI * PI * a * r * r, 4 * PI * PI * a * r);
      }
      default: {
        const b = B('second semi-axis');
        const c = C('third semi-axis');
        const p = 1.6075;
        const m = ((a * b) ** p + (a * c) ** p + (b * c) ** p) / 3;
        return res((4 / 3) * PI * a * b * c, 4 * PI * m ** (1 / p));
      }
    }
  },
  examples: [
    {
      title: 'Cylindrical drum',
      inputs: { shape: 'cylinder', first: 0.3, second: 0.9, third: 1 },
      outputs: { volume: 0.2544690049, surface: 2.261946711, lateral: 1.696460033 },
    },
    {
      title: 'Box',
      inputs: { shape: 'box', first: 2, second: 3, third: 4 },
      outputs: { volume: 24, surface: 52, lateral: 40 },
    },
    {
      title: 'Sphere',
      inputs: { shape: 'sphere', first: 3, second: null, third: null },
      outputs: { volume: 113.0973355, surface: 113.0973355 },
    },
    {
      title: 'Cone',
      inputs: { shape: 'cone', first: 3, second: 4, third: null },
      outputs: { volume: 37.69911184, surface: 75.39822369 },
    },
    {
      title: 'Bucket (frustum)',
      inputs: { shape: 'frustum', first: 10, second: 14, third: 30 },
      outputs: { volume: 13697.34397, lateral: 2281.964328 },
    },
    {
      title: 'Square pyramid',
      inputs: { shape: 'pyramid', first: 6, second: 6, third: 4 },
      outputs: { volume: 48, surface: 96, lateral: 60 },
    },
    {
      title: 'Spherical cap',
      inputs: { shape: 'cap', first: 5, second: 2, third: null },
      outputs: { volume: 54.45427266, surface: 113.0973355 },
    },
    {
      title: 'Torus',
      inputs: { shape: 'torus', first: 5, second: 1, third: null },
      outputs: { volume: 98.69604401, surface: 197.392088 },
    },
    {
      title: 'Ellipsoid',
      inputs: { shape: 'ellipsoid', first: 3, second: 2, third: 1.5 },
      outputs: { volume: 37.69911184 },
    },
  ],
  refusals: [{ inputs: { shape: 'cap', first: 2, second: 5 }, message: 'diameter' }],
});
