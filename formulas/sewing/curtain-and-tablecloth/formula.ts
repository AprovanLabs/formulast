import { check, defineFormula, f } from 'formulast';
import {
  costOf,
  costOut,
  measure,
  need,
  sizeText,
  system,
  toBolt,
  toBuy,
  unitsInput,
  up,
  upTo,
  widthsFor,
} from '../_shared/units';

const u = system();
const curtain = { project: 'curtains' };
const table = { project: ['rectTable', 'roundTable'] };

export default defineFormula({
  title: 'Curtains and tablecloths',
  summary: 'Works out fabric widths, cut lengths, and yardage for curtains or a tablecloth.',
  about:
    'For curtains, the rod width plus returns and overlap is multiplied by the fullness and divided into whole widths of fabric for each curtain. Each cut length adds the heading and hem allowances. A tablecloth adds the drop to every side and then the hem allowance. When it is wider than the fabric, widths are sewn together along its length. A round cloth is cut from a square. With a patterned fabric, each cut length is rounded up to whole repeats and one more repeat is added to the total. Lining and shrinkage are not included.',
  tags: [
    'curtains',
    'drapery',
    'tablecloth',
    'yardage',
    'pattern repeat',
    'sewing',
    'how much fabric for curtains',
    'what size tablecloth',
  ],
  equation:
    'widths per curtain = ceil((rod + returns) × fullness ÷ curtains ÷ (fabric width − 2 × side allowance))\ncurtain cut length = drop + heading + hem\ntablecloth = table + 2 × drop, plus 2 × hem to cut\nwith a repeat: cut length rounded up to whole repeats\nfabric = widths × cut length × quantity + one repeat',
  sources: [
    {
      title: 'Eisenkolb, How to Calculate Fabric for Drapery',
      url: 'https://www.eisenkolb.com/window/en/blog/how-to-calculate-fabric-for-drapery/',
    },
    {
      title: 'Solino Home, How to Choose a Tablecloth Size',
      url: 'https://www.solinohome.com/blogs/buying-guide/how-to-choose-a-tablecloth-size',
    },
  ],
  inputs: {
    units: unitsInput(),
    project: f.choice({
      label: 'Project',
      default: 'curtains',
      options: {
        curtains: 'Curtains',
        rectTable: 'Rectangular or square tablecloth',
        roundTable: 'Round tablecloth',
      },
    }),
    rod: f.optional(u.len('Rod or track width', [6, 600], [15, 1500], { when: curtain })),
    drop: f.optional(u.len('Finished curtain length', [6, 300], [15, 750], { when: curtain })),
    fullness: f.number({
      label: 'Fullness',
      unit: '×',
      min: 1,
      max: 4,
      default: 2,
      when: curtain,
      help: 'About 1.5 for tab tops, 2 for gathered or eyelet headings, and 2.5 for pinch pleats.',
    }),
    curtains: f.integer({
      label: 'Curtains on the rod',
      min: 1,
      max: 10,
      default: 2,
      when: curtain,
      help: '2 for a pair, 1 for a single curtain.',
    }),
    tableWidth: f.optional(
      u.len('Table width', [6, 120], [15, 300], { when: { project: 'rectTable' } }),
    ),
    tableLength: f.optional(
      u.len('Table length', [6, 400], [15, 1000], { when: { project: 'rectTable' } }),
    ),
    diameter: f.optional(
      u.len('Table diameter', [6, 120], [15, 300], { when: { project: 'roundTable' } }),
    ),
    overhang: u.len('Drop on each side', [0, 40, 10], [0, 100, 25], {
      when: table,
      help: 'About 8 to 12 in (20 to 30 cm) for dining, or the table height to reach the floor.',
    }),
    fabricWidth: u.width(54, 140),
    quantity: f.integer({
      label: 'How many to make',
      min: 1,
      max: 100,
      default: 1,
      help: 'Number of identical windows or tablecloths.',
    }),
    repeat: u.len('Vertical pattern repeat', [0, 60, 0], [0, 150, 0], {
      help: 'Enter 0 for plain fabric.',
    }),
    heading: u.len('Heading allowance', [0, 24, 4], [0, 60, 10], {
      when: curtain,
      advanced: true,
      help: 'Total fabric turned over at the top.',
    }),
    hem: u.len('Bottom hem allowance', [0, 24, 8], [0, 60, 20], {
      when: curtain,
      advanced: true,
      help: 'Total fabric turned up at the bottom. 8 in makes a doubled 4 in hem.',
    }),
    side: u.len('Side allowance per edge', [0, 6, 2], [0, 15, 5], {
      when: curtain,
      advanced: true,
      help: 'Taken from both edges of every width for side hems or seams.',
    }),
    returns: u.len('Returns and overlap', [0, 60, 0], [0, 150, 0], {
      when: curtain,
      advanced: true,
      help: 'Total extra finished width for wrapping back to the wall and overlapping at the center.',
    }),
    clothHem: u.len('Hem allowance per edge', [0, 6, 2], [0, 15, 5], {
      when: table,
      advanced: true,
      help: 'Total fabric turned under at each edge. 2 in makes a doubled 1 in hem.',
    }),
    seam: u.len('Seam allowance for joins', [0, 2, 0.5], [0, 5, 1.5], {
      when: table,
      advanced: true,
    }),
    buyStep: u.buyStep(),
    price: u.price(),
  },
  outputs: {
    buy: u.boltOut('Fabric to buy'),
    finished: f.text({
      label: 'Finished size',
      help: 'For curtains, the width covered on the rod.',
    }),
    finishedWidth: u.lenOut('Finished width'),
    finishedLength: u.lenOut('Finished length'),
    widths: f.integer({
      label: 'Widths of fabric for one',
      help: 'For one window or one tablecloth.',
    }),
    perCurtain: f.optional(f.integer({ label: 'Widths per curtain' })),
    actualFullness: f.optional(f.number({ label: 'Fullness with whole widths', unit: '×' })),
    cutLength: u.lenOut('Cut length of each width'),
    cutWidth: f.optional(u.lenOut('Total cut width')),
    totalCuts: f.integer({ label: 'Total widths to cut' }),
    needed: u.boltOut('Fabric before rounding'),
    cost: costOut,
  },
  compute: (i) => {
    const { units, fabricWidth: fw } = i;
    let fwDone: number;
    let flDone: number;
    let widths: number;
    let cut: number;
    let perCurtain: number | null = null;
    let actualFullness: number | null = null;
    let cutWidth: number | null = null;
    let finished: string;
    if (i.project === 'curtains') {
      const rod = need(i.rod, 'Enter the rod or track width.', 'rod');
      flDone = need(i.drop, 'Enter the finished curtain length.', 'drop');
      fwDone = rod + i.returns;
      const net = fw - 2 * i.side;
      check(net > fw / 4, 'The side allowances use up too much of the fabric width.', 'side');
      perCurtain = up((fwDone * i.fullness) / i.curtains / net);
      widths = perCurtain * i.curtains;
      actualFullness = (widths * net) / fwDone;
      cut = flDone + i.heading + i.hem;
      finished = sizeText(fwDone, flDone, units);
    } else {
      const round = i.project === 'roundTable';
      const w = round
        ? need(i.diameter, 'Enter the table diameter.', 'diameter')
        : need(i.tableWidth, 'Enter the table width.', 'tableWidth');
      const l = round ? w : need(i.tableLength, 'Enter the table length.', 'tableLength');
      fwDone = w + 2 * i.overhang;
      flDone = l + 2 * i.overhang;
      cutWidth = fwDone + 2 * i.clothHem;
      cut = flDone + 2 * i.clothHem;
      widths = widthsFor(cutWidth, fw, i.seam, 'seam');
      finished = round ? `${measure(fwDone, units)} across` : sizeText(fwDone, flDone, units);
    }
    if (i.repeat > 0) cut = upTo(cut, i.repeat);
    const totalCuts = widths * i.quantity;
    const total = totalCuts * cut + i.repeat;
    const buy = toBuy(total, units, i.buyStep);
    return {
      buy,
      finished,
      finishedWidth: fwDone,
      finishedLength: flDone,
      widths,
      perCurtain,
      actualFullness,
      cutLength: cut,
      cutWidth,
      totalCuts,
      needed: toBolt(total, units),
      cost: costOf(i.price, buy),
    };
  },
  examples: [
    {
      title: 'Pair of floor-length curtains',
      inputs: { rod: 72, drop: 84, price: 18 },
      outputs: {
        perCurtain: 2,
        actualFullness: 2.7777777777777777,
        buy: 10.75,
        finishedWidth: 72.0,
        finishedLength: 84.0,
        widths: 4,
        cutLength: 96.0,
        totalCuts: 4,
        needed: 10.666666666666666,
        cost: 193.5,
      },
    },
    {
      title: 'Patterned drapes with returns',
      inputs: { rod: 96, drop: 90, fullness: 2.5, repeat: 25, returns: 10, quantity: 2 },
      outputs: {
        perCurtain: 3,
        actualFullness: 2.830188679245283,
        buy: 42.375,
        finishedWidth: 106.0,
        finishedLength: 90.0,
        widths: 6,
        cutLength: 125.0,
        totalCuts: 12,
        needed: 42.361111111111114,
      },
    },
    {
      title: 'Dining tablecloth',
      inputs: { project: 'rectTable', tableWidth: 40, tableLength: 72 },
      outputs: {
        cutWidth: 64.0,
        buy: 5.375,
        finishedWidth: 60.0,
        finishedLength: 92.0,
        widths: 2,
        cutLength: 96.0,
        totalCuts: 2,
        needed: 5.333333333333333,
      },
    },
    {
      title: 'Round tablecloth to the floor',
      inputs: { project: 'roundTable', diameter: 60, overhang: 29, fabricWidth: 118 },
      outputs: {
        cutWidth: 122.0,
        buy: 6.875,
        finishedWidth: 118.0,
        finishedLength: 118.0,
        widths: 2,
        cutLength: 122.0,
        totalCuts: 2,
        needed: 6.777777777777778,
      },
    },
    {
      title: 'Curtains in centimeters',
      inputs: { units: 'metric', rod: 200, drop: 230, fullness: 2.2 },
      outputs: {
        perCurtain: 2,
        actualFullness: 2.6,
        buy: 10.4,
        finishedWidth: 200.0,
        finishedLength: 230.0,
        widths: 4,
        cutLength: 260.0,
        totalCuts: 4,
        needed: 10.4,
      },
    },
    {
      title: 'Metric dining tablecloth',
      inputs: { units: 'metric', project: 'rectTable', tableWidth: 90, tableLength: 160 },
      outputs: {
        cutWidth: 150.0,
        buy: 4.4,
        finishedWidth: 140.0,
        finishedLength: 210.0,
        widths: 2,
        cutLength: 220.0,
        totalCuts: 2,
        needed: 4.4,
      },
    },
    {
      title: 'Metric round tablecloth',
      inputs: { units: 'metric', project: 'roundTable', diameter: 110 },
      outputs: {
        cutWidth: 170.0,
        buy: 3.4,
        finishedWidth: 160.0,
        finishedLength: 160.0,
        widths: 2,
        cutLength: 170.0,
        totalCuts: 2,
        needed: 3.4,
      },
    },
  ],
  refusals: [
    { inputs: { rod: 60 }, message: 'curtain length' },
    { inputs: { project: 'roundTable' }, message: 'diameter' },
  ],
});
