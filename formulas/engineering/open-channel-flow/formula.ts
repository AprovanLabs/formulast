import { check, defineFormula, f, solve } from 'formulast';
import { G } from '../_shared/common';
import { FT, lenMaybe, maybe, need, only, out, pct, units, us } from '../_shared/fields';

const N = {
  plastic: ['Smooth plastic (0.011)', 0.011],
  concrete: ['Finished concrete (0.013)', 0.013],
  masonry: ['Brick or rough concrete (0.015)', 0.015],
  earth: ['Clean earth channel (0.022)', 0.022],
  corrugated: ['Corrugated metal (0.024)', 0.024],
  gravel: ['Gravel or weedy earth (0.03)', 0.03],
  stream: ['Natural stream (0.04)', 0.04],
  custom: ['Custom', 0],
} as const;
type Lining = keyof typeof N;

type Section = { area: number; wet: number; top: number };

export default defineFormula({
  title: 'Open channel flow',
  summary: 'Finds flow or normal depth in a channel or partly full pipe with Manning’s equation.',
  about:
    'Manning’s equation describes steady, uniform flow driven by gravity in ditches, culverts, and sewers. Give a depth to get flow, or a flow to get the normal depth. Roughness values are typical mid-range figures from Chow’s tables. In a round pipe the equation peaks near 94% full, so a depth solved from flow is the shallower of two possible answers. Backwater, bends, and inlet control at culverts are not modeled.',
  tags: [
    'manning equation',
    'open channel',
    'culvert',
    'sewer flow',
    'partially full pipe',
    'normal depth',
    'hydraulic radius',
    'ditch',
    'hydraulics',
    'how much water can a ditch carry',
  ],
  equation:
    'Q = (1/n) × A × R^(2/3) × √S in SI units (1.486/n in US units)\nR = A ÷ P\nround pipe: θ = 2 acos(1 − 2y/D), A = D²(θ − sin θ)/8, P = Dθ/2\nFr = V ÷ √(g × A/T)',
  sources: [{ title: 'Chow, Open-Channel Hydraulics (1959), chapters 5 and 6' }],
  inputs: {
    units,
    shape: f.choice({
      label: 'Cross section',
      options: {
        trapezoid: 'Trapezoidal',
        rectangle: 'Rectangular',
        triangle: 'Triangular (V ditch)',
        circle: 'Round pipe',
      },
      default: 'trapezoid',
    }),
    width: only({ shape: ['trapezoid', 'rectangle'] }, 'Bottom width', 'm', 0.01, 1e4, {
      follows: us('ft'),
    }),
    side: only(
      { shape: ['trapezoid', 'triangle'] },
      'Side slope, horizontal per vertical',
      '',
      0.01,
      50,
      {
        help: 'Enter 2 for a slope that runs 2 across for each 1 up.',
      },
    ),
    diameter: only({ shape: 'circle' }, 'Inside diameter', 'm', 0.01, 100, { follows: us('ft') }),
    slope: f.percent({
      label: 'Bed slope',
      min: 0.001,
      max: 100,
      step: 0.1,
      help: '1% falls 1 in 100.',
    }),
    lining: f.choice({
      label: 'Lining (Manning n)',
      default: 'concrete',
      options: Object.fromEntries(Object.entries(N).map(([k, v]) => [k, v[0]])) as Record<
        Lining,
        string
      >,
    }),
    roughness: only({ lining: 'custom' }, 'Manning n', '', 0.008, 0.2, { step: 0.001 }),
    goal: f.choice({
      label: 'Known',
      options: { depth: 'Depth, find flow', flow: 'Flow, find depth' },
      default: 'depth',
    }),
    depth: only({ goal: 'depth' }, 'Water depth', 'm', 0.001, 1000, { follows: us('ft') }),
    flow: only({ goal: 'flow' }, 'Flow rate', 'm³/s', 1e-5, 1e6, { follows: us('ft³/s') }),
  },
  headline: { goal: { flow: 'normal' } },
  outputs: {
    discharge: out('Flow rate', 'm³/s', { follows: us('ft³/s') }),
    normal: out('Normal depth', 'm', { decimals: 3, follows: us('ft') }),
    velocity: out('Mean velocity', 'm/s', { decimals: 2, follows: us('ft/s') }),
    area: out('Flow area', 'm²', { follows: us('ft²') }),
    wetted: out('Wetted perimeter', 'm', { decimals: 3, follows: us('ft') }),
    radius: out('Hydraulic radius', 'm', { decimals: 3, follows: us('ft') }),
    top: out('Top width', 'm', { decimals: 3, follows: us('ft') }),
    froude: maybe('Froude number', '', { decimals: 2 }),
    regime: f.optional(f.text({ label: 'Flow regime' })),
    fullness: f.optional(pct('Depth to diameter')),
    capacity: maybe('Flow when just full', 'm³/s', { follows: us('ft³/s') }),
    critical: lenMaybe('Critical depth', 3),
  },
  compute: (i) => {
    const k = i.units === 'us' ? FT : 1;
    const n = i.lining === 'custom' ? need(i.roughness, 'roughness', 'Manning n') : N[i.lining][1];
    const s = Math.sqrt(i.slope / 100);
    const round = i.shape === 'circle';
    const b =
      i.shape === 'trapezoid' || i.shape === 'rectangle'
        ? need(i.width, 'width', 'the bottom width') * k
        : 0;
    const z =
      i.shape === 'trapezoid' || i.shape === 'triangle'
        ? need(i.side, 'side', 'the side slope')
        : 0;
    const d = round ? need(i.diameter, 'diameter', 'the inside diameter') * k : 0;
    const at = (y: number): Section => {
      if (round) {
        const th = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - (2 * y) / d)));
        return {
          area: (d * d * (th - Math.sin(th))) / 8,
          wet: (d * th) / 2,
          top: y >= d ? 0 : d * Math.sin(th / 2),
        };
      }
      return { area: (b + z * y) * y, wet: b + 2 * y * Math.hypot(1, z), top: b + 2 * z * y };
    };
    const q = (y: number) => {
      const c = at(y);
      return (c.area * (c.area / c.wet) ** (2 / 3) * s) / n;
    };
    let y: number;
    if (i.goal === 'depth') {
      y = need(i.depth, 'depth', 'the water depth') * k;
      check(!round || y <= d * (1 + 1e-12), 'The depth can’t exceed the pipe diameter.', 'depth');
      if (round) y = Math.min(y, d);
    } else {
      const want = need(i.flow, 'flow', 'the flow rate') * k ** 3;
      // Manning flow in a circle peaks at θ ≈ 5.278 rad.
      let hi = round ? (d * (1 - Math.cos(5.2781 / 2))) / 2 : 1;
      if (!round) for (let j = 0; j < 60 && q(hi) < want; j++) hi *= 2;
      const found = solve((h) => q(h) - want, hi * 1e-9, hi);
      check(
        found !== null,
        round
          ? 'This pipe can’t carry that flow by gravity alone. Use a larger pipe or a steeper slope.'
          : 'No normal depth fits these values.',
        'flow',
      );
      y = found;
    }
    const c = at(y);
    const flow = q(y);
    const v = flow / c.area;
    const fr = c.top > 1e-9 * d ? v / Math.sqrt((G * c.area) / c.top) : null;
    const excess = (h: number) => {
      const e = at(h);
      return (flow * flow * e.top) / (G * e.area ** 3) - 1;
    };
    let hi = round ? d * 0.9999 : y;
    if (!round) for (let j = 0; j < 80 && excess(hi) > 0; j++) hi *= 2;
    const yc = solve(excess, hi * 1e-6, hi);
    return {
      discharge: flow / k ** 3,
      normal: y / k,
      velocity: v / k,
      area: c.area / k ** 2,
      wetted: c.wet / k,
      radius: c.area / c.wet / k,
      top: c.top / k,
      froude: fr,
      regime:
        fr === null
          ? null
          : Math.abs(fr - 1) < 0.005
            ? 'Critical'
            : fr < 1
              ? 'Subcritical (tranquil)'
              : 'Supercritical (rapid)',
      fullness: round ? (100 * y) / d : null,
      capacity: round ? q(d) / k ** 3 : null,
      critical: yc === null ? null : yc / k,
    };
  },
  examples: [
    {
      title: 'Concrete trapezoidal channel',
      inputs: { width: 3, side: 1.5, slope: 0.1, depth: 1.2 },
      outputs: { discharge: 11.9350259, area: 5.76, wetted: 7.32666153, critical: 0.987334505 },
    },
    {
      title: 'Half-full 600 mm sewer',
      inputs: { shape: 'circle', diameter: 0.6, slope: 0.5, depth: 0.3 },
      outputs: {
        discharge: 0.217085863,
        radius: 0.15,
        capacity: 0.434171726,
        critical: 0.30159689,
      },
    },
    {
      title: 'Depth in a pipe carrying 0.2 m³/s',
      inputs: { shape: 'circle', diameter: 0.6, slope: 0.5, goal: 'flow', flow: 0.2 },
      outputs: { normal: 0.285994458, discharge: 0.2 },
    },
    {
      title: 'Rectangular flume in US units',
      inputs: {
        units: 'us',
        shape: 'rectangle',
        width: 10,
        slope: 0.16,
        lining: 'custom',
        roughness: 0.015,
        goal: 'flow',
        flow: 200,
      },
      outputs: { normal: 3.22303133, critical: 2.316602 },
    },
    {
      title: 'Grassed V ditch',
      inputs: { shape: 'triangle', side: 3, slope: 2, lining: 'gravel', depth: 0.4 },
      outputs: { discharge: 0.747140848, top: 2.4 },
    },
  ],
  refusals: [
    {
      inputs: { shape: 'circle', diameter: 0.3, slope: 0.1, goal: 'flow', flow: 5 },
      message: 'can’t carry',
    },
  ],
});
