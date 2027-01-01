import { check, defineFormula, f, formatNumber, round } from 'formulast';
import {
  dist,
  distanceUnit,
  FF_DIAGONAL,
  MM_PER,
  sensorFields,
  sensorSize,
} from '../_shared/camera';

export default defineFormula({
  title: 'Depth of field',
  summary:
    'Finds the nearest and farthest distances that look sharp for a lens, aperture, and focus distance.',
  about:
    'Depth of field is the zone in front of and behind the focus point that looks acceptably sharp. Wider apertures, longer lenses, and closer subjects make it shallower. Sharpness is judged by a circle of confusion of 0.03 mm on full frame, scaled to other sensors by their diagonal. The hyperfocal distance is the focus setting that keeps everything from half that distance to infinity sharp, which is handy for landscapes. The model assumes a simple symmetric lens and is less reliable for close-up and macro work.',
  tags: [
    'dof',
    'hyperfocal distance',
    'bokeh',
    'aperture',
    'focus',
    'photography',
    'lens',
    'circle of confusion',
    'camera',
    'how deep is my depth of field',
  ],
  equation:
    'H = f² ÷ (N × c) + f\nnear = s × (H − f) ÷ (H + s − 2f)\nfar = s × (H − f) ÷ (H − s), infinite when s ≥ H\nf focal length, N f-number, c circle of confusion, s focus distance',
  sources: [
    {
      title: 'Jeff Conrad, Depth of Field in Depth',
      url: 'https://www.largeformatphotography.info/articles/DoFinDepth.pdf',
    },
  ],
  inputs: {
    focalLength: f.number({ label: 'Focal length', unit: 'mm', min: 1, max: 2000 }),
    aperture: f.number({ label: 'Aperture (f-number)', min: 0.7, max: 128 }),
    distance: f.number({ label: 'Focus distance', ...dist, min: 0.05, max: 10000 }),
    unit: distanceUnit(),
    ...sensorFields(),
    coc: f.optional(
      f.number({
        label: 'Circle of confusion',
        unit: 'mm',
        min: 0.001,
        max: 0.5,
        advanced: true,
        help: 'Leave blank to scale 0.03 mm to the sensor.',
      }),
    ),
  },
  outputs: {
    depth: f.text({ label: 'Total depth of field' }),
    near: f.number({ label: 'Near limit', ...dist, decimals: 2 }),
    far: f.optional(
      f.number({
        label: 'Far limit',
        ...dist,
        decimals: 2,
        help: 'Empty when it reaches infinity.',
      }),
    ),
    total: f.optional(f.number({ label: 'Total depth', ...dist, decimals: 2 })),
    inFront: f.number({ label: 'In front of subject', ...dist, decimals: 2 }),
    behind: f.optional(f.number({ label: 'Behind subject', ...dist, decimals: 2 })),
    frontShare: f.optional(f.percent({ label: 'Share in front', decimals: 0 })),
    hyperfocal: f.number({ label: 'Hyperfocal distance', ...dist, decimals: 2 }),
    circleOfConfusion: f.number({ label: 'Circle of confusion used', unit: 'mm', decimals: 3 }),
  },
  compute: (i) => {
    const { focalLength: fl, aperture, distance, unit } = i;
    const c = i.coc ?? (0.03 * sensorSize(i).d) / FF_DIAGONAL;
    const k = MM_PER[unit];
    const s = distance * k;
    check(s > fl * 1.05, 'The focus distance must be longer than the focal length.', 'distance');
    const H = (fl * fl) / (aperture * c) + fl;
    const near = (s * (H - fl)) / (H + s - 2 * fl) / k;
    const far = s < H ? (s * (H - fl)) / (H - s) / k : null;
    const total = far === null ? null : far - near;
    const front = distance - near;
    return {
      depth:
        total === null ? 'Infinite' : `${formatNumber(round(total, total < 1 ? 3 : 2))} ${unit}`,
      near,
      far,
      total,
      inFront: front,
      behind: far === null ? null : far - distance,
      frontShare: total === null ? null : (front / total) * 100,
      hyperfocal: H / k,
      circleOfConfusion: c,
    };
  },
  examples: [
    {
      title: '50 mm at f/8, 5 m away',
      inputs: { focalLength: 50, aperture: 8, distance: 5 },
      outputs: { depth: '6.14 m', near: 3.3894, far: 9.5274, total: 6.1381, hyperfocal: 10.4667 },
      tolerance: 0.0001,
    },
    {
      title: 'Portrait at 85 mm f/1.8',
      inputs: { focalLength: 85, aperture: 1.8, distance: 3 },
      outputs: { depth: '0.131 m', near: 2.936, far: 3.0668, inFront: 0.064, behind: 0.0668 },
      tolerance: 0.0001,
    },
    {
      title: 'Landscape beyond hyperfocal',
      inputs: { focalLength: 24, aperture: 11, distance: 3 },
      outputs: { depth: 'Infinite', near: 1.1091, far: null, hyperfocal: 1.7695 },
      tolerance: 0.0001,
    },
    {
      title: 'APS-C in feet',
      inputs: { focalLength: 35, aperture: 4, distance: 10, unit: 'ft', sensor: 'apsc' },
      outputs: { near: 8.3863, far: 12.3826, hyperfocal: 51.4887 },
      tolerance: 0.0001,
    },
    {
      title: 'Custom 40 × 30 mm sensor',
      inputs: {
        focalLength: 50,
        aperture: 8,
        distance: 5,
        sensor: 'custom',
        sensorWidth: 40,
        sensorHeight: 30,
      },
      outputs: { circleOfConfusion: 0.034669, hyperfocal: 9.0639 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { focalLength: 200, aperture: 4, distance: 0.1 }, message: 'longer than' }],
});
