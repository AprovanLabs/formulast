import { defineFormula, f } from 'formulast';
import { FOOT, HP_KW, LB, MPH_PER_KT, metric, need, SPONBERG, unitsIn } from '../_shared/sea';

const planing = { hull: 'planing' };
const C = { average: 150, fast: 190, race: 210, hydroplane: 220, catamaran: 230, custom: 0 };

export default defineFormula({
  title: 'Hull speed',
  summary:
    'Estimates the hull speed of a displacement boat, or the top speed of a planing boat from power and weight.',
  about:
    'A displacement hull meets sharply rising resistance when its bow wave grows as long as the waterline, near 1.34 × √LWL knots with LWL in feet. Long, narrow, or light hulls can exceed it. Planing boats ride above that barrier, and Crouch’s formula estimates their speed from shaft power and loaded weight using the constants in Dave Gerr’s Propeller Handbook. It holds only for boats that truly plane. For a closer estimate, work C back from a similar boat whose speed you know.',
  tags: [
    'boat speed',
    'crouch formula',
    'planing speed',
    'speed length ratio',
    'displacement hull',
    'how fast will my boat go',
    'froude number',
  ],
  equation:
    'hull speed (kt) = 1.34 × √LWL (ft)\nplaning speed (kt) = C × √(shaft hp ÷ weight in lb)\npower (hp) = weight × (speed ÷ C)²\nFroude number = v ÷ √(g × LWL)',
  sources: [SPONBERG, { title: 'Dave Gerr, The Propeller Handbook (1989)' }],
  inputs: {
    hull: f.choice({
      label: 'Hull',
      default: 'displacement',
      options: { displacement: 'Displacement', planing: 'Planing' },
    }),
    units: unitsIn('us'),
    lwl: f.optional(
      f.number({
        label: 'Waterline length',
        help: 'Required for displacement hulls. Optional for planing hulls.',
        unit: 'ft',
        min: 3,
        max: 1500,
        follows: metric('m'),
      }),
    ),
    weight: f.optional(
      f.number({
        label: 'Loaded weight',
        help: 'Include engines, fuel, crew, and gear.',
        unit: 'lb',
        min: 50,
        max: 2e6,
        when: planing,
        follows: metric('kg'),
      }),
    ),
    power: f.optional(
      f.number({
        label: 'Shaft power',
        help: 'Total power reaching the propellers, a few percent below the rated engine power.',
        unit: 'hp',
        min: 1,
        max: 50000,
        when: planing,
        follows: metric('kW'),
      }),
    ),
    type: f.choice({
      label: 'Type of planing boat',
      default: 'average',
      when: planing,
      options: {
        average: 'Average runabout or cruiser (150)',
        fast: 'High-speed runabout or light cruiser (190)',
        race: 'Race boat (210)',
        hydroplane: 'Hydroplane (220)',
        catamaran: 'Racing catamaran or sea sled (230)',
        custom: 'My own constant',
      },
    }),
    constant: f.optional(
      f.number({
        label: 'Crouch constant C',
        min: 50,
        max: 300,
        when: { hull: 'planing', type: 'custom' },
      }),
    ),
    target: f.optional(
      f.number({ label: 'Target speed', unit: 'kt', min: 5, max: 200, when: planing }),
    ),
  },
  outputs: {
    speed: f.number({
      label: 'Hull speed',
      unit: 'kt',
      decimals: 1,
      follows: { hull: { planing: { label: 'Estimated top speed' } } },
    }),
    kmh: f.number({ label: 'In kilometers per hour', unit: 'km/h', decimals: 1 }),
    mph: f.number({ label: 'In miles per hour', unit: 'mph', decimals: 1 }),
    loading: f.optional(
      f.number({
        label: 'Weight per unit of power',
        unit: 'lb/hp',
        decimals: 1,
        follows: metric('kg/kW'),
      }),
    ),
    ratio: f.optional(
      f.number({
        label: 'Speed-length ratio',
        decimals: 2,
        help: 'Knots ÷ √LWL in feet. Planing starts around 2.5 to 3.',
      }),
    ),
    froude: f.optional(f.number({ label: 'Froude number', decimals: 2 })),
    needed: f.optional(
      f.number({
        label: 'Shaft power for the target speed',
        unit: 'hp',
        decimals: 0,
        follows: metric('kW'),
      }),
    ),
  },
  compute: (i) => {
    const m = i.units === 'metric';
    const ft = i.lwl === null ? null : m ? i.lwl / FOOT : i.lwl;
    let speed: number;
    let loading: number | null = null;
    let needed: number | null = null;
    if (i.hull === 'displacement') {
      need(i.lwl, 'lwl', 'the waterline length');
      speed = 1.34 * Math.sqrt(ft!);
    } else {
      const w = need(i.weight, 'weight', 'the loaded weight');
      const p = need(i.power, 'power', 'the shaft power');
      const c =
        i.type === 'custom' ? need(i.constant, 'constant', 'the Crouch constant') : C[i.type];
      const lb = m ? w / LB : w;
      const hp = m ? p / HP_KW : p;
      speed = c * Math.sqrt(hp / lb);
      loading = w / p;
      if (i.target !== null) needed = lb * (i.target / c) ** 2 * (m ? HP_KW : 1);
    }
    return {
      speed,
      kmh: speed * 1.852,
      mph: speed * MPH_PER_KT,
      loading,
      ratio: ft === null ? null : speed / Math.sqrt(ft),
      froude: ft === null ? null : (speed * 1852) / 3600 / Math.sqrt(9.80665 * ft * FOOT),
      needed,
    };
  },
  examples: [
    {
      title: '30 ft waterline',
      inputs: { lwl: 30 },
      outputs: { speed: 7.339482271, kmh: 13.59272117, ratio: 1.34 },
    },
    {
      title: 'Sponberg’s 48.75 ft example',
      inputs: { lwl: 48.75 },
      outputs: { speed: 9.36 },
      tolerance: 0.005,
    },
    {
      title: '10 m waterline',
      inputs: { units: 'metric', lwl: 10 },
      outputs: { speed: 7.675334596, froude: 0.3987268308 },
    },
    {
      title: '5,000 lb runabout with 200 hp',
      inputs: { hull: 'planing', weight: 5000, power: 200, lwl: 20, target: 36 },
      outputs: { speed: 30, loading: 25, needed: 288, ratio: 6.708203932 },
    },
    {
      title: 'High-speed runabout in metric',
      inputs: { hull: 'planing', units: 'metric', weight: 1500, power: 150, type: 'fast' },
      outputs: { speed: 46.86023229, loading: 10 },
    },
    {
      title: 'Own constant from a sister boat',
      inputs: { hull: 'planing', weight: 2000, power: 80, type: 'custom', constant: 175 },
      outputs: { speed: 35 },
    },
  ],
  refusals: [{ inputs: {}, message: 'waterline' }],
});
