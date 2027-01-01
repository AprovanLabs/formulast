import { check, defineFormula, f, refuse } from 'formulast';
import { MM_PER_IN, need } from '../_shared/common';

const usDiameter = (s: number) => (0.458 + 0.032 * s) * MM_PER_IN;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** UK sizes in half steps from A: half sizes up to Z½, then whole sizes to Z+8. */
const UK: number[] = [];
for (let n = 0; n <= 51; n++) UK.push(n);
for (let n = 52; n <= 66; n += 2) UK.push(n);
const ukCircumference = (n: number) => 37.5 + 0.625 * n;
const ukName = (n: number) =>
  n >= 52 ? `Z+${(n - 50) / 2}` : `${LETTERS[Math.floor(n / 2)]}${n % 2 ? '½' : ''}`;

function readUk(text: string): number {
  const t = text.trim().toUpperCase().replace(/\s+/g, '');
  const over = /^Z\+?([1-8])$/.exec(t);
  if (over) return 50 + 2 * Number(over[1]);
  const m = /^([A-Z])(\+?(?:½|1\/2|½)|\.5)?$/.exec(t.replace('1⁄2', '½'));
  if (!m)
    refuse(
      'Enter a UK size from A to Z½, such as N or N 1/2, or an oversize from Z+1 to Z+8.',
      'uk',
    );
  return 2 * LETTERS.indexOf(m[1]) + (m[2] ? 1 : 0);
}

const size = (label: string, system: string, min: number, max: number, unit?: string) =>
  f.optional(f.number({ label, min, max, unit, when: { system } }));

