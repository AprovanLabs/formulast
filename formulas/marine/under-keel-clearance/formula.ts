import { defineFormula, f } from 'formulast';
import { FOOT, NAVIGATING, unitsIn, us } from '../_shared/sea';

const len = { unit: 'm', follows: us('ft') };
const out = (label: string, help?: string) => f.number({ label, ...len, decimals: 2, help });

export default defineFormula({
  title: 'Under-keel clearance',
  summary:
    'Finds the water left under a hull after tide, squat, wave motion, and a required margin.',
  about:
    'Add the tide to the charted depth, then take off the draft and every allowance. Squat, the sinkage of a moving hull in shallow water, uses Barrass’s rule of thumb. It grows with the square of speed through the water and doubles in a confined channel. The rule was fitted to ships in water 1.1 to 1.4 times their draft, so for small craft enter a known squat or leave it out. Block coefficients run from about 0.6 for container ships to 0.85 for tankers.',
  tags: [
    'ukc',
    'squat',
    'barrass formula',
    'draft',
    'draught',
    'depth under keel',
    'will i run aground',
    'ship squat',
  ],
  equation:
    'depth = charted depth + tide\nstatic clearance = depth − draft\nsquat (m) = Cb × V² ÷ 100 in open water, ÷ 50 in a confined channel\nnet clearance = static clearance − squat − allowances',
  sources: [
    { title: 'C. B. Barrass, Ship Squat and Interaction' },
    { title: 'UK MCA, MGN 199: Dangers of Interaction' },
  ],
  caution: `Follow port and company clearance rules. ${NAVIGATING}`,
  inputs: {
    units: unitsIn(),
    charted: f.number({
      label: 'Charted depth',
      ...len,
      min: -30,
      max: 500,
      help: 'Negative for a drying height.',
    }),
    tide: f.number({ label: 'Height of tide', ...len, min: -20, max: 80, default: 0 }),
    draft: f.number({ label: 'Deepest static draft', ...len, min: 0.1, max: 150 }),
    squatBy: f.choice({
      label: 'Squat',
      default: 'open',
      options: {
        open: 'Estimate in open water',
        confined: 'Estimate in a confined channel',
        known: 'Enter a known value',
        none: 'Leave out',
      },
    }),
    speed: f.number({
      label: 'Speed through the water',
      unit: 'kt',
      min: 0,
      max: 30,
      default: 10,
      when: { squatBy: ['open', 'confined'] },
    }),
    cb: f.number({
      label: 'Block coefficient',
      min: 0.4,
      max: 0.95,
      default: 0.8,
      when: { squatBy: ['open', 'confined'] },
    }),
    known: f.number({
      label: 'Known squat',
      ...len,
      min: 0,
      max: 20,
      default: 0,
      when: { squatBy: 'known' },
    }),
    motion: f.number({
      label: 'Allowance for waves, heel, and survey error',
      ...len,
      min: 0,
      max: 30,
      default: 0,
    }),
    required: f.number({
      label: 'Required net clearance',
      unit: 'm',
      min: 0,
      max: 30,
      default: 1,
      follows: us('ft', { default: 3 }),
    }),
  },
  outputs: {
    net: out('Net under-keel clearance'),
    status: f.text({ label: 'Status' }),
    spare: out('Margin over the requirement', 'Negative is a shortfall.'),
    depth: out('Depth of water'),
    still: out('Static clearance'),
    squat: out('Squat'),
    share: f.percent({ label: 'Net clearance as a share of draft', decimals: 1 }),
    tideNeeded: out('Least tide needed'),
    maxSpeed: f.optional(
      f.number({ label: 'Highest speed that keeps the requirement', unit: 'kt', decimals: 1 }),
    ),
  },
  compute: (i) => {
    const k = i.units === 'us' ? FOOT : 1;
    const div = i.squatBy === 'open' ? 100 : i.squatBy === 'confined' ? 50 : 0;
    const squat = div ? (i.cb * i.speed ** 2) / div / k : i.squatBy === 'known' ? i.known : 0;
    const depth = i.charted + i.tide;
    const still = depth - i.draft;
    const net = still - squat - i.motion;
    const spare = net - i.required;
    const room = still - i.motion - i.required;
    return {
      net,
      status:
        net <= 0
          ? 'Aground'
          : spare < -1e-9
            ? 'Below the required clearance'
            : 'Meets the required clearance',
      spare,
      depth,
      still,
      squat,
      share: (net / i.draft) * 100,
      tideNeeded: i.draft + squat + i.motion + i.required - i.charted,
      maxSpeed: div && room >= 0 ? Math.sqrt((room * k * div) / i.cb) : null,
    };
  },
  examples: [
    {
      title: 'Approach channel in a swell',
      inputs: { charted: 14, tide: 1.2, draft: 12.5, speed: 10, cb: 0.8, motion: 0.5 },
      outputs: { depth: 15.2, still: 2.7, squat: 0.8, net: 1.4, spare: 0.4, maxSpeed: 12.24744871 },
    },
    {
      title: 'Confined channel at 12 knots',
      inputs: { charted: 14, draft: 11, squatBy: 'confined', speed: 12, cb: 0.8 },
      outputs: { squat: 2.304, net: 0.696, status: 'Below the required clearance' },
    },
    {
      title: 'Sailboat over a bar, in feet',
      inputs: { units: 'us', charted: 4, tide: 5, draft: 6, squatBy: 'none' },
      outputs: { net: 3, status: 'Meets the required clearance', tideNeeded: 5 },
    },
    {
      title: 'Known squat',
      inputs: { charted: 10, draft: 8.5, squatBy: 'known', known: 0.6 },
      outputs: { net: 0.9, spare: -0.1 },
    },
    {
      title: 'Squat in feet',
      inputs: { units: 'us', charted: 45, draft: 38, speed: 8, cb: 0.75 },
      outputs: { squat: 1.57480315 },
    },
  ],
});
