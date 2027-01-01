import { check, defineFormula, f, steps } from 'formulast';
import { inUs, unitChoice } from '../_shared/media-expansion';

const reach = (label: string, help?: string) =>
  f.number({
    label,
    help,
    unit: 'm',
    min: 0.05,
    max: 1000,
    follows: inUs('ft', { min: 0.1, max: 3000 }),
  });

export default defineFormula({
  title: 'Light falloff',
  summary:
    'Works out how brightness and exposure change when a light moves closer or farther away.',
  about:
    'Light from a small source follows the inverse square law: doubling the distance leaves a quarter of the light, two stops less. Use it to reposition a lamp or flash, or to compare a subject with a background lit by the same source. You can also ask where to put the light for a chosen change in stops. Large softboxes up close, focused beams, and light bouncing off walls depart from this ideal.',
  tags: [
    'inverse square law',
    'light fall off',
    'lighting ratio',
    'flash distance',
    'stops',
    'studio lighting',
    'photography',
    'cinematography',
    'how much light is lost',
  ],
  equation:
    'relative brightness = (d₁ ÷ d₂)²\nchange in stops = 2 × log₂(d₁ ÷ d₂)\nd₂ = d₁ × 2^(−stops ÷ 2)\nnew f-number = f-number × d₁ ÷ d₂',
  sources: [
    {
      title: 'American Cinematographer, Revisiting — and Updating — Inverse-Square Law',
      url: 'https://theasc.com/article/revisiting-and-updating-inverse-square-law/',
    },
    {
      title: 'Imaging Resource, Understanding light falloff using the inverse square law',
      url: 'https://www.imaging-resource.com/news/understanding-light-falloff-using-the-inverse-square-law-of-light/',
    },
  ],
  inputs: {
    find: f.choice({
      label: 'Find',
      options: {
        change: 'Change in light at a new distance',
        distance: 'Distance for a change in light',
      },
      default: 'change',
    }),
    units: unitChoice(),
    start: reach('Starting distance', 'From the light to the subject.'),
    end: f.optional(
      f.number({
        label: 'New distance',
        unit: 'm',
        min: 0.05,
        max: 1000,
        when: { find: 'change' },
        follows: inUs('ft', { min: 0.1, max: 3000 }),
      }),
    ),
    target: f.optional(
      f.number({
        label: 'Wanted change in light',
        unit: 'stops',
        min: -20,
        max: 20,
        when: { find: 'distance' },
        help: 'Negative for less light, positive for more.',
      }),
    ),
    aperture: f.optional(
      f.number({
        label: 'Metered f-number at start',
        min: 0.7,
        max: 128,
        advanced: true,
        help: 'Optional. Gives the f-number that keeps the same exposure.',
      }),
    ),
    illuminance: f.optional(
      f.number({
        label: 'Illuminance at start',
        unit: 'lux',
        min: 0.01,
        max: 1e7,
        advanced: true,
        follows: inUs('fc'),
      }),
    ),
  },
  headline: { find: { distance: 'endOut' } },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'at',
    y: ['level'],
    title: 'Brightness by distance',
  },
  outputs: {
    stops: f.number({
      label: 'Change in light',
      unit: 'stops',
      decimals: 2,
      help: 'Negative means less light reaches the subject.',
    }),
    level: f.percent({ label: 'Brightness relative to start', decimals: 1 }),
    endOut: f.number({ label: 'New distance', unit: 'm', follows: inUs('ft') }),
    power: f.number({
      label: 'Light power needed to compensate',
      unit: '×',
      help: 'Multiply the light’s output by this to restore the starting brightness.',
    }),
    apertureOut: f.optional(f.number({ label: 'f-number for the same exposure', decimals: 1 })),
    illuminanceOut: f.optional(
      f.number({ label: 'Illuminance at new distance', unit: 'lux', follows: inUs('fc') }),
    ),
    curve: f.table({
      label: 'Falloff curve',
      columns: {
        at: f.number({ label: 'Distance', unit: 'm', follows: inUs('ft') }),
        level: f.percent({ label: 'Relative brightness', decimals: 1 }),
        change: f.number({ label: 'Change', unit: 'stops', decimals: 2 }),
      },
    }),
  },
  compute: ({ find, start, end, target, aperture, illuminance }) => {
    let d: number;
    if (find === 'change') {
      check(end !== null, 'Enter the new distance.', 'end');
      d = end;
    } else {
      check(target !== null, 'Enter the change in stops you want.', 'target');
      d = start * 2 ** (-target / 2);
    }
    const rel = (x: number) => (start / x) ** 2;
    const r = rel(d);
    const lo = Math.min(start, d) * 0.75;
    const hi = Math.max(start, d) * 1.5;
    return {
      stops: Math.log2(r),
      level: r * 100,
      endOut: d,
      power: 1 / r,
      apertureOut: aperture === null ? null : (aperture * start) / d,
      illuminanceOut: illuminance === null ? null : illuminance * r,
      curve: steps(lo, hi, 25).map((at) => ({
        at,
        level: rel(at) * 100,
        change: Math.log2(rel(at)),
      })),
    };
  },
  examples: [
    {
      title: 'Move a key light back',
      inputs: { start: 1.5, end: 2.5, aperture: 8 },
      outputs: { stops: -1.473931, level: 36, apertureOut: 4.8, illuminanceOut: null },
    },
    {
      title: 'Double the distance, in feet',
      inputs: { units: 'us', start: 6, end: 12, aperture: 8 },
      outputs: { stops: -2, level: 25, power: 4, apertureOut: 4 },
    },
    {
      title: 'Bring the light closer',
      inputs: { start: 3, end: 2, illuminance: 400 },
      outputs: { stops: 1.169925, level: 225, illuminanceOut: 900 },
    },
    {
      title: 'Distance for one stop less',
      inputs: { find: 'distance', start: 2, target: -1 },
      outputs: { endOut: 2.828427, stops: -1, level: 50 },
    },
  ],
  refusals: [{ inputs: { start: 2 }, message: 'new distance' }],
});
