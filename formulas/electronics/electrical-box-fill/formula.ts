import { check, defineFormula, f } from 'formulast';
import { INSTALL_CAUTION } from '../_shared/circuits';

const PRESET = { awg14: 2, awg12: 2.25, awg10: 2.5 };

export default defineFormula({
  title: 'Electrical box fill',
  summary:
    'Adds up the volume an electrical box needs for its conductors, devices, clamps, and grounds.',
  about:
    'Follows the counting rules of NEC 314.16(B). Each conductor entering the box counts once, including one that passes straight through; an unbroken loop of 12 in or more counts twice. Pigtails that stay inside the box don’t count. Internal clamps count once in total, each switch or receptacle yoke counts twice, and up to four grounds count once together, with a quarter more for each extra ground. Presets cover 14, 12, and 10 AWG; enter the allowance yourself for other sizes. One allowance is used throughout, so with mixed sizes choose the largest for a cautious result. Terminal blocks and devices wider than one gang need extra allowances.',
  tags: [
    'box fill',
    'junction box',
    'electrical box',
    'outlet box',
    'nec 314.16',
    'cubic inches',
    'wiring',
    'how many wires in a box',
  ],
  equation:
    'allowances = conductors + 2 × loops + clamps + fittings + 2 × devices + grounds\ngrounds = 1 for up to four, + 0.25 for each beyond four\nvolume = allowances × volume per conductor',
  sources: [{ title: 'NFPA 70 (NEC) 314.16(B), Box fill calculations (2020 and later editions)' }],
  caution: INSTALL_CAUTION,
  inputs: {
    conductors: f.integer({
      label: 'Insulated conductors',
      min: 0,
      max: 200,
      help: 'Hots and neutrals that enter the box. Leave out grounds and pigtails.',
    }),
    wire: f.choice({
      label: 'Wire size',
      default: 'awg12',
      options: { awg14: '14 AWG', awg12: '12 AWG', awg10: '10 AWG', other: 'Other size' },
    }),
    allowance: f.optional(
      f.number({
        label: 'Volume per conductor',
        unit: 'in³',
        min: 0.5,
        max: 20,
        step: 0.25,
        when: { wire: 'other' },
        help: 'From NEC Table 314.16(B). For example, 8 AWG takes 3.00 in³.',
      }),
    ),
    devices: f.integer({
      label: 'Switches and receptacles',
      min: 0,
      max: 20,
      default: 0,
      help: 'Count yokes: a duplex receptacle is one.',
    }),
    grounds: f.integer({ label: 'Grounding conductors', min: 0, max: 100, default: 0 }),
    clamps: f.boolean({
      label: 'Internal cable clamps',
      default: false,
      help: 'Connectors outside the box don’t count.',
    }),
    box: f.optional(
      f.number({
        label: 'Box volume',
        unit: 'in³',
        min: 1,
        max: 1000,
        help: 'Optional. Marked inside most boxes; include any extension ring.',
      }),
    ),
    fittings: f.integer({
      label: 'Types of support fitting',
      min: 0,
      max: 2,
      default: 0,
      advanced: true,
      help: 'One for fixture studs and one for hickeys.',
    }),
    loops: f.integer({
      label: 'Long unbroken loops',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
      help: 'Unspliced loops of 12 in or more. Don’t count them above as well.',
    }),
  },
  outputs: {
    volume: f.number({ label: 'Volume required', unit: 'in³', decimals: 2 }),
    verdict: f.optional(f.text({ label: 'Result' })),
    used: f.optional(f.percent({ label: 'Share of box used', decimals: 1 })),
    spare: f.optional(
      f.number({
        label: 'Volume to spare',
        unit: 'in³',
        decimals: 2,
        help: 'Negative when the box is too small.',
      }),
    ),
    more: f.optional(f.integer({ label: 'More conductors that fit' })),
    allowances: f.number({ label: 'Total allowances', decimals: 2 }),
    metric: f.number({ label: 'Volume required in cm³', unit: 'cm³', decimals: 0 }),
    breakdown: f.table({
      label: 'Breakdown',
      columns: {
        item: f.text({ label: 'Item' }),
        count: f.number({ label: 'Allowances', decimals: 2 }),
        space: f.number({ label: 'Volume', unit: 'in³', decimals: 2 }),
      },
    }),
  },
  compute: (x) => {
    const each = x.wire === 'other' ? x.allowance : PRESET[x.wire];
    check(each !== null, 'Enter the volume allowed per conductor for this wire size.', 'allowance');
    const items: [string, number][] = [
      ['Conductors', x.conductors],
      ['Long loops', 2 * x.loops],
      ['Clamps', x.clamps ? 1 : 0],
      ['Support fittings', x.fittings],
      ['Devices', 2 * x.devices],
      ['Grounds', x.grounds === 0 ? 0 : 1 + 0.25 * Math.max(0, x.grounds - 4)],
    ];
    const kept = items.filter(([, n]) => n > 0);
    const allowances = kept.reduce((t, [, n]) => t + n, 0);
    const volume = allowances * each;
    const spare = x.box === null ? null : x.box - volume;
    return {
      volume,
      verdict:
        spare === null
          ? null
          : spare >= -1e-9
            ? 'Enough volume for the items counted'
            : 'The box is too small for the items counted',
      used: x.box === null ? null : (100 * volume) / x.box,
      spare,
      more: spare === null ? null : Math.max(0, Math.floor(spare / each + 1e-9)),
      allowances,
      metric: volume * 16.387064,
      breakdown: kept.map(([item, count]) => ({ item, count, space: count * each })),
    };
  },
  examples: [
    {
      title: 'Receptacle fed through',
      inputs: { conductors: 4, devices: 1, grounds: 2, clamps: true, box: 20.3 },
      outputs: { volume: 18, allowances: 8, spare: 2.3, more: 1 },
    },
    {
      title: 'Two-gang switch box, 14 AWG',
      inputs: { conductors: 6, wire: 'awg14', devices: 2, grounds: 3, box: 20 },
      outputs: { volume: 22, spare: -2, used: 110, more: 0 },
    },
    {
      title: 'Junction box with six grounds',
      inputs: { conductors: 12, grounds: 6, clamps: true },
      outputs: { allowances: 14.5, volume: 32.625, verdict: null },
    },
    {
      title: 'Ceiling box with a stud',
      inputs: { conductors: 2, wire: 'awg10', grounds: 1, fittings: 1, loops: 1 },
      outputs: { allowances: 6, volume: 15 },
    },
    {
      title: '8 AWG splice',
      inputs: { conductors: 6, wire: 'other', allowance: 3, grounds: 2 },
      outputs: { volume: 21 },
    },
  ],
  refusals: [{ inputs: { conductors: 4, wire: 'other' }, message: 'volume allowed' }],
});
