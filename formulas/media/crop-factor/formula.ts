import { defineFormula, f } from 'formulast';
import { FF_DIAGONAL, sensorFields, sensorSize } from '../_shared/camera';

export default defineFormula({
  title: 'Crop factor',
  summary:
    'Converts focal length and aperture on any sensor to their 35 mm full-frame equivalents.',
  about:
    'The crop factor compares a sensor’s diagonal with that of a 36 × 24 mm full frame. Multiplying the focal length by it gives the lens that would frame the same view on full frame. Multiplying the f-number gives the aperture with the same depth of field and total light; exposure settings themselves do not change. Factors here come from actual sensor dimensions, so they differ slightly from the rounded 1.5× or 1.6× often quoted. You can enter your own factor instead.',
  tags: [
    'equivalent focal length',
    '35mm equivalent',
    'aps-c',
    'micro four thirds',
    'full frame',
    'photography',
    'lens',
    'sensor',
    'what is my equivalent lens',
  ],
  equation:
    'crop factor = 43.27 mm ÷ sensor diagonal\nequivalent focal length = focal length × crop factor\nequivalent f-number = f-number × crop factor',
  inputs: {
    ...sensorFields(),
    focalLength: f.number({ label: 'Focal length', unit: 'mm', min: 0.5, max: 5000 }),
    aperture: f.optional(f.number({ label: 'Aperture (f-number)', min: 0.7, max: 128 })),
    factor: f.optional(
      f.number({
        label: 'Your own crop factor',
        min: 0.1,
        max: 50,
        advanced: true,
        help: 'Replaces the factor worked out from the sensor size.',
      }),
    ),
    wanted: f.optional(
      f.number({
        label: 'Full-frame focal length to match',
        unit: 'mm',
        min: 1,
        max: 5000,
        advanced: true,
      }),
    ),
  },
  outputs: {
    equivalentFocal: f.number({
      label: 'Full-frame equivalent focal length',
      unit: 'mm',
      decimals: 1,
    }),
    cropFactor: f.number({ label: 'Crop factor', unit: '×', decimals: 2 }),
    equivalentAperture: f.optional(
      f.number({ label: 'Equivalent f-number for depth of field', decimals: 1 }),
    ),
    neededFocal: f.optional(
      f.number({ label: 'Focal length needed on this sensor', unit: 'mm', decimals: 1 }),
    ),
    stops: f.number({
      label: 'Light-gathering difference',
      unit: 'stops',
      decimals: 1,
      help: 'Positive means the sensor gathers less total light than full frame.',
    }),
    area: f.optional(f.percent({ label: 'Sensor area relative to full frame', decimals: 0 })),
  },
  compute: (i) => {
    const size = i.factor === null ? sensorSize(i) : null;
    const k = i.factor ?? FF_DIAGONAL / size!.d;
    return {
      equivalentFocal: i.focalLength * k,
      cropFactor: k,
      equivalentAperture: i.aperture === null ? null : i.aperture * k,
      neededFocal: i.wanted === null ? null : i.wanted / k,
      stops: 2 * Math.log2(k),
      area: size ? ((size.w * size.h) / 864) * 100 : null,
    };
  },
  examples: [
    {
      title: '35 mm f/1.8 on APS-C',
      inputs: { sensor: 'apsc', focalLength: 35, aperture: 1.8 },
      outputs: {
        equivalentFocal: 53.687,
        cropFactor: 1.534,
        equivalentAperture: 2.761,
        area: 42.431,
      },
      tolerance: 0.001,
    },
    {
      title: '25 mm on Micro Four Thirds',
      inputs: { sensor: 'mft', focalLength: 25, wanted: 100 },
      outputs: { equivalentFocal: 49.985, neededFocal: 50.015, stops: 1.999 },
      tolerance: 0.001,
    },
    {
      title: 'Canon APS-C at the nominal 1.6×',
      inputs: { sensor: 'apscCanon', focalLength: 50, aperture: 2, factor: 1.6 },
      outputs: { equivalentFocal: 80, equivalentAperture: 3.2, area: null },
    },
    {
      title: 'Custom 40 × 30 mm sensor',
      inputs: { sensor: 'custom', sensorWidth: 40, sensorHeight: 30, focalLength: 50 },
      outputs: { cropFactor: 0.865332, equivalentFocal: 43.2666 },
      tolerance: 0.0001,
    },
  ],
});
