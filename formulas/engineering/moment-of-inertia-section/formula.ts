import { check, defineFormula, f } from 'formulast';
import { only } from '../_shared/common';

export default defineFormula({
  title: 'Section moment of inertia',
  summary: 'Computes area, second moment of area, and section modulus for common beam shapes.',
  about:
    'The second moment of area, often called the area moment of inertia, measures how well a shape resists bending. Ix is about the horizontal axis through the centroid, for loads pushing down on the section as drawn. Iy is about the vertical axis. Use these values for beam deflection and bending stress. For buckling, use the smaller of the two, which can be either one. Corners are taken as sharp, so rolled steel shapes differ slightly from catalog tables.',
  tags: [
    'moment of inertia',
    'second moment of area',
    'section modulus',
    'i beam',
    'cross section',
    'radius of gyration',
    'structural',
    'beam deflection',
    'what is the moment of inertia',
  ],
  equation:
    'rectangle: Ix = b·h³/12\ncircle: I = π·d⁴/64\nhollow shapes and I-beams: outer shape minus the voids\nS = I ÷ c, r = √(I/A)',
  inputs: {
    shape: f.choice({
      label: 'Shape',
      default: 'rectangle',
      options: {
        rectangle: 'Solid rectangle',
        box: 'Hollow rectangle (box)',
        circle: 'Solid circle',
        tube: 'Round tube',
        ibeam: 'I-beam',
      },
    }),
    width: f.number({
      label: 'Width',
      follows: {
        shape: {
          circle: { label: 'Diameter' },
          tube: { label: 'Outer diameter' },
          ibeam: { label: 'Flange width' },
        },
      },
      unit: 'mm',
      min: 0.1,
      max: 1e5,
    }),
    height: only({ shape: ['rectangle', 'box', 'ibeam'] }, 'Height', 'mm', 0.1, 1e5),
    wall: only({ shape: ['box', 'tube', 'ibeam'] }, 'Wall thickness', 'mm', 0.01, 1e5, {
      follows: { shape: { ibeam: { label: 'Flange thickness' } } },
    }),
    web: only({ shape: 'ibeam' }, 'Web thickness', 'mm', 0.01, 1e5),
  },
  outputs: {
    ix: f.number({ label: 'Ix (about the x axis)', unit: 'cm⁴' }),
    iy: f.number({ label: 'Iy (about the y axis)', unit: 'cm⁴' }),
    weakAxis: f.text({ label: 'Weak axis for buckling' }),
    area: f.number({ label: 'Area', unit: 'cm²' }),
    sx: f.number({ label: 'Section modulus Sx', unit: 'cm³' }),
    sy: f.number({ label: 'Section modulus Sy', unit: 'cm³' }),
    rx: f.number({ label: 'Radius of gyration rx', unit: 'mm', decimals: 2 }),
    ry: f.number({ label: 'Radius of gyration ry', unit: 'mm', decimals: 2 }),
  },
  compute: ({ shape, width: b, height, wall, web }) => {
    const round = shape === 'circle' || shape === 'tube';
    const hollow = shape === 'box' || shape === 'tube' || shape === 'ibeam';
    check(round || height !== null, 'Enter the height of the section.', 'height');
    check(!hollow || wall !== null, 'Enter the wall or flange thickness.', 'wall');
    const h = round ? b : height!;
    const t = hollow ? wall! : 0;
    check(
      2 * t < Math.min(b, h) || (shape === 'ibeam' && 2 * t < h),
      'The walls are too thick for this size.',
      'wall',
    );
    let a: number;
    let ix: number;
    let iy: number;
    if (round) {
      const d = hollow ? b - 2 * t : 0;
      a = (Math.PI * (b * b - d * d)) / 4;
      ix = iy = (Math.PI * (b ** 4 - d ** 4)) / 64;
    } else {
      let cut = b - 2 * t;
      const inner = h - 2 * t;
      if (shape === 'ibeam') {
        check(web !== null, 'Enter the web thickness.', 'web');
        check(web < b, 'The web must be narrower than the flange.', 'web');
        cut = b - web;
      }
      if (!hollow) cut = 0;
      a = b * h - cut * inner;
      ix = (b * h ** 3 - cut * inner ** 3) / 12;
      iy =
        shape === 'ibeam'
          ? (2 * t * b ** 3 + inner * web! ** 3) / 12
          : (h * b ** 3 - inner * cut ** 3) / 12;
    }
    return {
      ix: ix / 1e4,
      iy: iy / 1e4,
      weakAxis:
        Math.abs(ix - iy) <= 1e-9 * ix
          ? 'Equal about both axes'
          : ix < iy
            ? 'x axis (Ix)'
            : 'y axis (Iy)',
      area: a / 100,
      sx: ix / (h / 2) / 1e3,
      sy: iy / (b / 2) / 1e3,
      rx: Math.sqrt(ix / a),
      ry: Math.sqrt(iy / a),
    };
  },
  examples: [
    {
      title: 'Timber joist on edge',
      inputs: { width: 50, height: 200 },
      outputs: {
        ix: 3333.33333,
        iy: 208.333333,
        area: 100,
        sx: 333.333333,
        rx: 57.7350269,
        weakAxis: 'y axis (Iy)',
      },
    },
    {
      title: 'Square box 100 × 5',
      inputs: { shape: 'box', width: 100, height: 100, wall: 5 },
      outputs: { ix: 286.583333, area: 19, weakAxis: 'Equal about both axes' },
    },
    {
      title: 'Round bar',
      inputs: { shape: 'circle', width: 40 },
      outputs: { ix: 12.5663706, rx: 10 },
    },
    {
      title: 'Round tube',
      inputs: { shape: 'tube', width: 60, wall: 5 },
      outputs: { ix: 32.9376355, area: 8.6393798 },
    },
    {
      title: 'I-beam 100 × 200',
      inputs: { shape: 'ibeam', width: 100, height: 200, wall: 10, web: 6 },
      // parallel-axis sum of three plates, in cm
      outputs: {
        area: 30.8,
        ix: 2098.26667,
        iy: 166.990667,
      },
    },
    {
      title: 'Joist laid flat',
      inputs: { width: 200, height: 50 },
      outputs: { ix: 208.333333, iy: 3333.33333, weakAxis: 'x axis (Ix)' },
    },
  ],
  refusals: [{ inputs: { shape: 'tube', width: 20, wall: 10 }, message: 'too thick' }],
});
