import { defineFormula, f } from 'formulast';
import { exactAperture, readShutter, STOPS, shutter } from '../_shared/camera';

export default defineFormula({
  title: 'Exposure equivalence',
  summary: 'Finds the shutter speed that keeps exposure the same after changing aperture or ISO.',
  about:
    'Aperture, shutter speed, and ISO trade off in stops, each a doubling or halving of light. Start from settings that expose the scene correctly, then pick a new aperture or ISO to get the matching shutter speed. Use it to open up for a blurred background or to stop down for more depth of field. Standard marked apertures such as f/5.6 and f/11 are treated as exact stops. The exposure value (EV) describes the brightness of the scene at ISO 100; about 15 is bright sun.',
  tags: [
    'exposure triangle',
    'exposure value',
    'ev',
    'stops',
    'aperture',
    'shutter speed',
    'iso',
    'reciprocity',
    'photography',
    'what settings give same exposure',
  ],
  equation:
    'EV = log₂(N² ÷ t)\nEV at ISO 100 = EV − log₂(ISO ÷ 100)\nnew t = t × (new N ÷ N)² × (ISO ÷ new ISO) × 2^compensation',
  sources: [
    {
      title:
        'ISO 2720:1974, Photography — General purpose photographic exposure meters (photoelectric type)',
    },
  ],
  inputs: {
    aperture: f.number({ label: 'Current aperture (f-number)', min: 0.7, max: 128 }),
    shutterSpeed: f.text({
      label: 'Current shutter speed',
      maxLength: 16,
      help: 'Such as 1/250 or 2.',
    }),
    iso: f.number({ label: 'Current ISO', min: 6, max: 409600, default: 100 }),
    newAperture: f.optional(
      f.number({
        label: 'New aperture (f-number)',
        min: 0.7,
        max: 128,
        help: 'Leave blank to keep it.',
      }),
    ),
    newIso: f.optional(
      f.number({ label: 'New ISO', min: 6, max: 409600, help: 'Leave blank to keep it.' }),
    ),
    compensation: f.number({
      label: 'Exposure compensation',
      unit: 'stops',
      min: -10,
      max: 10,
      step: 0.5,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    newShutter: f.text({ label: 'New shutter speed' }),
    seconds: f.number({ label: 'New shutter speed in seconds', unit: 's' }),
    shift: f.number({ label: 'Change in shutter time', unit: 'stops', decimals: 2 }),
    ev100: f.number({ label: 'Scene brightness (EV at ISO 100)', decimals: 1 }),
    equivalents: f.table({
      label: 'Equivalent settings at the new ISO',
      columns: {
        stop: f.text({ label: 'Aperture' }),
        speed: f.text({ label: 'Shutter speed' }),
      },
    }),
  },
  compute: ({ aperture, shutterSpeed, iso, newAperture, newIso, compensation }) => {
    const t = readShutter(shutterSpeed, 'shutterSpeed');
    const n1 = exactAperture(aperture);
    const n2 = exactAperture(newAperture ?? aperture);
    const base = t * (iso / (newIso ?? iso)) * 2 ** compensation;
    const at = (n: number) => base * (n / n1) ** 2;
    const seconds = at(n2);
    return {
      newShutter: shutter(seconds),
      seconds,
      shift: Math.log2(seconds / t),
      ev100: Math.log2((n1 * n1) / t) - Math.log2(iso / 100),
      equivalents: STOPS.map(([nom, n]) => ({ stop: `f/${nom}`, speed: shutter(at(n)) })),
    };
  },
  examples: [
    {
      title: 'Open up from f/8 to f/2.8',
      inputs: { aperture: 8, shutterSpeed: '1/125', newAperture: 2.8 },
      outputs: { newShutter: '1/1,000 s', seconds: 0.001, shift: -3, ev100: 12.966 },
      tolerance: 0.001,
    },
    {
      title: 'Sunny 16, raised to ISO 400',
      inputs: { aperture: 16, shutterSpeed: '1/125', newIso: 400 },
      outputs: { newShutter: '1/500 s', ev100: 14.966 },
      tolerance: 0.001,
    },
    {
      title: 'Stop down for a long exposure',
      inputs: { aperture: 4, shutterSpeed: '1/2', iso: 800, newAperture: 16, newIso: 100 },
      outputs: { newShutter: '1 min 4 s', seconds: 64, shift: 7 },
    },
    {
      title: 'One stop brighter',
      inputs: { aperture: 5.6, shutterSpeed: '1/60', compensation: 1 },
      outputs: { newShutter: '1/30 s', shift: 1 },
    },
  ],
  refusals: [{ inputs: { aperture: 8, shutterSpeed: 'fast' }, message: '1/250' }],
});
