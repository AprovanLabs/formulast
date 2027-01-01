import { defineFormula, degrees, f } from 'formulast';
import { unitsIn, us } from '../_shared/sea';

const len = { unit: 'm', follows: us('ft') };
const out = (label: string, help?: string) => f.number({ label, ...len, decimals: 1, help });

export default defineFormula({
  title: 'Anchor scope',
  summary: 'Works out how much anchor rode to let out and how much room the boat needs to swing.',
  about:
    'Scope is the length of rode divided by the height of the bow roller above the seabed, so count the tide still to come and the height of the bow. Common guidance is about 5:1 in calm conditions, 7:1 overnight, and up to 10:1 in heavy weather. All-chain rode is often set shorter. The swing radius treats the rode as a straight line, which is the farthest the boat can reach.',
  tags: [
    'anchor rode',
    'scope ratio',
    'swing radius',
    'anchoring',
    'how much anchor line',
    'anchor chain',
    'swing circle',
  ],
  equation:
    'height = depth + tide rise + bow height\nrode = scope × height\nswing radius = √(rode² − height²) + boat length\npull angle = asin(1 ÷ scope)',
  caution:
    'General guidance only. Follow your anchor maker’s advice, allow for the bottom and the forecast, and set an anchor alarm.',
  inputs: {
    units: unitsIn(),
    depth: f.number({ label: 'Water depth now', ...len, min: 0.5, max: 500 }),
    rise: f.number({ label: 'Tide still to rise', ...len, min: 0, max: 60, default: 0 }),
    bow: f.number({
      label: 'Bow roller above the water',
      unit: 'm',
      min: 0,
      max: 60,
      default: 1,
      follows: us('ft', { default: 3 }),
    }),
    scope: f.number({
      label: 'Scope',
      unit: ':1',
      min: 2,
      max: 15,
      default: 7,
      help: 'Enter 7 for 7:1.',
    }),
    boat: f.number({
      label: 'Boat length',
      unit: 'm',
      min: 0,
      max: 500,
      default: 10,
      follows: us('ft', { default: 33 }),
    }),
    available: f.optional(f.number({ label: 'Rode on board', ...len, min: 1, max: 3000 })),
  },
  outputs: {
    rode: out('Rode to let out'),
    height: out('Height from seabed to bow'),
    swing: out('Swing radius', 'From the anchor to the stern.'),
    circle: out('Swing circle diameter'),
    angle: f.number({
      label: 'Pull angle at the anchor',
      unit: '°',
      decimals: 1,
      help: 'With the rode pulled straight.',
    }),
    spare: f.optional(f.number({ label: 'Rode left on board', ...len, decimals: 1 })),
    short: f.optional(f.number({ label: 'Rode short by', ...len, decimals: 1 })),
    best: f.optional(f.number({ label: 'Most scope your rode allows', unit: ':1', decimals: 1 })),
  },
  compute: (i) => {
    const height = i.depth + i.rise + i.bow;
    const rode = i.scope * height;
    const swing = Math.sqrt(rode * rode - height * height) + i.boat;
    const left = i.available === null ? null : i.available - rode;
    return {
      rode,
      height,
      swing,
      circle: 2 * swing,
      angle: degrees(Math.asin(1 / i.scope)),
      spare: left !== null && left >= 0 ? left : null,
      short: left !== null && left < 0 ? -left : null,
      best: i.available === null ? null : i.available / height,
    };
  },
  examples: [
    {
      title: 'Overnight in a bay',
      inputs: { depth: 5, rise: 1.5, bow: 1.5, boat: 11 },
      outputs: { height: 8, rode: 56, swing: 66.42562584, angle: 8.213210702 },
    },
    {
      title: 'Lunch stop in feet',
      inputs: { units: 'us', depth: 10, bow: 2, scope: 5, boat: 25 },
      outputs: { rode: 60, swing: 83.78775383, circle: 167.5755077 },
    },
    {
      title: 'Not enough rode',
      inputs: { depth: 12, bow: 2, available: 70 },
      outputs: { rode: 98, short: 28, spare: null, best: 5 },
    },
    {
      title: 'Rode to spare',
      inputs: { units: 'us', depth: 15, bow: 5, available: 200 },
      outputs: { rode: 140, spare: 60 },
    },
  ],
});
