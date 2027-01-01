import { check, defineFormula, degrees, f, radians } from 'formulast';
import { G, STRUCTURAL_CAUTION } from '../_shared/common';
import { maybe, need, num, only, out, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Lead screw torque',
  summary: 'Finds the torque and power a lead screw or ball screw needs to move a load.',
  about:
    'For a vertical axis the axial force is the weight of the load; for a horizontal one it is friction plus any process force. Work from a catalog efficiency, typically 85 to 95% for ball screws and 20 to 70% for sliding lead screws, or from thread friction with the power screw equations. Lead is travel per turn, which is pitch times the number of starts. A screw whose efficiency is above 50% can back-drive under load. From friction, a screw is self-locking when thread friction alone holds the load (μ′ > tan λ). Acceleration, preload drag, and seal friction add to this steady torque.',
  tags: [
    'lead screw',
    'ball screw',
    'acme thread',
    'power screw',
    'linear actuator',
    'self locking',
    'torque',
    'machine design',
    'how much torque for a lead screw',
  ],
  equation:
    'from efficiency: T = F × l ÷ (2π η)\nfrom friction: T raise = (F dm ÷ 2) × (l + πμ′dm) ÷ (πdm − μ′l)\nT lower = (F dm ÷ 2) × (πμ′dm − l) ÷ (πdm + μ′l), μ′ = μ ÷ cos α\nself-locking: πμ′dm > l\nT collar = F μc dc ÷ 2\nη = F l ÷ (2π T)\nP = T × 2π × rpm ÷ 60',
  sources: [{ title: 'Budynas and Nisbett, Shigley’s Mechanical Engineering Design, chapter 8' }],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    loadAs: f.choice({
      label: 'Load given as',
      options: { mass: 'Mass lifted vertically', force: 'Axial force' },
      default: 'mass',
    }),
    mass: only({ loadAs: 'mass' }, 'Mass lifted', 'kg', 0.001, 1e7),
    force: only({ loadAs: 'force' }, 'Axial force', 'N', 0.01, 1e8),
    lead: num('Lead per turn', 'mm', 0.05, 500),
    speed: num('Linear speed', 'mm/s', 0, 1e4, { default: 50 }),
    model: f.choice({
      label: 'Losses from',
      options: { efficiency: 'Catalog efficiency', friction: 'Thread friction' },
      default: 'efficiency',
    }),
    efficiency: f.percent({
      label: 'Screw efficiency',
      min: 1,
      max: 100,
      default: 90,
      when: { model: 'efficiency' },
    }),
    mean: only({ model: 'friction' }, 'Mean thread diameter', 'mm', 0.5, 1000, {
      help: 'About the outside diameter less half a pitch.',
    }),
    friction: num('Thread friction coefficient', '', 0.001, 1, {
      default: 0.15,
      step: 0.01,
      when: { model: 'friction' },
    }),
    flank: num('Thread flank angle', '°', 0, 45, {
      default: 15,
      step: 0.5,
      when: { model: 'friction' },
      help: 'Half the included angle: 15° for trapezoidal, 14.5° for Acme, 0° for square.',
    }),
    collar: num('Thrust collar mean diameter', 'mm', 0, 2000, {
      default: 0,
      when: { model: 'friction' },
      advanced: true,
    }),
    collarFriction: num('Thrust collar friction coefficient', '', 0, 1, {
      default: 0.01,
      step: 0.01,
      when: { model: 'friction' },
      advanced: true,
    }),
  },
  outputs: {
    torque: out('Drive torque', 'N·m'),
    rpm: out('Screw speed', 'rpm', { decimals: 1 }),
    power: out('Drive power', 'W'),
    axial: out('Axial force', 'N'),
    eff: pct('Efficiency'),
    lower: maybe('Torque to lower', 'N·m', {
      help: 'Negative means the load drives the screw and must be held back.',
    }),
    leadAngle: maybe('Lead angle', '°', { decimals: 2 }),
    holding: f.text({ label: 'Back-driving' }),
  },
  compute: (i) => {
    const F =
      i.loadAs === 'mass'
        ? need(i.mass, 'mass', 'the mass') * G
        : need(i.force, 'force', 'the axial force');
    const l = i.lead / 1000;
    const ideal = (F * l) / (2 * Math.PI);
    let torque: number;
    let lower: number | null = null;
    let leadAngle: number | null = null;
    let holding: string;
    if (i.model === 'efficiency') {
      torque = ideal / (i.efficiency / 100);
      holding =
        i.efficiency > 50
          ? 'Likely to back-drive; hold the load with a brake'
          : i.efficiency < 35
            ? 'Usually self-locking'
            : 'Uncertain; may creep back under vibration';
    } else {
      const dm = need(i.mean, 'mean', 'the mean thread diameter') / 1000;
      const mu = i.friction / Math.cos(radians(i.flank));
      const c = Math.PI * dm;
      check(
        c > mu * l * 1.05,
        'This lead and friction jam the thread. Reduce the lead or the friction.',
        'lead',
      );
      const tc = (F * i.collarFriction * i.collar) / 2000;
      torque = ((F * dm) / 2) * ((l + mu * c) / (c - mu * l)) + tc;
      const thread = ((F * dm) / 2) * ((mu * c - l) / (c + mu * l));
      lower = thread + tc;
      leadAngle = degrees(Math.atan(l / c));
      holding =
        thread > 0
          ? 'Self-locking'
          : lower > 0
            ? 'Thread alone back-drives; collar friction holds the load'
            : 'Back-drives under load';
    }
    const rpm = (i.speed / i.lead) * 60;
    return {
      torque,
      rpm,
      power: (torque * 2 * Math.PI * rpm) / 60,
      axial: F,
      eff: (100 * ideal) / torque,
      lower,
      leadAngle,
      holding,
    };
  },
  examples: [
    {
      title: 'Ball screw lifting 100 kg',
      inputs: { mass: 100, lead: 10, speed: 100 },
      outputs: { torque: 1.73419647, rpm: 600, power: 108.962778 },
    },
    {
      title: 'Shigley example 8-1: square thread',
      inputs: {
        loadAs: 'force',
        force: 6400,
        lead: 8,
        model: 'friction',
        mean: 30,
        friction: 0.08,
        flank: 0,
        collar: 40,
        collarFriction: 0.08,
      },
      outputs: {
        torque: 26.18,
        lower: 9.77,
        eff: 31.1,
        holding: 'Thread alone back-drives; collar friction holds the load',
      },
      tolerance: 0.05,
    },
    {
      title: 'Trapezoidal screw, Tr16×4',
      inputs: { mass: 50, lead: 4, speed: 10, model: 'friction', mean: 14 },
      outputs: { torque: 0.85727375, lower: 0.217779946, holding: 'Self-locking' },
    },
  ],
});
