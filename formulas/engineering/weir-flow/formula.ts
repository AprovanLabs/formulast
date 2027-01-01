import { check, defineFormula, f, radians } from 'formulast';
import { G } from '../_shared/common';
import { FT, GAL, need, num, only, out, units, us } from '../_shared/fields';

// Coefficients of the US customary equations, in ft and ft³/s.
const FRANCIS = 3.33;
const CIPOLLETTI = 3.367;

export default defineFormula({
  title: 'Weir flow',
  summary: 'Estimates discharge over a sharp-crested rectangular, Cipolletti, or V-notch weir.',
  about:
    'Measures flow in a stream or channel from the head over a sharp-crested weir. Read the head upstream of the drawdown, at least four times the head back from the crest. Rectangular weirs use the Francis formula, which takes 0.1 head off the crest length for each contracted end, and suit heads from about 6 to 60 cm with a crest at least three heads long. V-notches suit small flows. Their coefficient is near 0.58 for a fully contracted 90° notch. The nappe must spring clear with air beneath it and the tailwater must stay below the crest. Approach velocity is ignored.',
  tags: [
    'weir',
    'v notch',
    'francis formula',
    'cipolletti',
    'stream gauging',
    'flow measurement',
    'open channel',
    'hydraulics',
    'how much water flows over a weir',
  ],
  equation:
    'rectangular (ft, ft³/s): Q = 3.33 (L − 0.1 n H) H^1.5, n = contracted ends\nCipolletti (ft, ft³/s): Q = 3.367 L H^1.5\nV-notch: Q = (8/15) Cd √(2g) tan(θ/2) H^2.5',
  sources: [
    {
      title: 'US Bureau of Reclamation, Water Measurement Manual, chapter 7',
      url: 'https://www.usbr.gov/tsc/techreferences/mands/wmm/',
    },
    { title: 'Francis, Lowell Hydraulic Experiments (1855)' },
  ],
  inputs: {
    units,
    kind: f.choice({
      label: 'Weir',
      options: {
        contracted: 'Rectangular, both ends contracted',
        one: 'Rectangular, one end contracted',
        suppressed: 'Rectangular, full channel width',
        cipolletti: 'Cipolletti (trapezoidal)',
        notch: 'V-notch',
      },
      default: 'contracted',
    }),
    head: num('Head over crest', 'm', 0.005, 10, {
      step: 0.01,
      follows: us('ft', { min: 0.02, max: 30 }),
    }),
    length: only(
      { kind: ['contracted', 'one', 'suppressed', 'cipolletti'] },
      'Crest length',
      'm',
      0.05,
      1000,
      {
        follows: us('ft', { min: 0.2, max: 3000 }),
      },
    ),
    angle: num('Notch angle', '°', 20, 120, { default: 90, when: { kind: 'notch' } }),
    coefficient: num('Discharge coefficient Cd', '', 0.4, 0.8, {
      default: 0.58,
      step: 0.01,
      when: { kind: 'notch' },
    }),
  },
  outputs: {
    flow: out('Discharge', 'L/s', { follows: us('ft³/s') }),
    other: out('Discharge per second', 'm³/s', {
      follows: us('US gal/min', { label: 'Discharge per minute', decimals: 0 }),
    }),
    daily: out('Volume per day', 'm³', { decimals: 0, follows: us('acre-ft', { decimals: 2 }) }),
    width: out('Effective crest or water width', 'm', {
      decimals: 3,
      follows: us('ft'),
      help: 'Crest length after end contractions, or the water width in a V-notch.',
    }),
    warning: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ units: u, kind, head, length, angle, coefficient }) => {
    const imp = u === 'us';
    const h = imp ? head * FT : head;
    let q: number;
    let w: number;
    const notes: string[] = [];
    if (kind === 'notch') {
      const t = Math.tan(radians(angle) / 2);
      q = (8 / 15) * coefficient * Math.sqrt(2 * G) * t * h ** 2.5;
      w = 2 * h * t;
      if (h < 0.05 || h > 0.4)
        notes.push('Standard V-notch ratings cover heads of roughly 5 to 38 cm (0.2 to 1.25 ft).');
    } else {
      const l = need(length, 'length', 'the crest length') * (imp ? FT : 1);
      const ends = kind === 'contracted' ? 2 : kind === 'one' ? 1 : 0;
      w = l - 0.1 * ends * h;
      check(
        w > 0,
        'The head is too large for so short a crest. Lengthen the crest or lower the head.',
        'length',
      );
      const c = kind === 'cipolletti' ? CIPOLLETTI : FRANCIS;
      q = c * (w / FT) * (h / FT) ** 1.5 * FT ** 3;
      if (l < 3 * h)
        notes.push('The crest is shorter than three times the head, outside the usual range.');
      if (h < 0.06) notes.push('Below about 6 cm (0.2 ft) the water may cling to the crest.');
    }
    return {
      flow: imp ? q / FT ** 3 : q * 1000,
      other: imp ? ((q * 1000) / GAL) * 60 : q,
      daily: imp ? ((q / FT ** 3) * 86400) / 43560 : q * 86400,
      width: imp ? w / FT : w,
      warning: notes.length ? notes.join(' ') : null,
    };
  },
  examples: [
    {
      title: 'Contracted weir, 1.5 m crest',
      inputs: { head: 0.25, length: 1.5 },
      outputs: { flow: 333.21898, width: 1.45 },
    },
    {
      title: 'Full-width weir in US units',
      inputs: { units: 'us', kind: 'suppressed', head: 1, length: 4 },
      outputs: { flow: 13.32, daily: 26.4198347 },
    },
    {
      title: 'One contracted end',
      inputs: { units: 'us', kind: 'one', head: 0.5, length: 3 },
      outputs: { flow: 3.47313173, width: 2.95 },
    },
    {
      title: 'Cipolletti weir',
      inputs: { units: 'us', kind: 'cipolletti', head: 0.8, length: 2 },
      outputs: { flow: 4.81845816 },
    },
    {
      title: '90° V-notch',
      inputs: { kind: 'notch', head: 0.2 },
      outputs: { flow: 24.5062605, width: 0.4 },
    },
  ],
});
