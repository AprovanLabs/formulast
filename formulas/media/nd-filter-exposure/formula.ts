import { check, defineFormula, f, formatNumber, round } from 'formulast';
import { readShutter, shutter } from '../_shared/camera';

const toStops = (v: number, kind: string) =>
  kind === 'stops' ? v : kind === 'density' ? v / 0.3 : Math.log2(v);

export default defineFormula({
  title: 'ND filter exposure',
  summary: 'Works out the longer exposure needed when a neutral density filter is on the lens.',
  about:
    'Neutral density filters cut light so you can use slow shutter speeds to blur water and clouds, or wide apertures in daylight. Meter the scene without the filter, then enter the filter’s strength in whichever form it is marked: stops, optical density such as ND 0.9, or a factor such as ND1000. Each 0.3 of density is one stop, and ND1000 is treated as its true 1,000× (9.97 stops). Stack a second filter to combine them. Film may need extra time for reciprocity failure on long exposures.',
  tags: [
    'nd filter',
    'neutral density',
    'long exposure',
    'optical density',
    'nd1000',
    'shutter speed',
    'stops',
    'photography',
    'camera',
    'what shutter speed with nd',
  ],
  equation:
    'exposure = metered time × 2^stops\nstops = optical density ÷ 0.3 = log₂(filter factor)\nstacked filters add their stops',
  inputs: {
    shutterSpeed: f.text({
      label: 'Shutter speed without filter',
      maxLength: 16,
      help: 'Such as 1/125 or 0.5.',
    }),
    strength: f.number({
      label: 'Filter strength',
      unit: 'stops',
      min: 0.1,
      max: 1e6,
      follows: {
        marking: {
          density: { label: 'Optical density', unit: 'OD', step: 0.3 },
          factor: { label: 'Filter factor', unit: '×' },
        },
      },
    }),
    marking: f.choice({
      label: 'Marked as',
      default: 'stops',
      options: {
        stops: 'Stops',
        density: 'Optical density (e.g. 3.0)',
        factor: 'Filter factor (e.g. ND8)',
      },
    }),
    secondStops: f.number({
      label: 'Second filter',
      unit: 'stops',
      min: 0,
      max: 20,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    exposure: f.text({ label: 'Exposure with filter' }),
    seconds: f.number({ label: 'Exposure in seconds', unit: 's' }),
    stops: f.number({ label: 'Total reduction', unit: 'stops', decimals: 2 }),
    density: f.number({ label: 'Optical density', decimals: 2 }),
    factor: f.text({ label: 'Filter factor' }),
    common: f.table({
      label: 'Common filters',
      columns: {
        filter: f.text({ label: 'Filter' }),
        speed: f.text({ label: 'Exposure' }),
      },
    }),
  },
  compute: ({ shutterSpeed, strength, marking, secondStops }) => {
    const t = readShutter(shutterSpeed, 'shutterSpeed');
    check(
      marking !== 'factor' || strength >= 1,
      'A filter factor is at least 1, such as 8 for ND8.',
      'strength',
    );
    check(marking !== 'density' || strength <= 6, 'Enter an optical density up to 6.', 'strength');
    check(marking !== 'stops' || strength <= 20, 'Enter up to 20 stops.', 'strength');
    const stops = toStops(strength, marking) + secondStops;
    const seconds = t * 2 ** stops;
    return {
      exposure: shutter(seconds),
      seconds,
      stops,
      density: stops * 0.3,
      factor: `ND${formatNumber(round(2 ** stops, 2 ** stops < 10 ? 1 : 0))}`,
      common: [2, 3, 4, 6, 10, 15].map((s) => ({
        filter: `${s} stops (ND ${(s * 0.3).toFixed(1)})`,
        speed: shutter(t * 2 ** s),
      })),
    };
  },
  examples: [
    {
      title: '10-stop filter',
      inputs: { shutterSpeed: '1/60', strength: 10 },
      outputs: { exposure: '17.1 s', seconds: 17.0667, density: 3, factor: 'ND1,024' },
      tolerance: 0.0001,
    },
    {
      title: 'ND1000',
      inputs: { shutterSpeed: '1/8', strength: 1000, marking: 'factor' },
      outputs: { exposure: '2 min 5 s', seconds: 125, stops: 9.9658 },
      tolerance: 0.0001,
    },
    {
      title: 'Optical density 0.9',
      inputs: { shutterSpeed: '1/400', strength: 0.9, marking: 'density' },
      outputs: { exposure: '1/50 s', seconds: 0.02, stops: 3 },
    },
    {
      title: 'Stacked filters',
      inputs: { shutterSpeed: '1/30', strength: 10, secondStops: 3 },
      outputs: { exposure: '4 min 33 s', stops: 13 },
    },
  ],
  refusals: [{ inputs: { shutterSpeed: '1/60', strength: 30 }, message: '20 stops' }],
});
