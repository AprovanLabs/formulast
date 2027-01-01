import { check, defineFormula, degrees, f, radians } from 'formulast';
import { KG_PER_LB, measure, need, result, unitsField } from '../_shared/shop';

const LOAD: [string, string, number] = ['kg', 'lb', KG_PER_LB];

export default defineFormula({
  title: 'Sling tension',
  summary: 'Works out the load in each leg of a sling bridle from the sling angle.',
  about:
    'For a symmetric bridle with equal legs and the hook directly over the center of gravity. The angle is measured from horizontal, as on most sling tags. Include the weight of rigging below the hook in the load. On a rigid load, small differences in leg length often leave just two legs of a three- or four-leg bridle carrying nearly everything, so by default only two legs are counted. Choose equal sharing only when the legs are known to share evenly. Compare the result with the vertical rating of one leg, not with a bridle rating that already includes the angle. Off-center loads, choker hitches, and shock loading need separate analysis.',
  tags: [
    'sling angle',
    'rigging',
    'load angle factor',
    'bridle sling',
    'lifting',
    'crane',
    'sling load',
    'how much load on each sling leg',
  ],
  equation:
    'T = W ÷ (n × sin θ)\nload angle factor = 1 ÷ sin θ = L ÷ H\nθ = arcsin(H ÷ L)\nhorizontal pull = T × cos θ',
  sources: [
    {
      title: 'OSHA: Guidance on Safe Sling Use, Wire Rope Slings',
      url: 'https://www.osha.gov/safe-sling-use/wire',
    },
    {
      title: 'Industrial Training International: Sometimes 4 = 2',
      url: 'https://www.iti.com/hubfs/ToolboxTalks_42_041015.pdf',
    },
  ],
  caution:
    'For planning only. A qualified rigger must check the lift. Never exceed the rated load on any sling or fitting, and keep clear of suspended loads.',
  chart: { type: 'line', table: 'curve', x: 'at', y: ['pull'], title: 'Tension per leg by angle' },
  inputs: {
    units: unitsField('Metric (kg)', 'US (lb)'),
    load: measure('Load weight', LOAD, 1, 10000000),
    legs: f.integer({ label: 'Sling legs', min: 2, max: 4, default: 2 }),
    sharing: f.choice({
      label: 'Legs carrying the load',
      default: 'two',
      options: { two: 'Two legs (rigid load)', all: 'All legs equally' },
      when: { legs: [3, 4] },
    }),
    by: f.choice({
      label: 'Sling geometry given as',
      default: 'angle',
      options: { angle: 'Angle from horizontal', dims: 'Leg length and height' },
    }),
    angle: f.optional(
      f.number({
        label: 'Angle from horizontal',
        unit: '°',
        min: 5,
        max: 90,
        when: { by: 'angle' },
        help: '90° is a vertical leg.',
      }),
    ),
    legLength: f.optional(
      measure('Sling leg length', ['m', 'ft', 0.3048], 0.1, 200, { when: { by: 'dims' } }),
    ),
    rise: f.optional(
      measure('Vertical height', ['m', 'ft', 0.3048], 0.01, 200, {
        when: { by: 'dims' },
        help: 'From the level of the pick points up to the hook.',
      }),
    ),
    rating: f.optional(
      measure('Rated load of one leg', LOAD, 1, 10000000, {
        help: 'The vertical working load limit of a single leg.',
      }),
    ),
  },
  outputs: {
    tension: result('Tension per leg', 'kg', 'lb', 0),
    warning: f.optional(f.text({ label: 'Angle warning' })),
    verdict: f.optional(f.text({ label: 'Against the leg rating' })),
    used: f.optional(f.percent({ label: 'Share of leg rating', decimals: 0 })),
    factor: f.number({ label: 'Load angle factor', decimals: 3 }),
    slope: f.number({ label: 'Angle from horizontal', unit: '°', decimals: 1 }),
    carrying: f.integer({ label: 'Legs counted' }),
    squeeze: result('Horizontal pull per leg', 'kg', 'lb', 0),
    curve: f.table({
      label: 'Tension by angle',
      columns: {
        at: f.number({ label: 'Angle', unit: '°' }),
        pull: result('Tension per leg', 'kg', 'lb', 0),
      },
    }),
  },
  compute: ({ load, legs, sharing, by, angle, legLength, rise, rating }) => {
    let a: number;
    if (by === 'angle') a = need(angle, 'angle', 'sling angle');
    else {
      const L = need(legLength, 'legLength', 'sling leg length');
      const H = need(rise, 'rise', 'vertical height');
      check(H <= L, 'The height can’t exceed the leg length.', 'rise');
      a = degrees(Math.asin(H / L));
      check(a >= 5, 'That sling angle is below 5°.', 'rise');
    }
    const n = sharing === 'all' ? legs : 2;
    const pull = (deg: number) => load / n / Math.sin(radians(deg));
    const tension = pull(a);
    return {
      tension,
      warning:
        a < 30 - 1e-9
          ? 'Below 30°: OSHA advises against this unless the sling maker or a qualified person approves.'
          : null,
      verdict:
        rating === null
          ? null
          : tension <= rating
            ? 'Within rating if static and balanced'
            : 'Over the leg rating',
      used: rating === null ? null : (100 * tension) / rating,
      factor: 1 / Math.sin(radians(a)),
      slope: a,
      carrying: n,
      squeeze: a === 90 ? 0 : tension * Math.cos(radians(a)),
      curve: [15, 30, 45, 60, 75, 90].map((at) => ({ at, pull: pull(at) })),
    };
  },
  examples: [
    {
      title: 'Two-leg bridle at 60°',
      inputs: { load: 2000, angle: 60, rating: 1500 },
      outputs: {
        tension: 1154.700538,
        factor: 1.154700538,
        carrying: 2,
        squeeze: 577.3502692,
        slope: 60,
        used: 76.98003589,
        verdict: 'Within rating if static and balanced',
      },
    },
    {
      title: 'Four legs on a rigid load',
      inputs: { units: 'us', load: 5200, legs: 4, angle: 60 },
      outputs: {
        tension: 3002.2214,
        factor: 1.154700538,
        carrying: 2,
        squeeze: 1501.1107,
        slope: 60,
      },
    },
    {
      title: 'Three legs sharing equally',
      inputs: { load: 3000, legs: 3, sharing: 'all', angle: 45 },
      outputs: {
        tension: 1414.213562,
        factor: Math.SQRT2,
        carrying: 3,
        squeeze: 1000.0,
        slope: 45,
      },
    },
    {
      title: 'From leg length and height',
      inputs: { units: 'us', load: 4000, by: 'dims', legLength: 10, rise: 6, rating: 3000 },
      outputs: {
        tension: 3333.333333,
        factor: 1.666666667,
        carrying: 2,
        squeeze: 2666.666667,
        slope: 36.86989765,
        used: 111.1111111,
        verdict: 'Over the leg rating',
      },
    },
    {
      title: 'Too flat',
      inputs: { load: 1000, angle: 20 },
      outputs: {
        tension: 1461.9022,
        factor: 2.9238044,
        carrying: 2,
        squeeze: 1373.73871,
        slope: 20,
        warning:
          'Below 30°: OSHA advises against this unless the sling maker or a qualified person approves.',
      },
    },
  ],
  refusals: [{ inputs: { load: 100, by: 'dims', legLength: 2, rise: 3 }, message: 'exceed' }],
});
