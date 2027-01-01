import { check, defineFormula, f } from 'formulast';
import { exactly, G } from '../_shared/common';
import { maybe, opt, out, solved, units, us } from '../_shared/fields';
import { ROAD_CAUTION } from '../_shared/survey';

export default defineFormula({
  title: 'Superelevation',
  summary: 'Balances design speed, curve radius, banking, and side friction on a road curve.',
  about:
    'On a curve, the cross slope of the road and friction between tire and pavement together supply the sideways force. Give any three of speed, radius, superelevation, and side friction to find the fourth. With the maximum superelevation and friction your agency allows, the result is the minimum radius. Highways commonly cap superelevation between 4 and 12%, and design friction factors fall as speed rises; take both from the governing manual. A negative superelevation is an adverse crown. Results use exact unit conversions, within 0.3% of the rounded constants 127 and 15. Runoff length is for rotating from flat to full superelevation.',
  tags: [
    'superelevation',
    'banking',
    'minimum curve radius',
    'side friction',
    'design speed',
    'superelevation runoff',
    'road design',
    'horizontal curve',
    'how much banking for a curve',
  ],
  equation:
    'e + f = V² ÷ (g R)\n≈ V² ÷ 127.1R (km/h, m) or V² ÷ 14.96R (mph, ft)\nrunoff Lr = w × n × e ÷ Δ',
  sources: [
    { title: 'AASHTO, A Policy on Geometric Design of Highways and Streets, chapter 3' },
    {
      title: 'TxDOT Roadway Design Manual, superelevation',
      url: 'https://www.txdot.gov/manuals/des/rdw/index.html',
    },
  ],
  caution: ROAD_CAUTION,
  inputs: {
    units,
    speed: opt('Design speed', 'km/h', 1, 400, { follows: us('mph', { max: 250 }) }),
    radius: opt('Curve radius', 'm', 1, 1e5, { follows: us('ft', { max: 3e5 }) }),
    bank: f.optional(f.percent({ label: 'Superelevation e', min: -10, max: 30, step: 0.5 })),
    friction: opt('Side friction factor f', '', 0, 1, { step: 0.01 }),
    width: opt('Width rotated', 'm', 0.5, 100, {
      follows: us('ft'),
      advanced: true,
      help: 'From the axis of rotation to the edge of pavement. Adds runoff length.',
    }),
    gradient: f.percent({
      label: 'Maximum relative gradient Δ',
      min: 0.1,
      max: 5,
      step: 0.05,
      default: 0.5,
      advanced: true,
    }),
  },
  solve: { inputs: ['speed', 'radius', 'bank', 'friction'], count: 3 },
  headline: 'solved',
  outputs: {
    r: out('Curve radius', 'm', { decimals: 1, follows: us('ft') }),
    v: out('Speed', 'km/h', { decimals: 1, follows: us('mph') }),
    e: f.percent({ label: 'Superelevation', decimals: 2 }),
    fr: out('Side friction factor', '', { decimals: 3 }),
    demand: out('Lateral acceleration e + f', 'g', { decimals: 3 }),
    runoff: maybe('Superelevation runoff length', 'm', { decimals: 1, follows: us('ft') }),
    solved,
  },
  compute: ({ units: u, speed, radius, bank, friction, width, gradient }) => {
    exactly(
      3,
      [speed, radius, bank, friction],
      'Enter exactly three of speed, radius, superelevation, and side friction.',
    );
    // V² / (C R) = e + f, with exact conversions.
    const C = u === 'us' ? (G * 0.3048) / 0.44704 ** 2 : G * 3.6 ** 2;
    let v = speed ?? 0;
    let r = radius ?? 0;
    let e = (bank ?? 0) / 100;
    let fr = friction ?? 0;
    if (speed === null || radius === null) {
      check(
        e + fr > 0,
        'Superelevation plus friction must be above zero to hold a vehicle on a curve.',
        'friction',
      );
      if (speed === null) v = Math.sqrt(C * r * (e + fr));
      else r = (v * v) / (C * (e + fr));
    } else if (bank === null) e = (v * v) / (C * r) - fr;
    else fr = (v * v) / (C * r) - e;
    return {
      r,
      v,
      e: e * 100,
      fr,
      demand: (v * v) / (C * r),
      runoff: width === null || e <= 0 ? null : (width * e) / (gradient / 100),
      solved: speed === null ? 'v' : radius === null ? 'r' : bank === null ? 'e' : 'fr',
    };
  },
  examples: [
    {
      title: 'Minimum radius at 100 km/h',
      inputs: { speed: 100, bank: 8, friction: 0.12 },
      // AASHTO metric: 100² / (127 × 0.20) = 394 m
      outputs: { r: 393.7, solved: 'r' },
      tolerance: 0.5,
    },
    {
      title: 'Minimum radius at 60 mph',
      inputs: { units: 'us', speed: 60, bank: 8, friction: 0.12, width: 12, gradient: 0.5 },
      outputs: { r: 1203.45439, runoff: 192 },
    },
    {
      title: 'Friction demanded on a curve',
      inputs: { speed: 80, radius: 300, bank: 6 },
      outputs: { fr: 0.107854521 },
    },
    {
      title: 'Banking for a target friction',
      inputs: { speed: 90, radius: 400, friction: 0.1 },
      outputs: { e: 5.93306583 },
    },
    {
      title: 'Balancing speed',
      inputs: { radius: 250, bank: 6, friction: 0.14 },
      outputs: { v: 79.7164299 },
    },
  ],
  refusals: [{ inputs: { speed: 50, bank: -2, friction: 0.01 }, message: 'above zero' }],
});
