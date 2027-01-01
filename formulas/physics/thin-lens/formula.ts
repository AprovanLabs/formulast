import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Thin lens',
  summary: 'Finds the position, size, and kind of image a thin lens produces.',
  about:
    'Use a positive focal length for a converging lens and a negative one for a diverging lens. A positive image distance means a real image on the far side of the lens, which a screen can catch. A negative one means a virtual image on the object’s side, seen only by looking through the lens. Negative magnification means the image is upside down. The lens is treated as thin and free of aberrations.',
  tags: [
    'thin lens',
    'lens equation',
    'focal length',
    'magnification',
    'optics',
    'diopters',
    'image distance',
    'where does the image form',
  ],
  equation: '1/f = 1/dₒ + 1/dᵢ\nm = −dᵢ ÷ dₒ\npower (diopters) = 1 ÷ f (m)',
  inputs: {
    focalLength: f.number({
      label: 'Focal length',
      unit: 'cm',
      min: -1e5,
      max: 1e5,
      help: 'Negative for a diverging lens.',
    }),
    objectDistance: f.number({ label: 'Object distance', unit: 'cm', min: 0.01, max: 1e6 }),
    objectHeight: f.number({
      label: 'Object height',
      unit: 'cm',
      min: 0.001,
      max: 1e5,
      default: 2,
    }),
  },
  outputs: {
    imageDistance: f.number({ label: 'Image distance', unit: 'cm' }),
    magnification: f.number({ label: 'Magnification', unit: '×' }),
    imageHeight: f.number({ label: 'Image height', unit: 'cm' }),
    kind: f.text({ label: 'Image' }),
    power: f.number({ label: 'Lens power', unit: 'D' }),
  },
  compute: ({ focalLength: fl, objectDistance: d, objectHeight }) => {
    check(Math.abs(fl) >= 0.01, 'Enter a focal length other than zero.', 'focalLength');
    check(
      Math.abs(d - fl) > 1e-9 * Math.abs(fl),
      'With the object at the focal point, the rays leave parallel and no image forms.',
      'objectDistance',
    );
    const imageDistance = (fl * d) / (d - fl);
    const magnification = -imageDistance / d;
    const size = Math.abs(magnification);
    return {
      imageDistance,
      magnification,
      imageHeight: magnification * objectHeight,
      kind: `${imageDistance > 0 ? 'Real, inverted' : 'Virtual, upright'}, ${
        Math.abs(size - 1) < 1e-9 ? 'same size' : size > 1 ? 'enlarged' : 'reduced'
      }`,
      power: 100 / fl,
    };
  },
  examples: [
    {
      title: 'Converging lens',
      inputs: { focalLength: 10, objectDistance: 30, objectHeight: 4 },
      outputs: {
        imageDistance: 15,
        magnification: -0.5,
        imageHeight: -2,
        power: 10,
        kind: 'Real, inverted, reduced',
      },
    },
    {
      title: 'Magnifying glass',
      inputs: { focalLength: 10, objectDistance: 6, objectHeight: 2 },
      outputs: { imageDistance: -15, magnification: 2.5, kind: 'Virtual, upright, enlarged' },
    },
    {
      title: 'Diverging lens',
      inputs: { focalLength: -20, objectDistance: 40, objectHeight: 2 },
      outputs: { imageDistance: -13.3333, magnification: 0.333333, power: -5 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { focalLength: 10, objectDistance: 10 }, message: 'focal point' }],
});
