import { check, defineFormula, f } from 'formulast';
import { asked, g, need, textbook } from '../_shared/mechanics';

export default defineFormula({
  title: 'Simple machines',
  summary:
    'Finds the mechanical advantage and effort needed for a pulley system, wheel and axle, screw, ramp, or wedge.',
  about:
    'A simple machine trades distance for force. Its ideal mechanical advantage is how far the effort moves divided by how far the load moves. For pulleys, count the rope segments that hold up the moving block. For a screw, use the lead, which is the advance per turn and equals the pitch on a single-start thread. Efficiency accounts for friction, which is often large in screws. For a wedge, the load moves sideways by the wedge’s thickness.',
  tags: [
    'mechanical advantage',
    'simple machine',
    'pulley',
    'block and tackle',
    'wheel and axle',
    'screw jack',
    'ramp',
    'wedge',
    'how much force to lift',
  ],
  equation:
    'IMA = effort distance ÷ load distance\npulley: IMA = supporting segments\nwheel and axle: IMA = R wheel ÷ R axle\nscrew: IMA = 2π·r ÷ lead\nramp or wedge: IMA = length ÷ rise\neffort = load ÷ (IMA × efficiency)',
  sources: [textbook(1, '7-1-work', 'Work')],
  inputs: {
    machine: f.choice({
      label: 'Machine',
      default: 'pulley',
      options: {
        pulley: 'Pulley system',
        wheel: 'Wheel and axle',
        screw: 'Screw',
        ramp: 'Ramp',
        wedge: 'Wedge',
      },
    }),
    load: f.number({
      label: 'Load',
      unit: 'kg',
      min: 1e-6,
      max: 1e9,
      follows: {
        machine: {
          wedge: {
            label: 'Resistance as an equivalent mass',
            help: 'The mass whose weight equals the sideways resisting force.',
          },
        },
      },
    }),
    segments: f.integer({
      label: 'Rope segments holding the load',
      min: 1,
      max: 100,
      default: 4,
      when: { machine: 'pulley' },
      help: 'A single fixed pulley has 1; a single movable pulley has 2.',
    }),
    wheelRadius: asked('Wheel radius', 'cm', 1e-3, 1e5, { machine: 'wheel' }),
    axleRadius: asked('Axle radius', 'cm', 1e-3, 1e5, { machine: 'wheel' }),
    handle: asked(
      'Handle or lever radius',
      'cm',
      1e-3,
      1e5,
      { machine: 'screw' },
      'Distance from the screw’s axis to where you push.',
    ),
    lead: asked('Lead (advance per turn)', 'mm', 1e-3, 1e4, { machine: 'screw' }),
    length: f.optional(
      f.number({
        label: 'Length along the slope',
        unit: 'm',
        min: 1e-3,
        max: 1e5,
        when: { machine: ['ramp', 'wedge'] },
        follows: { machine: { wedge: { label: 'Length of the wedge' } } },
      }),
    ),
    rise: f.optional(
      f.number({
        label: 'Rise',
        unit: 'm',
        min: 1e-3,
        max: 1e5,
        when: { machine: ['ramp', 'wedge'] },
        follows: { machine: { wedge: { label: 'Thickness of the wedge' } } },
      }),
    ),
    lift: f.number({
      label: 'Distance to move the load',
      unit: 'm',
      min: 0,
      max: 1e5,
      default: 1,
      when: { machine: ['pulley', 'wheel', 'screw'] },
    }),
    climb: f.optional(
      f.number({
        label: 'Vertical distance to raise the load',
        unit: 'm',
        min: 0,
        max: 1e5,
        advanced: true,
        when: { machine: ['ramp', 'wedge'] },
        help: 'Leave blank for one trip up the whole ramp.',
        follows: {
          machine: {
            wedge: {
              label: 'Sideways distance to move the load',
              help: 'Leave blank to drive the whole wedge in.',
            },
          },
        },
      }),
    ),
    efficiency: f.percent({
      label: 'Efficiency',
      min: 1,
      max: 100,
      default: 100,
      help: '100% ignores friction.',
    }),
    gravity: g(),
  },
  outputs: {
    effort: f.number({ label: 'Effort needed', unit: 'N' }),
    ideal: f.number({ label: 'Ideal mechanical advantage', unit: '×' }),
    actual: f.number({ label: 'Actual mechanical advantage', unit: '×' }),
    travel: f.number({ label: 'Distance the effort moves', unit: 'm' }),
    turns: f.optional(f.number({ label: 'Turns needed' })),
    weight: f.number({ label: 'Load as a force', unit: 'N' }),
    workOut: f.number({ label: 'Work done on the load', unit: 'J' }),
    workIn: f.number({ label: 'Work put in', unit: 'J' }),
  },
  compute: (i) => {
    let ideal: number;
    let perTurn: number | null = null;
    let lift = i.lift;
    if (i.machine === 'pulley') ideal = i.segments;
    else if (i.machine === 'wheel') {
      const R = need(i.wheelRadius, 'wheelRadius', 'the wheel radius');
      const r = need(i.axleRadius, 'axleRadius', 'the axle radius');
      ideal = R / r;
      perTurn = (2 * Math.PI * r) / 100;
    } else if (i.machine === 'screw') {
      const r = need(i.handle, 'handle', 'the handle radius') * 10;
      const lead = need(i.lead, 'lead', 'the lead');
      ideal = (2 * Math.PI * r) / lead;
      perTurn = lead / 1000;
    } else {
      const L = need(i.length, 'length', 'the length');
      const h = need(i.rise, 'rise', i.machine === 'ramp' ? 'the rise' : 'the thickness');
      check(i.machine === 'wedge' || h <= L, 'The rise can’t be longer than the ramp.', 'rise');
      ideal = L / h;
      lift = i.climb ?? h;
    }
    const weight = i.load * i.gravity;
    const actual = (ideal * i.efficiency) / 100;
    const workOut = weight * lift;
    return {
      effort: weight / actual,
      ideal,
      actual,
      travel: lift * ideal,
      turns: perTurn === null ? null : lift / perTurn,
      weight,
      workOut,
      workIn: workOut / (i.efficiency / 100),
    };
  },
  examples: [
    {
      title: 'Four-part block and tackle',
      inputs: { load: 200, segments: 4, lift: 2, efficiency: 85 },
      outputs: { ideal: 4, actual: 3.4, effort: 576.861765, travel: 8 },
    },
    {
      title: 'Well winch',
      inputs: { machine: 'wheel', load: 20, wheelRadius: 30, axleRadius: 6, lift: 3 },
      outputs: { ideal: 5, turns: 7.95774715 },
    },
    {
      title: 'Screw jack',
      inputs: { machine: 'screw', load: 1000, handle: 25, lead: 5, lift: 0.1, efficiency: 30 },
      outputs: { ideal: 314.159265, turns: 20, effort: 104.051788 },
    },
    {
      title: 'Loading ramp',
      inputs: { machine: 'ramp', load: 100, length: 6, rise: 0.5 },
      outputs: { ideal: 12, travel: 6, workOut: 490.3325 },
    },
    {
      title: 'Splitting wedge',
      inputs: { machine: 'wedge', load: 300, length: 0.2, rise: 0.04 },
      outputs: { ideal: 5, travel: 0.2 },
    },
  ],
  refusals: [
    { inputs: { machine: 'ramp', load: 10, length: 1, rise: 2 }, message: 'longer than the ramp' },
  ],
});
