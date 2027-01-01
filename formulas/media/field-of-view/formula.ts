import { defineFormula, degrees, f } from 'formulast';
import { dist, distanceUnit, sensorFields, sensorSize } from '../_shared/camera';

const angle = (d: number, fl: number) => degrees(2 * Math.atan(d / 2 / fl));

export default defineFormula({
  title: 'Field of view',
  summary:
    'Works out the angle of view of a lens on a given sensor and the area it frames at a distance.',
  about:
    'The angle of view depends on the focal length and the size of the sensor behind it. Give a subject distance to see how wide and tall the framed scene is, which helps when choosing a lens for a room, a product shot, or a security camera. The figures assume a rectilinear lens focused at infinity. Fisheye lenses and close focusing give different results.',
  tags: [
    'fov',
    'angle of view',
    'aov',
    'lens',
    'focal length',
    'photography',
    'camera',
    'frame coverage',
    'sensor',
    'what is my field of view',
  ],
  equation:
    'angle = 2 × atan(sensor size ÷ (2 × focal length))\nframed size = distance × sensor size ÷ focal length',
  inputs: {
    focalLength: f.number({ label: 'Focal length', unit: 'mm', min: 1, max: 5000 }),
    ...sensorFields(),
    distance: f.optional(
      f.number({ label: 'Distance to subject', ...dist, min: 0.01, max: 100000 }),
    ),
    unit: distanceUnit(),
  },
  outputs: {
    horizontal: f.number({ label: 'Horizontal angle of view', unit: '°', decimals: 1 }),
    vertical: f.number({ label: 'Vertical angle of view', unit: '°', decimals: 1 }),
    diagonal: f.number({ label: 'Diagonal angle of view', unit: '°', decimals: 1 }),
    frameWidth: f.optional(f.number({ label: 'Framed width', ...dist, decimals: 2 })),
    frameHeight: f.optional(f.number({ label: 'Framed height', ...dist, decimals: 2 })),
  },
  compute: (i) => {
    const { w, h, d } = sensorSize(i);
    const fl = i.focalLength;
    return {
      horizontal: angle(w, fl),
      vertical: angle(h, fl),
      diagonal: angle(d, fl),
      frameWidth: i.distance === null ? null : (i.distance * w) / fl,
      frameHeight: i.distance === null ? null : (i.distance * h) / fl,
    };
  },
  examples: [
    {
      title: '50 mm on full frame',
      inputs: { focalLength: 50, distance: 10 },
      outputs: {
        horizontal: 39.598,
        vertical: 26.991,
        diagonal: 46.793,
        frameWidth: 7.2,
        frameHeight: 4.8,
      },
      tolerance: 0.001,
    },
    {
      title: '24 mm wide angle',
      inputs: { focalLength: 24 },
      outputs: { horizontal: 73.74, vertical: 53.13, diagonal: 84.062, frameWidth: null },
      tolerance: 0.001,
    },
    {
      title: '35 mm on APS-C',
      inputs: { focalLength: 35, sensor: 'apsc', distance: 3 },
      outputs: { horizontal: 37.115, vertical: 25.127, frameWidth: 2.014 },
      tolerance: 0.001,
    },
    {
      title: 'Custom 40 × 30 mm sensor in feet',
      inputs: {
        focalLength: 50,
        sensor: 'custom',
        sensorWidth: 40,
        sensorHeight: 30,
        distance: 10,
        unit: 'ft',
      },
      outputs: { diagonal: 53.1301, frameWidth: 8, frameHeight: 6 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { focalLength: 50, sensor: 'custom' }, message: 'custom sensor' }],
});
