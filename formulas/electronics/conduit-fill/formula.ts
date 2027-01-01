import { check, defineFormula, f, sum } from 'formulast';
import { INSTALL_CAUTION, MM_PER_IN } from '../_shared/circuits';

// Approximate outside diameter in inches of Southwire stranded THHN/THWN-2.
const WIRE: [string, string, number][] = [
  ['awg14', '14 AWG', 0.109],
  ['awg12', '12 AWG', 0.128],
  ['awg10', '10 AWG', 0.161],
  ['awg8', '8 AWG', 0.213],
  ['awg6', '6 AWG', 0.249],
  ['awg4', '4 AWG', 0.318],
  ['awg3', '3 AWG', 0.346],
  ['awg2', '2 AWG', 0.378],
  ['awg1', '1 AWG', 0.435],
  ['awg1_0', '1/0 AWG', 0.474],
  ['awg2_0', '2/0 AWG', 0.518],
  ['awg3_0', '3/0 AWG', 0.568],
  ['awg4_0', '4/0 AWG', 0.624],
  ['kcmil250', '250 kcmil', 0.694],
  ['kcmil300', '300 kcmil', 0.747],
  ['kcmil350', '350 kcmil', 0.797],
  ['kcmil400', '400 kcmil', 0.842],
  ['kcmil500', '500 kcmil', 0.926],
  ['kcmil600', '600 kcmil', 1.024],
  ['kcmil750', '750 kcmil', 1.126],
  ['kcmil1000', '1000 kcmil', 1.275],
];
const DIAMETER: Record<string, number> = Object.fromEntries(WIRE.map(([k, , d]) => [k, d]));

const TRADE: [string, string][] = [
  ['t0_5', '1/2 in'],
  ['t0_75', '3/4 in'],
  ['t1', '1 in'],
  ['t1_25', '1-1/4 in'],
  ['t1_5', '1-1/2 in'],
  ['t2', '2 in'],
  ['t2_5', '2-1/2 in'],
  ['t3', '3 in'],
  ['t3_5', '3-1/2 in'],
  ['t4', '4 in'],
  ['t5', '5 in'],
  ['t6', '6 in'],
];
// Inside diameters in inches: Wheatland steel EMT, and Cantex PVC minimums.
const BORE: Record<string, number[]> = {
  emt: [0.622, 0.824, 1.049, 1.38, 1.61, 2.067, 2.731, 3.356, 3.834, 4.334],
  pvc40: [0.578, 0.78, 1.004, 1.335, 1.564, 2.021, 2.414, 3.008, 3.486, 3.961, 4.975, 5.986],
  // The 3-1/2 in entry on the Cantex sheet repeats the Schedule 40 figure, so it is left out.
  pvc80: [0.502, 0.698, 0.91, 1.227, 1.446, 1.881, 2.25, 2.82, 0, 3.737, 4.713, 5.646],
};

const circle = (d: number) => (Math.PI / 4) * d * d;
// Brings every listed area up to at least the NEC Chapter 9 Table 5 value for THHN.
const GENERIC_ALLOWANCE = 1.06;
const mm = { units: { mm: { unit: 'mm' } } };
const mm2 = { units: { mm: { unit: 'mm²' } } };

