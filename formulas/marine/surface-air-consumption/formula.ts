import { check, defineFormula, f } from 'formulast';
import {
  ata,
  cylinderIn,
  DIVING,
  depthUnit,
  diveUnits,
  NOAA,
  perPressure,
  pressureUnit,
  volumeUnit,
} from '../_shared/dive';
import { need, us } from '../_shared/sea';

const measure = { find: 'rate' };
const plan = { find: 'time' };
const rate = { unit: 'bar/min', follows: us('psi/min') };

export default defineFormula({
  title: 'Surface air consumption',
  summary:
    'Works out a diver’s breathing rate from a logged dive, or how long a cylinder lasts at depth.',
  about:
    'Surface air consumption (SAC) is the pressure you would use per minute at the surface, and it belongs to one cylinder size. Respiratory minute volume (RMV) turns that into a volume, so it carries over to any cylinder. Measure over a steady stretch at one depth. Gas use rises with cold, current, and effort, and the time available ignores no-decompression limits. Depth converts at 10 m or 33 ft of seawater per atmosphere.',
  tags: [
    'sac rate',
    'rmv',
    'scuba air consumption',
    'gas consumption',
    'how long will my tank last',
    'cylinder duration',
    'scuba diving',
  ],
  equation:
    'ata = 1 + depth ÷ 10 m (or 33 ft)\nSAC = pressure used ÷ time ÷ ata\nk = cylinder volume, or rated ft³ ÷ rated psi\nRMV = SAC × k\ntime available = (start − reserve) × k ÷ (RMV × ata)',
  sources: [NOAA],
  caution: DIVING,
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'rate',
      options: { rate: 'My breathing rate', time: 'How long gas lasts' },
    }),
    units: diveUnits(),
    ...cylinderIn(),
    depth: f.number({ label: 'Average depth', ...depthUnit, min: 0, max: 300 }),
    start: f.number({
      label: 'Starting pressure',
      ...pressureUnit,
      ...pressureUnit,
      min: 1,
      max: 5000,
    }),
    end: f.optional(
      f.number({
        label: 'Ending pressure',
        ...pressureUnit,
        ...pressureUnit,
        min: 0,
        max: 5000,
        when: measure,
      }),
    ),
    minutes: f.optional(
      f.number({ label: 'Time at that depth', unit: 'min', min: 1, max: 600, when: measure }),
    ),
    rmv: f.optional(
      f.number({
        label: 'Your RMV',
        unit: 'L/min',
        min: 3,
        max: 150,
        when: plan,
        follows: us('ft³/min', { min: 0.1, max: 5 }),
      }),
    ),
    reserve: f.number({
      label: 'Reserve pressure',
      unit: 'bar',
      min: 0,
      max: 300,
      default: 50,
      when: plan,
      follows: us('psi', { max: 4000, default: 500 }),
    }),
  },
  outputs: {
    rmvFound: f.optional(
      f.number({
        label: 'Respiratory minute volume',
        unit: 'L/min',
        decimals: 1,
        follows: us('ft³/min', { decimals: 2 }),
      }),
    ),
    lasts: f.optional(f.number({ label: 'Time until reserve', unit: 'min', decimals: 0 })),
    sac: f.number({ label: 'SAC for this cylinder', ...rate, decimals: 2 }),
    atDepth: f.number({
      label: 'Consumption at depth',
      unit: 'L/min',
      decimals: 1,
      follows: us('ft³/min', { decimals: 2 }),
    }),
    dropAtDepth: f.number({ label: 'Pressure drop at depth', ...rate, decimals: 1 }),
    gas: f.number({
      label: 'Gas used',
      ...volumeUnit,
      decimals: 1,
      help: 'When finding how long gas lasts, this is the gas available above the reserve.',
    }),
    ambient: f.number({ label: 'Ambient pressure', unit: 'ata', decimals: 2 }),
  },
  compute: (i) => {
    const k = perPressure(i);
    const ambient = ata(i.depth, i.units);
    let rmv: number;
    let used: number;
    if (i.find === 'rate') {
      used = i.start - need(i.end, 'end', 'the ending pressure');
      check(used > 0, 'The ending pressure must be below the starting pressure.', 'end');
      rmv = (used * k) / need(i.minutes, 'minutes', 'the time') / ambient;
    } else {
      rmv = need(i.rmv, 'rmv', 'your RMV');
      used = i.start - i.reserve;
      check(used > 0, 'The starting pressure must be above the reserve.', 'reserve');
    }
    return {
      rmvFound: i.find === 'rate' ? rmv : null,
      lasts: i.find === 'time' ? (used * k) / (rmv * ambient) : null,
      sac: rmv / k,
      atDepth: rmv * ambient,
      dropAtDepth: (rmv / k) * ambient,
      gas: used * k,
      ambient,
    };
  },
  examples: [
    {
      title: 'Reef dive on a 12 L cylinder',
      inputs: { depth: 15, start: 200, end: 120, minutes: 24 },
      outputs: { rmvFound: 16, sac: 1.3333333, atDepth: 40, gas: 960, ambient: 2.5 },
    },
    {
      title: 'Aluminum 80 in feet and psi',
      inputs: {
        units: 'us',
        cylinder: 77.4,
        rated: 3000,
        depth: 66,
        start: 3000,
        end: 1500,
        minutes: 25,
      },
      outputs: { sac: 20, rmvFound: 0.516, gas: 38.7 },
    },
    {
      title: 'Planning a 20 m dive',
      inputs: { find: 'time', depth: 20, start: 200, rmv: 18 },
      outputs: { lasts: 33.333333, sac: 1.5, gas: 1800 },
    },
    {
      title: 'Planning on a steel 100',
      inputs: {
        find: 'time',
        units: 'us',
        cylinder: 100,
        rated: 3442,
        depth: 99,
        start: 3442,
        rmv: 0.75,
        reserve: 700,
      },
      outputs: { lasts: 26.55432888, sac: 25.815 },
    },
  ],
  refusals: [
    { inputs: { depth: 10, start: 100, end: 150, minutes: 10 }, message: 'ending pressure' },
  ],
});
