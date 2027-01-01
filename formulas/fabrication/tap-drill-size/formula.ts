import { check, defineFormula, f, gcd } from 'formulast';
import { given, length, lengthOut } from '../_shared/shop';
import { pitchOf, threadInputs } from '../_shared/thread';
import drills from './drills.json';

function fraction(n: number) {
  const whole = Math.floor(n / 64);
  const rest = n % 64;
  if (!rest) return `${whole} in`;
  const g = gcd(rest, 64);
  return `${whole ? `${whole}-` : ''}${rest / g}/${64 / g} in`;
}

/** Fractional drills in 1/64 in steps, then number and letter drills. */
const INCH: [string, number][] = [
  ...Array.from({ length: 112 }, (_, k): [string, number] => [fraction(k + 1), (k + 1) / 64]),
  ...drills.num.map((d, k): [string, number] => [`#${k + 1}`, d]),
  ...drills.let.map((d, k): [string, number] => [String.fromCharCode(65 + k), d]),
];

function nearest(x: number, inch: boolean): [string, number] | null {
  if (inch) {
    if (x > 1.75) return null;
    let best = INCH[0];
    for (const c of INCH) if (Math.abs(c[1] - x) < Math.abs(best[1] - x) - 1e-12) best = c;
    return best;
  }
  const step = x < 3 ? 0.05 : x < 14 ? 0.1 : x < 25 ? 0.25 : 0.5;
  const d = Math.round(Math.round(x / step) * step * 100) / 100;
  return [`${d} mm`, d];
}

export default defineFormula({
  title: 'Tap drill size',
  summary: 'Finds the drill size for a target thread percentage, or the percentage a drill leaves.',
  about:
    'Give either the thread percentage you want or the drill you have. For cutting taps, 100% is the traditional double depth of 1.299 × pitch, so the usual metric rule of diameter minus pitch gives about 77%. Around 75% is common, and 60 to 70% eases tapping in tough metals. Forming taps use the published 0.68 × pitch factor; check the tap maker’s chart, since forming is sensitive to hole size. The nearest drill comes from metric steps of 0.05 mm below 3 mm, 0.1 mm below 14 mm, 0.25 mm below 25 mm, and 0.5 mm above, or from number, letter, and 1/64 in drills up to 1-3/4 in. Drills cut slightly oversize. For a specified thread class, confirm the hole lies within that class’s minor diameter limits.',
  tags: [
    'tap drill',
    'thread engagement',
    'percent of thread',
    'tapping',
    'form tap',
    'roll tap',
    'drill chart',
    'what size drill for a tap',
  ],
  equation:
    'drill = D − c × (% ÷ 100) × P\n% = 100 × (D − drill) ÷ (c × P)\nc = 1.299 for cutting taps, 0.68 for forming taps\nP = pitch = 1 ÷ TPI',
  sources: [
    { title: 'Tapmatic: Tapping Formulas', url: 'https://www.tapmatic.com/tapping-formulas.php' },
    {
      title: 'Gühring: Common Formulas for Tapping',
      url: 'https://guhring.com/media/support/Common-Formulas-For-Tapping.pdf',
    },
    { title: 'Drill bit sizes, Wikipedia', url: 'https://en.wikipedia.org/wiki/Drill_bit_sizes' },
  ],
  inputs: {
    ...threadInputs,
    tap: f.choice({
      label: 'Tap type',
      default: 'cut',
      options: { cut: 'Cutting tap', form: 'Forming (roll) tap' },
    }),
    percent: f.optional(
      f.percent({
        label: 'Thread percentage',
        min: 30,
        max: 100,
        help: 'Fill in this or the drill diameter. Try 75 for cutting taps or 65 for forming taps.',
      }),
    ),
    drill: f.optional(length('Drill diameter', 0.5, 300)),
  },
  solve: { inputs: ['percent', 'drill'], count: 1 },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Solved' }),
    size: lengthOut('Drill diameter', 3),
    engagement: f.percent({ label: 'Thread percentage', decimals: 1 }),
    nearestDrill: f.optional(f.text({ label: 'Nearest standard drill' })),
    nearestSize: f.optional(lengthOut('Nearest drill diameter', 3)),
    nearestPercent: f.optional(f.percent({ label: 'Thread with nearest drill', decimals: 1 })),
  },
  compute: ({ units, diameter: d, pitch, tap, percent, drill }) => {
    given(1, [percent, drill], 'Give either a thread percentage or a drill diameter.');
    const full = (tap === 'cut' ? 1.299 : 0.68) * pitchOf(units, d, pitch);
    const share = (x: number) => (100 * (d - x)) / full;
    if (drill !== null) {
      check(drill < d, 'The drill must be smaller than the major diameter.', 'drill');
      check(share(drill) <= 150, 'That drill is far too small for this thread.', 'drill');
      return {
        lead: 'engagement',
        size: drill,
        engagement: share(drill),
        nearestDrill: null,
        nearestSize: null,
        nearestPercent: null,
      };
    }
    const size = d - (full * percent!) / 100;
    const near = nearest(size, units === 'us');
    const ok = near && near[1] < d ? near : null;
    return {
      lead: 'size',
      size,
      engagement: percent!,
      nearestDrill: ok ? ok[0] : null,
      nearestSize: ok ? ok[1] : null,
      nearestPercent: ok ? share(ok[1]) : null,
    };
  },
  examples: [
    {
      title: 'M10 × 1.5 at 75%',
      inputs: { diameter: 10, pitch: 1.5, percent: 75 },
      outputs: {
        size: 8.538625,
        nearestDrill: '8.5 mm',
        nearestSize: 8.5,
        nearestPercent: 76.98229407,
      },
    },
    {
      title: '1/4-20 at 75%',
      inputs: { units: 'us', diameter: 0.25, pitch: 20, percent: 75 },
      outputs: {
        size: 0.2012875,
        nearestDrill: '#7',
        nearestSize: 0.201,
        nearestPercent: 75.44264819,
      },
    },
    {
      title: '1/4-20 forming tap at 65%',
      inputs: { units: 'us', diameter: 0.25, pitch: 20, tap: 'form', percent: 65 },
      outputs: {
        size: 0.2279,
        nearestDrill: '#1',
        nearestSize: 0.228,
        nearestPercent: 64.70588235,
      },
    },
    {
      title: 'M6 × 1 with a 5 mm drill',
      inputs: { diameter: 6, pitch: 1, drill: 5 },
      outputs: { engagement: 76.98229407, lead: 'engagement' },
    },
    {
      title: '1/2-13 at 75%',
      inputs: { units: 'us', diameter: 0.5, pitch: 13, percent: 75 },
      outputs: {
        size: 0.4250576923,
        nearestDrill: '27/64 in',
        nearestSize: 0.421875,
        nearestPercent: 78.18514242,
      },
    },
  ],
  refusals: [
    { inputs: { diameter: 10, pitch: 1.5 }, message: 'either' },
    { inputs: { diameter: 10, pitch: 1.5, drill: 10 }, message: 'smaller' },
  ],
});