export default defineFormula({
  title: 'Conduit fill',
  summary: 'Works out how full a conduit is with a mix of wires and the smallest size that fits.',
  about:
    'Fill is the combined cross-section of the wires, insulation included, as a share of the space inside the conduit. Count grounding wires too, and count a multiconductor cable as one wire of its outside diameter. Generic THHN starts from Southwire’s stranded diameters and adds 6% to each area, which puts it at or a little above the NEC’s table values. Choose the Southwire option only for that product and only where actual dimensions are accepted. Listed conduits use Wheatland EMT and Cantex’s minimum PVC bores. For other wire, or to match the code table, enter the diameter. The default limits of 53%, 31%, and 40% are the NEC’s. Many current-carrying wires in one conduit also need derating, which this doesn’t check.',
  tags: [
    'conduit fill',
    'conduit size',
    'raceway',
    'emt',
    'pvc conduit',
    'thhn',
    'wiring',
    'jam ratio',
    'how many wires fit in conduit',
  ],
  equation:
    'wire area = Σ n × π d² ÷ 4 (× 1.06 for generic THHN)\nfill = wire area ÷ (π D² ÷ 4)\nsmallest bore = √(4 × wire area ÷ (π × limit))\njam ratio = D ÷ d (three equal wires)',
  sources: [
    {
      title: 'Southwire, SIMpull THHN/THWN-2 specification sheet 195',
      url: 'https://www.southwire.com/medias/sys_master/root/h7a/ha9/8890325565470/Southwire-SIMpull-T90-THHN-THWN-CU-195-17-07-Rev-5.00.pdf',
    },
    {
      title: 'Wheatland Tube, Steel EMT submittal sheet',
      url: 'https://www.wheatland.com/wp-content/uploads/2019/03/10-and-20-Steel-EMT-Submittal-Sheet.pdf',
    },
    {
      title: 'Cantex, Schedule 40 and 80 PVC conduit sell sheet',
      url: 'https://pvcelectrical.cantexinc.com/CANTEX_Sell_Sheets/CANTEX-Schedule-40-and-80-Conduit-Sell-Sheet.pdf',
    },
    { title: 'NFPA 70 (NEC), Chapter 9, Table 1 and notes' },
  ],
  caution: INSTALL_CAUTION,
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'in',
      options: { in: 'Inches', mm: 'Millimeters' },
    }),
    wires: f.table({
      label: 'Wires',
      min: 1,
      max: 30,
      columns: {
        wire: f.choice({
          label: 'Wire (THHN)',
          default: 'custom',
          options: {
            ...Object.fromEntries(WIRE.map(([k, n]) => [k, n])),
            custom: 'Other (enter diameter)',
          } as Record<string, string>,
        }),
        count: f.integer({ label: 'Count', min: 1, max: 500, default: 1 }),
        diameter: f.optional(
          f.number({
            label: 'Outside diameter',
            unit: 'in',
            min: 0.02,
            max: 200,
            follows: mm,
            help: 'For other wire. Replaces the listed diameter when given.',
          }),
        ),
      },
    }),
    sizing: f.choice({
      label: 'Listed wire sizes',
      default: 'generic',
      options: {
        generic: 'Generic THHN (conservative)',
        southwire: 'Southwire SIMpull THHN, actual size',
      },
      help: 'Applies to listed wires only. Diameters you enter are used as given.',
    }),
    conduit: f.choice({
      label: 'Conduit type',
      default: 'emt',
      options: {
        emt: 'Steel EMT',
        pvc40: 'PVC Schedule 40',
        pvc80: 'PVC Schedule 80',
        custom: 'Other (enter inside diameter)',
      },
    }),
    trade: f.choice({
      label: 'Conduit size',
      default: 'auto',
      when: { conduit: ['emt', 'pvc40', 'pvc80'] },
      options: { auto: 'Smallest that fits', ...Object.fromEntries(TRADE) } as Record<
        string,
        string
      >,
    }),
    bore: f.optional(
      f.number({
        label: 'Conduit inside diameter',
        unit: 'in',
        min: 0.1,
        max: 1000,
        follows: mm,
        when: { conduit: 'custom' },
      }),
    ),
    limitOne: f.percent({
      label: 'Limit for one wire',
      min: 1,
      max: 100,
      default: 53,
      advanced: true,
    }),
    limitTwo: f.percent({
      label: 'Limit for two wires',
      min: 1,
      max: 100,
      default: 31,
      advanced: true,
    }),
    limitMany: f.percent({
      label: 'Limit for three or more',
      min: 1,
      max: 100,
      default: 40,
      advanced: true,
      help: 'The NEC allows 60% in nipples up to 24 in long.',
    }),
  },
  outputs: {
    fill: f.percent({ label: 'Conduit fill', decimals: 1 }),
    verdict: f.text({ label: 'Result' }),
    checked: f.text({ label: 'Conduit checked' }),
    smallest: f.optional(f.text({ label: 'Smallest size within the limit' })),
    limit: f.percent({ label: 'Fill limit' }),
    count: f.integer({ label: 'Wires' }),
    used: f.number({ label: 'Area taken by wires', unit: 'in²', follows: mm2 }),
    spare: f.number({
      label: 'Area left under the limit',
      unit: 'in²',
      follows: mm2,
      help: 'Negative when over the limit.',
    }),
    minBore: f.number({ label: 'Smallest inside diameter', unit: 'in', follows: mm }),
    most: f.optional(f.integer({ label: 'Most wires of this size that fit' })),
    jam: f.optional(f.text({ label: 'Jamming' })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (x) => {
    const k = x.units === 'mm' ? MM_PER_IN : 1; // output units per inch
    const ds = x.wires.map((w) => {
      if (w.diameter !== null) return w.diameter;
      check(w.wire !== 'custom', 'Enter an outside diameter for each “Other” wire.', 'wires');
      return DIAMETER[w.wire] * k;
    });
    const count = sum(x.wires.map((w) => w.count));
    const listed = x.wires.some((w) => w.diameter === null);
    const areas = x.wires.map(
      (w, i) =>
        circle(ds[i]) * (w.diameter === null && x.sizing === 'generic' ? GENERIC_ALLOWANCE : 1),
    );
    const used = sum(x.wires.map((w, i) => w.count * areas[i]));
    const limit = count === 1 ? x.limitOne : count === 2 ? x.limitTwo : x.limitMany;
    const fillOf = (d: number) => (100 * used) / circle(d);
    const fits = (d: number) => fillOf(d) <= limit + 1e-9;

    let bore: number;
    let checked: string;
    let smallest: string | null = null;
    if (x.conduit === 'custom') {
      check(x.bore !== null, 'Enter the inside diameter of the conduit.', 'bore');
      bore = x.bore;
      checked = `${bore} ${x.units} inside diameter`;
    } else {
      const sizes = BORE[x.conduit]
        .map((d, i) => ({ key: TRADE[i][0], name: TRADE[i][1], d: d * k }))
        .filter((s) => s.d > 0);
      const best = sizes.find((s) => fits(s.d));
      smallest = best ? best.name : `Larger than ${sizes[sizes.length - 1].name}`;
      const pick =
        x.trade === 'auto'
          ? (best ?? sizes[sizes.length - 1])
          : sizes.find((s) => s.key === x.trade);
      check(pick, 'That size isn’t listed for this conduit type. Choose another.', 'trade');
      bore = pick.d;
      checked = pick.name;
    }

    const fill = fillOf(bore);
    const same = areas.every((a) => a === areas[0]);
    let most: number | null = null;
    if (same) {
      const one = (100 * areas[0]) / circle(bore);
      const many = Math.floor(x.limitMany / one + 1e-9);
      most = many >= 3 ? many : 2 * one <= x.limitTwo ? 2 : one <= x.limitOne ? 1 : 0;
    }
    const ratio = bore / ds[0];
    return {
      fill,
      verdict: fits(bore) ? `Within the ${limit}% limit` : `Over the ${limit}% limit`,
      checked,
      smallest,
      limit,
      count,
      used,
      spare: (circle(bore) * limit) / 100 - used,
      minBore: Math.sqrt((4 * used) / ((Math.PI * limit) / 100)),
      most,
      jam:
        same && count === 3 && ratio >= 2.8 && ratio <= 3.2
          ? 'Three wires this size can jam side by side in a bend. Consider the next size up.'
          : null,
      note: !listed
        ? null
        : x.sizing === 'generic'
          ? 'Conservative estimate. Generic THHN areas include a 6% allowance.'
          : 'Uses one product’s actual size, which can allow more wires than the NEC tables. Confirm that actual dimensions are accepted.',
    };
  },
  examples: [
    {
      title: 'Six 12 AWG wires in EMT',
      inputs: { wires: [{ wire: 'awg12', count: 6 }] },
      outputs: { fill: 26.9337166, checked: '1/2 in', used: 0.0818402479, most: 8 },
    },
    {
      title: 'Feeder with a smaller ground',
      inputs: {
        wires: [
          { wire: 'awg6', count: 3 },
          { wire: 'awg10', count: 1 },
        ],
        conduit: 'pvc40',
        trade: 't0_75',
      },
      outputs: { fill: 36.9229849, used: 0.1764314036, smallest: '3/4 in', most: null },
    },
    {
      title: 'Two large wires',
      inputs: { wires: [{ wire: 'awg1_0', count: 2 }] },
      outputs: { fill: 25.0111909, limit: 31, checked: '1-1/4 in' },
    },
    {
      title: 'Thirteen 14 AWG wires in 1/2 in EMT',
      inputs: { wires: [{ wire: 'awg14', count: 13 }], trade: 't0_5' },
      outputs: { fill: 42.3176404, verdict: 'Over the 40% limit', smallest: '3/4 in', most: 12 },
    },
    {
      title: 'Mixed 6 and 10 AWG',
      inputs: {
        wires: [
          { wire: 'awg6', count: 2 },
          { wire: 'awg10', count: 1 },
        ],
      },
      outputs: { fill: 23.4055961, checked: '3/4 in' },
    },
    {
      title: 'Six 12 AWG wires at actual size',
      inputs: { wires: [{ wire: 'awg12', count: 6 }], sizing: 'southwire' },
      outputs: { fill: 25.4091666, checked: '1/2 in', used: 0.0772077811, most: 9 },
    },
    {
      title: 'Three 12 mm cables in a 32 mm duct',
      inputs: {
        wires: [{ wire: 'custom', count: 3, diameter: 12 }],
        conduit: 'custom',
        bore: 32,
        units: 'mm',
      },
      outputs: { fill: 42.1875, verdict: 'Over the 40% limit', smallest: null },
    },
  ],
  refusals: [
    { inputs: { wires: [{ wire: 'custom', count: 2 }] }, message: 'outside diameter' },
    { inputs: { wires: [{ wire: 'awg12' }], conduit: 'custom' }, message: 'inside diameter' },
  ],
});