export default defineFormula({
  title: 'Ring size and blank',
  summary:
    'Converts ring sizes between US, UK, and European systems and finds the blank length for a band.',
  about:
    'Sizes are matched through the inside circumference. US sizes grow 0.032 in in diameter per size from 0.458 in at size 0. UK sizes follow BS 6820, growing 1.25 mm in circumference per letter from 37.5 mm at A. European (ISO 8653) sizes are the circumference in millimetres, and Swiss sizes are 40 less. Each system shows its nearest size. Some retailers’ charts differ by half a UK size, so compare measurements when fit matters. The blank length follows the middle of the metal and suits a plain band. Wide bands often need a slightly larger size, and hammering stretches the metal.',
  tags: [
    'ring size conversion',
    'ring blank',
    'uk ring size',
    'us ring size',
    'jewelry making',
    'wedding band',
    'silversmithing',
    'what is my ring size in us',
    'how long to cut a ring blank',
  ],
  equation:
    'US diameter (in) = 0.458 + 0.032 × size\nUK circumference (mm) = 37.5 + 1.25 × letters after A\nEU size = circumference (mm)\nSwiss size = circumference (mm) − 40\nblank length = π × (inside diameter + metal thickness)',
  sources: [
    { title: 'Ring Sizes, US ring sizes 0 to 16', url: 'https://www.ringsizes.biz/us.htm' },
    { title: 'Ring Sizes, British ring sizes (BS 6820)', url: 'https://www.ringsizes.biz/uk.htm' },
    {
      title: 'Ring Sizes, European ring sizes (ISO 8653)',
      url: 'https://www.ringsizes.biz/european.htm',
    },
    { title: 'Ring size, Wikipedia', url: 'https://en.wikipedia.org/wiki/Ring_size' },
    {
      title: 'HS Walsh & Sons, How to measure, mark and cut metal for jewellery making',
      url: 'https://www.hswalsh.com/how-to-start-making-jewellery/how-to-measure-mark-and-cut-metal-for-jewellery-making',
    },
  ],
  inputs: {
    system: f.choice({
      label: 'Size given as',
      default: 'us',
      options: {
        us: 'US or Canada',
        uk: 'UK, Ireland, Australia, New Zealand',
        eu: 'Europe or ISO (circumference)',
        swiss: 'Italy, Spain, Switzerland',
        diameter: 'Inside diameter',
      },
    }),
    us: f.optional(
      f.number({
        label: 'US size',
        min: 0,
        max: 16,
        step: 0.25,
        when: { system: 'us' },
        help: 'Use decimals for fractions, such as 6.75.',
      }),
    ),
    uk: f.optional(
      f.text({
        label: 'UK size',
        maxLength: 12,
        when: { system: 'uk' },
        help: 'A letter from A to Z, a half size such as N 1/2, or an oversize from Z+1 to Z+8.',
      }),
    ),
    eu: size('EU size (inside circumference)', 'eu', 36.5, 79, 'mm'),
    swiss: size('Swiss size', 'swiss', 0, 39),
    diameter: size('Inside diameter', 'diameter', 11.6, 25.1, 'mm'),
    thickness: f.number({
      label: 'Metal thickness',
      unit: 'mm',
      min: 0.2,
      max: 6,
      default: 1.5,
      help: 'Thickness of the strip or wire, measured from inside to outside of the band.',
    }),
  },
  outputs: {
    ukSize: f.text({ label: 'Nearest UK size' }),
    usSize: f.text({ label: 'Nearest US size' }),
    blank: f.number({ label: 'Blank length', unit: 'mm', decimals: 1 }),
    usExact: f.number({ label: 'Exact US size', decimals: 2 }),
    euSize: f.number({ label: 'EU size (inside circumference)', unit: 'mm', decimals: 1 }),
    swissSize: f.optional(f.number({ label: 'Swiss size', decimals: 1 })),
    inside: f.number({ label: 'Inside diameter', unit: 'mm', decimals: 2 }),
    insideIn: f.number({ label: 'Inside diameter in inches', unit: 'in', decimals: 3 }),
  },
  headline: { system: { uk: 'usSize', eu: 'usSize', swiss: 'usSize', diameter: 'usSize' } },
  compute: (i) => {
    let c: number;
    if (i.system === 'us') c = Math.PI * usDiameter(need(i.us, 'us', 'US ring size'));
    else if (i.system === 'uk') {
      check(i.uk?.trim(), 'Enter the UK ring size.', 'uk');
      c = ukCircumference(readUk(i.uk as string));
    } else if (i.system === 'eu') c = need(i.eu, 'eu', 'EU ring size');
    else if (i.system === 'swiss') c = need(i.swiss, 'swiss', 'Swiss ring size') + 40;
    else c = Math.PI * need(i.diameter, 'diameter', 'inside diameter');
    const d = c / Math.PI;
    const exact = (d / MM_PER_IN - 0.458) / 0.032;
    const quarter = Math.round(exact * 4) / 4;
    let near = UK[0];
    for (const n of UK)
      if (Math.abs(ukCircumference(n) - c) < Math.abs(ukCircumference(near) - c)) near = n;
    return {
      ukSize: c < 37.5 - 0.3125 ? 'Below A' : ukName(near),
      usSize: quarter > 16 ? 'Above 16' : String(Math.max(0, quarter) + 0),
      blank: Math.PI * (d + i.thickness),
      usExact: Math.abs(exact) < 1e-9 ? 0 : exact,
      euSize: c,
      swissSize: c >= 40 ? c - 40 : null,
      inside: d,
      insideIn: d / MM_PER_IN,
    };
  },
  examples: [
    {
      title: 'US size 7',
      inputs: { us: 7 },
      outputs: { ukSize: 'N½', usSize: '7', inside: 17.3228, euSize: 54.42118, blank: 59.13357 },
      tolerance: 0.00001,
    },
    {
      title: 'UK size T in 2 mm metal',
      inputs: { system: 'uk', uk: 'T', thickness: 2 },
      outputs: { usSize: '9.75', usExact: 9.67431, euSize: 61.25, blank: 67.53319 },
      tolerance: 0.00001,
    },
    {
      title: 'EU size 60',
      inputs: { system: 'eu', eu: 60 },
      outputs: { ukSize: 'S', usSize: '9.25', inside: 19.09859 },
      tolerance: 0.00001,
    },
    {
      title: '17.3 mm ring (HS Walsh example)',
      inputs: { system: 'diameter', diameter: 17.3 },
      outputs: { blank: 59.1 },
      tolerance: 0.05,
    },
    {
      title: 'Swiss size 15 in thin wire',
      inputs: { system: 'swiss', swiss: 15, thickness: 1.2 },
      outputs: { ukSize: 'O', usSize: '7.25', blank: 58.76991 },
      tolerance: 0.00001,
    },
  ],
  refusals: [
    { inputs: {}, message: 'US ring size' },
    { inputs: { system: 'uk', uk: '7' }, message: 'UK size from A' },
  ],
});
