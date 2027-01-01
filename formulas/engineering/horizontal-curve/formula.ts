import { defineFormula, degrees, f, radians } from 'formulast';
import { exactly } from '../_shared/common';
import { maybe, num, opt, out, solved } from '../_shared/fields';
import { inFeet, lengthUnit, ROAD_CAUTION, station } from '../_shared/survey';

const res = (label: string) => out(label, 'm', { decimals: 3, follows: inFeet });

export default defineFormula({
  title: 'Horizontal curve',
  summary: 'Works out the elements and stationing of a simple circular road curve.',
  about:
    'A simple circular curve joins two straight tangents that meet at the point of intersection (PI). Give the deflection angle and one of radius, tangent length, or curve length. Stationing runs along the curve, so the PT station is the PC station plus the arc length. In feet, degree of curve uses the arc definition, the central angle subtended by 100 ft of arc. Stations read 1+250.00 in meters and 12+50.00 in feet. Spiral transitions are not included.',
  tags: [
    'horizontal curve',
    'circular curve',
    'curve staking',
    'degree of curve',
    'tangent length',
    'stationing',
    'road design',
    'surveying',
    'how to lay out a road curve',
  ],
  equation:
    'T = R tan(Δ/2)\nL = R Δ (Δ in radians)\nLC = 2R sin(Δ/2)\nE = R (1/cos(Δ/2) − 1)\nM = R (1 − cos(Δ/2))\nD = 100 × 180 ÷ (πR)\nPC = PI − T, PT = PC + L',
  sources: [
    {
      title: 'TxDOT Roadway Design Manual, horizontal alignment',
      url: 'https://www.txdot.gov/manuals/des/rdw/index.html',
    },
    { title: 'Ghilani and Wolf, Elementary Surveying, chapter on horizontal curves' },
  ],
  caution: ROAD_CAUTION,
  inputs: {
    unit: lengthUnit,
    delta: num('Deflection angle Δ', '°', 0.1, 170),
    radius: opt('Radius', 'm', 1, 1e6, { follows: inFeet }),
    tangent: opt('Tangent length', 'm', 0.01, 1e7, { follows: inFeet }),
    arc: opt('Curve length', 'm', 0.01, 1e7, { follows: inFeet }),
    pi: num('PI station', 'm', 0, 1e7, {
      default: 1000,
      follows: inFeet,
      help: 'As a plain distance: 1250 for 1+250 or 12+50.',
    }),
    turn: f.choice({
      label: 'Turn',
      options: { right: 'Right', left: 'Left' },
      default: 'right',
      advanced: true,
    }),
  },
  solve: { inputs: ['radius', 'tangent', 'arc'], count: 1 },
  headline: 'solved',
  outputs: {
    r: res('Radius R'),
    t: res('Tangent length T'),
    l: res('Curve length L'),
    chord: res('Long chord LC'),
    external: res('External distance E'),
    ordinate: res('Middle ordinate M'),
    degree: maybe('Degree of curve (100 ft arc)', '°', { decimals: 3 }),
    pc: f.text({ label: 'PC station' }),
    pt: f.text({ label: 'PT station' }),
    pcAt: res('PC station distance'),
    ptAt: res('PT station distance'),
    solved,
  },
  compute: ({ unit, delta, radius, tangent, arc, pi }) => {
    exactly(
      1,
      [radius, tangent, arc],
      'Enter exactly one of radius, tangent length, and curve length.',
    );
    const d = radians(delta);
    const r = radius ?? (tangent !== null ? tangent / Math.tan(d / 2) : arc! / d);
    const t = r * Math.tan(d / 2);
    const l = r * d;
    const s = Math.sin(d / 4) ** 2 * 2; // 1 − cos(d/2)
    return {
      r,
      t,
      l,
      chord: 2 * r * Math.sin(d / 2),
      external: (r * s) / Math.cos(d / 2),
      ordinate: r * s,
      degree: unit === 'ft' ? degrees(100 / r) : null,
      pc: station(pi - t, unit),
      pt: station(pi - t + l, unit),
      pcAt: pi - t,
      ptAt: pi - t + l,
      solved: radius === null ? 'r' : 'l',
    };
  },
  examples: [
    {
      title: '300 m radius, 40° deflection',
      inputs: { delta: 40, radius: 300, pi: 2500 },
      outputs: {
        t: 109.19107,
        l: 209.43951,
        chord: 205.212086,
        external: 19.2533317,
        ordinate: 18.0922138,
        pc: '2+390.81',
        pt: '2+600.25',
      },
    },
    {
      title: 'Radius from a tangent in feet',
      inputs: { unit: 'ft', delta: 60, tangent: 400, pi: 4250 },
      outputs: { r: 692.820323, degree: 8.26993343, pc: '38+50.00', pt: '45+75.52' },
    },
    {
      title: 'Quarter circle from its length',
      inputs: { delta: 90, arc: 157.0796, pi: 500, turn: 'left' },
      outputs: { r: 100, t: 100, pc: '0+400.00', pt: '0+557.08' },
      tolerance: 1e-4,
    },
  ],
  refusals: [{ inputs: { delta: 30, radius: 100, arc: 50 }, message: 'exactly one' }],
});
