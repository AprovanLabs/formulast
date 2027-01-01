import { defineFormula, f } from 'formulast';
import { BOWDITCH, FOOT, MPH_PER_KT, unitsIn, us } from '../_shared/sea';

const len = { unit: 'm', follows: us('ft') };
// Bowditch: Earth radius 3440.1 nmi, refraction factor 0.8279.
const horizon = (m: number, beta = 0.8279) => Math.sqrt((2 * 3440.1 * (m / 1852)) / beta);

export default defineFormula({
  title: 'Distance to horizon',
  summary:
    'Finds how far away the sea horizon is and the range at which a light or mast first comes into view.',
  about:
    'The geographic range of an object is the distance to your horizon plus the distance to its own. The figures follow Bowditch and include standard atmospheric refraction, which stretches the view about 10 percent beyond pure geometry. Unusual temperature layers can change that a lot. A light is seen at the lesser of its geographic range and its luminous range, which depends on brightness and visibility.',
  tags: [
    'geographic range',
    'horizon distance',
    'lighthouse range',
    'dipping distance',
    'visibility',
    'how far is the horizon',
    'height of eye',
  ],
  equation:
    'D = √(2 × r₀ × h ÷ β₀), with r₀ = 3440.1 nmi and β₀ = 0.8279\nabout 1.17 × √h (ft) or 2.12 × √h (m), in nmi\ngeographic range = D(eye) + D(object)',
  sources: [BOWDITCH],
  inputs: {
    units: unitsIn(),
    eye: f.number({ label: 'Height of eye', ...len, min: 0.1, max: 30000 }),
    target: f.number({
      label: 'Height of light or object',
      ...len,
      min: 0,
      max: 30000,
      default: 0,
      help: 'Leave at 0 for the horizon alone.',
    }),
    nominal: f.optional(
      f.number({
        label: 'Luminous or nominal range of the light',
        unit: 'nmi',
        min: 0.1,
        max: 100,
      }),
    ),
  },
  outputs: {
    range: f.number({ label: 'Geographic range', unit: 'nmi', decimals: 1 }),
    horizon: f.number({ label: 'Distance to your horizon', unit: 'nmi', decimals: 1 }),
    beyond: f.optional(
      f.number({ label: 'Added by the object’s height', unit: 'nmi', decimals: 1 }),
    ),
    km: f.number({ label: 'Geographic range in kilometers', unit: 'km', decimals: 1 }),
    miles: f.number({ label: 'Geographic range in statute miles', unit: 'mi', decimals: 1 }),
    geometric: f.number({ label: 'Range without refraction', unit: 'nmi', decimals: 1 }),
    visible: f.optional(
      f.number({ label: 'Range at which the light is seen', unit: 'nmi', decimals: 1 }),
    ),
    limit: f.optional(f.text({ label: 'Limited by' })),
  },
  compute: ({ units, eye, target, nominal }) => {
    const k = units === 'us' ? FOOT : 1;
    const h = horizon(eye * k);
    const t = horizon(target * k);
    const range = h + t;
    return {
      range,
      horizon: h,
      beyond: target > 0 ? t : null,
      km: range * 1.852,
      miles: range * MPH_PER_KT,
      geometric: horizon(eye * k, 1) + horizon(target * k, 1),
      visible: nominal === null ? null : Math.min(range, nominal),
      limit:
        nominal === null
          ? null
          : nominal < range
            ? 'Brightness of the light'
            : 'Curvature of the Earth',
    };
  },
  examples: [
    {
      title: 'Lighthouse from a sailboat',
      inputs: { eye: 3, target: 40, nominal: 20 },
      outputs: { horizon: 3.669033916, range: 17.06645152, limit: 'Curvature of the Earth' },
    },
    {
      title: 'Bowditch table: 100 ft',
      inputs: { units: 'us', eye: 100 },
      outputs: { horizon: 11.7, beyond: null },
      tolerance: 0.05,
    },
    {
      title: 'Dim light seen from 25 ft',
      inputs: { units: 'us', eye: 25, target: 150, nominal: 15 },
      outputs: { horizon: 5.84747784, beyond: 14.32333699, visible: 15 },
    },
    {
      title: 'From a beach',
      inputs: { eye: 1.8 },
      outputs: { range: 2.842021451, km: 5.263423727, geometric: 2.585927191 },
    },
  ],
});
