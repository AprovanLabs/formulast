import { defineFormula, f, radians } from 'formulast';
import { asked, clean, need, textbook } from '../_shared/mechanics';

const torque = { mode: 'torque' };
const lever = { mode: ['effort', 'balance'] };

export default defineFormula({
  title: 'Lever and torque',
  summary:
    'Finds the torque from a force on an arm, the effort a lever needs, or where two loads balance.',
  about:
    'Torque is the turning effect of a force: the force times its distance from the pivot times the sine of the angle between them. A lever balances when the torques on either side match. Distances are measured from the pivot, so the same rule covers seesaws, wheelbarrows, and crowbars. The lever itself is treated as rigid and weightless, with forces at right angles to it.',
  tags: [
    'torque',
    'lever',
    'moment of force',
    'fulcrum',
    'seesaw',
    'balance point',
    'mechanical advantage',
    'moment arm',
    'how much torque',
  ],
  equation:
    'τ = r·F·sin θ\nF₁·d₁ = F₂·d₂\nmechanical advantage = d effort ÷ d load\nbalance point = F₂·L ÷ (F₁ + F₂)',
  sources: [
    textbook(1, '10-6-torque', 'Torque'),
    textbook(1, '12-2-examples-of-static-equilibrium', 'Examples of Static Equilibrium'),
  ],
  headline: { mode: { torque: 'moment', effort: 'effort', balance: 'pivot' } },
  inputs: {
    mode: f.choice({
      label: 'Find',
      default: 'torque',
      options: {
        torque: 'Torque from a force',
        effort: 'Effort to lift a load',
        balance: 'Balance point between two loads',
      },
    }),
    force: asked('Force', 'N', 0, 1e12, torque),
    arm: asked('Distance from pivot', 'm', 0, 1e6, torque),
    angle: f.number({
      label: 'Angle between force and arm',
      unit: '°',
      min: 0,
      max: 180,
      default: 90,
      when: torque,
    }),
    load: asked('Load', 'N', 1e-6, 1e12, lever),
    loadArm: asked('Load distance from pivot', 'm', 1e-6, 1e6, { mode: 'effort' }),
    effortArm: asked('Effort distance from pivot', 'm', 1e-6, 1e6, { mode: 'effort' }),
    other: asked('Second load', 'N', 1e-6, 1e12, { mode: 'balance' }),
    span: asked('Distance between the loads', 'm', 1e-6, 1e6, { mode: 'balance' }),
  },
  outputs: {
    moment: f.number({
      label: 'Torque',
      unit: 'N·m',
      follows: {
        mode: {
          effort: { label: 'Torque on each side' },
          balance: { label: 'Torque on each side' },
        },
      },
    }),
    effort: f.optional(f.number({ label: 'Effort needed', unit: 'N' })),
    pivot: f.optional(f.number({ label: 'Pivot distance from first load', unit: 'm' })),
    pivotOther: f.optional(f.number({ label: 'Pivot distance from second load', unit: 'm' })),
    advantage: f.optional(f.number({ label: 'Mechanical advantage', unit: '×' })),
    leverArm: f.optional(f.number({ label: 'Effective lever arm', unit: 'm' })),
    lbfft: f.number({ label: 'Torque in lbf·ft', unit: 'lbf·ft' }),
  },
  compute: (i) => {
    const out = {
      effort: null as number | null,
      pivot: null as number | null,
      pivotOther: null as number | null,
      advantage: null as number | null,
      leverArm: null as number | null,
    };
    let moment: number;
    if (i.mode === 'torque') {
      const F = need(i.force, 'force', 'the force');
      const r = need(i.arm, 'arm', 'the distance from the pivot');
      out.leverArm = clean(r * Math.sin(radians(i.angle)), r);
      moment = F * out.leverArm;
    } else if (i.mode === 'effort') {
      const L = need(i.load, 'load', 'the load');
      const d1 = need(i.loadArm, 'loadArm', 'the load’s distance from the pivot');
      const d2 = need(i.effortArm, 'effortArm', 'the effort’s distance from the pivot');
      moment = L * d1;
      out.effort = moment / d2;
      out.advantage = d2 / d1;
    } else {
      const a = need(i.load, 'load', 'the first load');
      const b = need(i.other, 'other', 'the second load');
      const s = need(i.span, 'span', 'the distance between the loads');
      out.pivot = (b * s) / (a + b);
      out.pivotOther = (a * s) / (a + b);
      moment = a * out.pivot;
    }
    return { moment, ...out, lbfft: moment / 1.3558179483314 };
  },
  examples: [
    {
      title: 'Pushing on a wrench',
      inputs: { force: 80, arm: 0.25 },
      outputs: { moment: 20, lbfft: 14.751243 },
    },
    {
      title: 'Pushing at an angle',
      inputs: { force: 50, arm: 0.4, angle: 30 },
      outputs: { moment: 10, leverArm: 0.2 },
    },
    {
      title: 'Prying up a rock',
      inputs: { mode: 'effort', load: 1200, loadArm: 0.3, effortArm: 1.5 },
      outputs: { effort: 240, advantage: 5, moment: 360 },
    },
    {
      title: 'Balancing a seesaw',
      inputs: { mode: 'balance', load: 300, other: 500, span: 4 },
      outputs: { pivot: 2.5, pivotOther: 1.5, moment: 750 },
    },
  ],
  refusals: [{ inputs: { mode: 'effort', load: 100 }, message: 'distance' }],
});
