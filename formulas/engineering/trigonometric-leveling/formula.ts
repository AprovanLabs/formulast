import { defineFormula, f, radians } from 'formulast';
import { FT, maybe, num, opt, out } from '../_shared/fields';
import { inFeet, lengthUnit } from '../_shared/survey';

const R = 6371000;
const res = (label: string) => out(label, 'm', { decimals: 3, follows: inFeet });

export default defineFormula({
  title: 'Trigonometric leveling',
  summary:
    'Finds the height difference from a slope distance and vertical angle measured with a total station.',
  about:
    'Carries an elevation from an instrument station to a target. Over long sights the earth curves away beneath the line and the air bends it back down a little; together they make distant targets read low by about 6.7 cm per kilometer squared. The refraction coefficient is usually taken as 0.13 or 0.14 but varies with weather and is least reliable close to the ground. Reciprocal observations from both ends cancel most of that error. The correction is negligible on short sights.',
  tags: [
    'trigonometric leveling',
    'trig leveling',
    'total station',
    'zenith angle',
    'curvature and refraction',
    'height difference',
    'surveying',
    'elevation from slope distance',
  ],
  equation:
    'HD = S sin z, VD = S cos z\nc&r = (1 − k) HD² ÷ 2R\nΔh = VD + c&r + HI − HT\nR = 6,371 km',
  sources: [{ title: 'Ghilani and Wolf, Elementary Surveying, chapters on leveling' }],
  inputs: {
    unit: lengthUnit,
    slope: num('Slope distance', 'm', 0.01, 1e5, { follows: inFeet }),
    convention: f.choice({
      label: 'Angle measured',
      options: { zenith: 'From zenith (90° is level)', vertical: 'From horizontal (0° is level)' },
      default: 'zenith',
    }),
    angle: num('Zenith angle', '°', 0.1, 179.9, {
      follows: { convention: { vertical: { label: 'Vertical angle', min: -89.9, max: 89.9 } } },
    }),
    hi: num('Instrument height', 'm', 0, 100, {
      default: 1.5,
      follows: { unit: { ft: { unit: 'ft', default: 5 } } },
    }),
    ht: num('Target height', 'm', 0, 100, {
      default: 1.5,
      follows: { unit: { ft: { unit: 'ft', default: 5 } } },
    }),
    base: opt('Station elevation', 'm', -1e4, 1e5, { follows: inFeet }),
    correct: f.boolean({ label: 'Correct for curvature and refraction', default: true }),
    k: num('Refraction coefficient k', '', -1, 1, {
      default: 0.13,
      step: 0.01,
      advanced: true,
      when: { correct: true },
    }),
  },
  outputs: {
    elevation: maybe('Target point elevation', 'm', { decimals: 3, follows: inFeet }),
    diff: res('Height difference'),
    horizontal: res('Horizontal distance'),
    vertical: res('Vertical component'),
    correction: maybe('Curvature and refraction correction', 'm', { decimals: 4, follows: inFeet }),
    grade: f.optional(f.percent({ label: 'Grade between points', decimals: 3 })),
  },
  compute: ({ unit, slope, convention, angle, hi, ht, base, correct, k }) => {
    const alt = radians(convention === 'zenith' ? 90 - angle : angle);
    const hd = slope * Math.cos(alt);
    const vd = slope * Math.sin(alt);
    const r = unit === 'ft' ? R / FT : R;
    const c = correct ? ((1 - k) * hd * hd) / (2 * r) : 0;
    const diff = vd + c + hi - ht;
    return {
      elevation: base === null ? null : base + diff,
      diff,
      horizontal: hd,
      vertical: vd,
      correction: correct ? c : null,
      grade: (100 * diff) / hd,
    };
  },
  examples: [
    {
      title: 'Uphill shot of 850 m',
      inputs: { slope: 850, angle: 86.5, hi: 1.62, ht: 1.8, base: 214.35 },
      outputs: {
        diff: 51.7604057,
        elevation: 266.110406,
        horizontal: 848.414579,
        correction: 0.0491471,
      },
      tolerance: 1e-6,
    },
    {
      title: 'One mile on the level',
      inputs: { unit: 'ft', slope: 5280, angle: 90, k: 0.14 },
      // The textbook value is 0.574 ft at one mile.
      outputs: { correction: 0.574 },
      tolerance: 0.002,
    },
    {
      title: 'Short downhill shot, uncorrected',
      inputs: { slope: 100, convention: 'vertical', angle: -30, hi: 1.5, ht: 2, correct: false },
      outputs: { diff: -50.5, vertical: -50, horizontal: 86.6025404 },
    },
  ],
});
