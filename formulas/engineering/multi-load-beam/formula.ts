import { check, defineFormula, f, formatNumber } from 'formulast';
import {
  CAUTION,
  clean,
  conv,
  input,
  output,
  type Quantity,
  TIE,
  unitsInput,
} from '../_shared/w3-engineering-structure';
import { type Loads, peak, pieces, poly, reactions, roots, type Support } from './beam';

const pos = (label: string) => input(label, 'length', 0, 500);
const MAX_LOADS = 12;

export default defineFormula({
  title: 'Multi-load beam',
  summary:
    'Works out reactions, shear, moment, and deflection along a beam carrying several loads.',
  about:
    'Combines any mix of point loads, uniform or tapered distributed loads, and applied moments on one straight beam of constant section. Positions are measured from the left end and positive loads act downward. Reactions come from equilibrium and compatibility, so statically indeterminate supports work too, and peaks are found exactly from the integrated load. Sagging moment is positive, shear is positive when the left side pushes up, and deflection is negative downward. A clockwise applied moment is positive. The span ratio compares the largest deflection with the span or overhang it falls in. Euler–Bernoulli theory: small deflections, no shear deformation, rigid supports. Add self-weight as a distributed load.',
  tags: [
    'shear and moment diagram',
    'beam analysis',
    'bending moment',
    'shear force',
    'beam deflection',
    'continuous beam',
    'overhanging beam',
    'structural',
    'multiple loads on a beam',
    'what is the max bending moment',
  ],
  equation:
    'dV/dx = −w\ndM/dx = V\nEI·d²y/dx² = M\nM(x) = Σ P⟨x − a⟩ + Σ w⟨x − a⟩²/2 + Σ M₀⟨x − a⟩⁰\nσ = M·c ÷ I',
  sources: [
    {
      title:
        'Gere and Goodno, Mechanics of Materials, shear force and bending moment; beam deflections',
    },
    { title: 'Hibbeler, Structural Analysis, force method and singularity functions' },
  ],
  caution: CAUTION,
  layout: 'canvas',
  steps: [
    { title: 'Beam', inputs: ['units', 'length', 'support', 'supports'] },
    { title: 'Loads', inputs: ['pointLoads', 'distributedLoads', 'moments'] },
    { title: 'Section', inputs: ['inertia', 'modulus', 'depth'] },
  ],
  inputs: {
    units: unitsInput(),
    length: input('Beam length', 'length', 0.05, 500),
    support: f.choice({
      label: 'Supports',
      default: 'simple',
      options: {
        simple: 'Simply supported at both ends',
        cantilever: 'Cantilever, fixed at left',
        propped: 'Propped cantilever, fixed at left',
        fixed: 'Fixed at both ends',
        twoSpan: 'Continuous over two equal spans',
        threeSpan: 'Continuous over three equal spans',
        custom: 'Custom positions',
      },
    }),
    supports: f.table({
      label: 'Support positions',
      min: 1,
      max: 8,
      when: { support: 'custom' },
      columns: {
        at: pos('Position'),
        kind: f.choice({
          label: 'Type',
          default: 'pin',
          options: { pin: 'Pin or roller', fixed: 'Fixed' },
        }),
      },
    }),
    pointLoads: f.table({
      label: 'Point loads',
      max: MAX_LOADS,
      default: [],
      columns: {
        at: pos('Position'),
        load: input('Load', 'force', -1e6, 1e6, { help: 'Positive acts downward.' }),
      },
    }),
    distributedLoads: f.table({
      label: 'Distributed loads',
      max: MAX_LOADS,
      default: [],
      columns: {
        start: pos('Start'),
        end: pos('End'),
        load: input('Load', 'spread', -1e6, 1e6, { help: 'Per unit length, positive downward.' }),
        endLoad: f.optional(
          input('Load at end', 'spread', -1e6, 1e6, {
            help: 'Fill in for a load that varies linearly. Blank means uniform.',
          }),
        ),
      },
    }),
    moments: f.table({
      label: 'Applied moments',
      max: MAX_LOADS,
      default: [],
      advanced: true,
      columns: {
        at: pos('Position'),
        moment: input('Moment', 'moment', -1e7, 1e7, { help: 'Positive is clockwise.' }),
      },
    }),
    inertia: input('Second moment of area I', 'inertia', 0.01, 1e9, {
      help: 'About the bending axis. An IPE 300 is 8356 cm⁴; a W12×26 is 204 in⁴.',
    }),
    modulus: input('Young’s modulus E', 'modulus', 0.1, 1500, {
      default: 200,
      help: 'Steel 200 GPa (29,000 ksi), aluminum 69, softwood about 11.',
    }),
    depth: f.optional(
      input('Section depth', 'sag', 1, 20000, {
        help: 'Optional. Adds peak bending stress for a symmetric section.',
      }),
    ),
  },
  outputs: {
    maxMoment: output('Maximum bending moment', 'moment'),
    maxMomentAt: output('At position', 'length'),
    maxShear: output('Maximum shear force', 'force'),
    maxShearAt: output('Shear peaks at', 'length'),
    maxDeflection: output('Maximum deflection', 'sag', 'Size of the largest movement, up or down.'),
    maxDeflectionAt: output('Deflection peaks at', 'length'),
    spanRatio: f.optional(f.number({ label: 'Span ÷ deflection', decimals: 0 })),
    maxStress: f.optional(output('Maximum bending stress', 'stress')),
    totalLoad: output('Total downward load', 'force'),
    reactions: f.table({
      label: 'Support reactions',
      columns: {
        at: output('Position', 'length'),
        kind: f.choice({ label: 'Type', options: { pin: 'Pin or roller', fixed: 'Fixed' } }),
        force: output('Reaction (up +)', 'force'),
        moment: f.optional(output('Moment (clockwise +)', 'moment')),
      },
    }),
    diagram: f.table({
      label: 'Values along the beam',
      max: 600,
      columns: {
        x: output('Position', 'length'),
        shear: output('Shear', 'force'),
        moment: output('Moment', 'moment'),
        deflection: output('Deflection', 'sag'),
      },
    }),
  },
  chart: [
    {
      type: 'area',
      table: 'diagram',
      title: 'Bending moment',
      x: 'x',
      y: ['moment'],
    },
    {
      type: 'area',
      table: 'diagram',
      title: 'Shear force',
      x: 'x',
      y: ['shear'],
    },
    {
      type: 'area',
      table: 'diagram',
      title: 'Deflection',
      x: 'x',
      y: ['deflection'],
    },
  ],
  compute: (i) => {
    const L = i.length;
    const out = (q: Quantity, x: number) => conv(i.units, q, x, true);
    const met = (q: Quantity, x: number) => conv(i.units, q, x);
    const on = (x: number, field: string, what: string) => {
      check(
        x <= L * (1 + TIE),
        `${what} at ${formatNumber(x)} is past the end of the beam (${formatNumber(L)}).`,
        field,
      );
      return x >= L * (1 - TIE / 10) ? 1 : x / L;
    };

    let supports: Support[];
    const pin = (x: number): Support => ({ x, fixed: false });
    const fix = (x: number): Support => ({ x, fixed: true });
    switch (i.support) {
      case 'simple':
        supports = [pin(0), pin(1)];
        break;
      case 'cantilever':
        supports = [fix(0)];
        break;
      case 'propped':
        supports = [fix(0), pin(1)];
        break;
      case 'fixed':
        supports = [fix(0), fix(1)];
        break;
      case 'twoSpan':
        supports = [pin(0), pin(0.5), pin(1)];
        break;
      case 'threeSpan':
        supports = [pin(0), pin(1 / 3), pin(2 / 3), pin(1)];
        break;
      default:
        supports = i.supports
          .map((s) => ({ x: on(s.at, 'supports', 'The support'), fixed: s.kind === 'fixed' }))
          .sort((a, b) => a.x - b.x);
        for (let k = 1; k < supports.length; k++)
          check(
            supports[k].x - supports[k - 1].x >= 0.01 - TIE,
            'Keep supports at least 1% of the beam length apart.',
            'supports',
          );
        check(
          supports.length > 1 || supports[0]?.fixed,
          'One pin can’t hold the beam. Add a second support or make it fixed.',
          'supports',
        );
    }

    // Work in the caller's units; only the deflection needs converting.
    const loads: Loads = { forces: [], couples: [], spreads: [] };
    let scale = 0;
    let total = 0;
    for (const p of i.pointLoads) {
      loads.forces.push({ x: on(p.at, 'pointLoads', 'The load'), f: -p.load });
      scale += Math.abs(p.load);
      total += p.load;
    }
    for (const d of i.distributedLoads) {
      const a = on(d.start, 'distributedLoads', 'The load starting');
      const b = on(d.end, 'distributedLoads', 'The load ending');
      check(b - a >= 1e-4, 'Each distributed load must end after it starts.', 'distributedLoads');
      const w1 = d.endLoad ?? d.load;
      loads.spreads.push({ a, b, qa: -d.load * L, qb: -w1 * L });
      scale += Math.max(Math.abs(d.load), Math.abs(w1)) * (b - a) * L;
      total += ((d.load + w1) / 2) * (b - a) * L;
    }
    for (const c of i.moments) {
      loads.couples.push({ x: on(c.at, 'moments', 'The moment'), m: c.moment / L });
      scale += Math.abs(c.moment) / L;
    }
    check(scale > 0, 'Add at least one nonzero load.', 'pointLoads');
    check(scale >= 1e-9, 'Those loads are too small to analyze.', 'pointLoads');

    const r = reactions(loads, supports);
    check(r, 'These supports can’t hold the beam. Move them further apart.', 'supports');
    const ps = pieces(loads, supports, r);

    // Deflection in mm per unit of normalized deflection.
    const Lm = met('length', L);
    const ei = met('modulus', i.modulus) * 1e6 * met('inertia', i.inertia) * 1e-8; // kN·m²
    const toSag = out('sag', ((met('force', 1) * Lm ** 3) / ei) * 1000);

    const pm = peak(ps, 'm');
    const pv = peak(ps, 'v');
    const pd = peak(ps, 'd');
    const M = (y: number) => clean(y, scale) * L;
    const V = (y: number) => clean(y, scale);
    const dScale = Math.abs(pd.y) > scale * 1e-12 ? Math.abs(pd.y) : 0;
    const D = (y: number) => (dScale ? clean(y, dScale) * toSag : 0);
    const where = (x: number) => (x >= 1 ? L : x * L);

    const diagram: { x: number; shear: number; moment: number; deflection: number }[] = [];
    const row = (x: number, v: number, m: number, d: number) =>
      diagram.push({ x: where(x), shear: V(v), moment: M(m), deflection: D(d) });
    row(0, 0, 0, ps[0].d[0]);
    for (const p of ps) {
      const h = p.b - p.a;
      const n = Math.max(1, Math.ceil(h * 100 - 1e-9));
      const ss: number[] = [];
      for (let k = 0; k < n; k++) ss.push((h * k) / n);
      ss.push(...roots(p.v, h), ...roots(p.t, h));
      ss.sort((a, b) => a - b);
      for (const s of ss) row(p.a + s, poly(p.v, s), poly(p.m, s), poly(p.d, s));
      row(p.b, poly(p.v, h), poly(p.m, h), poly(p.d, h));
    }
    row(1, 0, 0, poly(ps[ps.length - 1].d, 1 - ps[ps.length - 1].a));

    const sag = Math.abs(D(pd.y));
    const edges = [0, ...supports.map((s) => s.x), 1];
    let span = 1;
    for (let k = 1; k < edges.length; k++)
      if (edges[k] > edges[k - 1] && pd.x >= edges[k - 1] && pd.x <= edges[k]) {
        span = edges[k] - edges[k - 1];
        break;
      }
    const ratio = sag > 0 ? (span * Lm * 1000) / met('sag', sag) : null;
    const moment = M(pm.y);
    // kN·m = 1e6 N·mm, cm⁴ = 1e4 mm⁴.
    const stress =
      i.depth === null
        ? null
        : out(
            'stress',
            (Math.abs(met('moment', moment)) * 1e6 * met('sag', i.depth)) /
              2 /
              (met('inertia', i.inertia) * 1e4),
          );

    return {
      maxMoment: moment,
      maxMomentAt: where(pm.x),
      maxShear: V(pv.y),
      maxShearAt: where(pv.x),
      maxDeflection: sag,
      maxDeflectionAt: where(pd.x),
      spanRatio: ratio !== null && ratio < 1e9 ? ratio : null,
      maxStress: stress,
      totalLoad: V(total),
      reactions: r.map((q) => ({
        at: where(q.x),
        kind: q.fixed ? ('fixed' as const) : ('pin' as const),
        force: V(q.f),
        moment: q.fixed ? M(q.m) : null,
      })),
      diagram,
    };
  },
  checks: {
    'Reactions balance the load': (o) => {
      const s = o.reactions.reduce((t, q) => t + q.force, 0);
      const scale = Math.max(
        Math.abs(o.maxShear),
        ...o.reactions.map((q) => Math.abs(q.force)),
        1e-9,
      );
      return Math.abs(s - o.totalLoad) <= 1e-6 * scale || `off by ${s - o.totalLoad}`;
    },
    'Supports don’t move': (o) =>
      o.reactions.every((q) => {
        const d = o.diagram.find((p) => Math.abs(p.x - q.at) <= 1e-9 * Math.max(1, q.at));
        return !!d && Math.abs(d.deflection) <= 1e-5 * o.maxDeflection + 1e-12;
      }),
  },
  probes: [
    {
      support: 'custom',
      supports: Array.from({ length: 8 }, (_, k) => ({
        at: k * 0.8,
        kind: k % 3 ? ('pin' as const) : ('fixed' as const),
      })),
      pointLoads: Array.from({ length: 12 }, (_, k) => ({ at: 0.13 + k * 0.47, load: 5 + k })),
      distributedLoads: Array.from({ length: 12 }, (_, k) => ({
        start: 0.07 + k * 0.31,
        end: 2.11 + k * 0.33,
        load: 2 + k,
        endLoad: 9 - k,
      })),
      moments: Array.from({ length: 12 }, (_, k) => ({ at: 0.29 + k * 0.45, moment: 3 - k })),
    },
  ],
  examples: [
    {
      title: 'Floor beam with mixed loads',
      inputs: {
        length: 6,
        pointLoads: [
          { at: 1.5, load: 20 },
          { at: 4, load: 30 },
        ],
        distributedLoads: [{ start: 0, end: 6, load: 8 }],
        inertia: 8356,
        depth: 300,
      },
      outputs: {
        maxMoment: 82.5625,
        maxMomentAt: 3.625,
        maxShear: 49,
        maxDeflection: 18.6644,
        maxDeflectionAt: 3.0334,
        maxStress: 148.2094,
        totalLoad: 98,
      },
      tolerance: 0.002,
    },
    {
      title: 'Cantilever with a tapered load',
      inputs: {
        length: 3,
        support: 'cantilever',
        pointLoads: [{ at: 3, load: 10 }],
        distributedLoads: [{ start: 0, end: 3, load: 6, endLoad: 0 }],
        inertia: 4000,
      },
      outputs: {
        maxMoment: -39,
        maxDeflection: 13.275,
        maxDeflectionAt: 3,
        reactions: [{ force: 19, moment: -39 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Propped cantilever',
      inputs: {
        length: 8,
        support: 'propped',
        distributedLoads: [{ start: 0, end: 8, load: 10 }],
        inertia: 20000,
      },
      outputs: {
        maxMoment: -80,
        maxDeflection: 5.546,
        maxDeflectionAt: 4.628,
        reactions: [
          { force: 50, moment: -80 },
          { force: 30, moment: null },
        ],
      },
      tolerance: 0.003,
    },
    {
      title: 'Fixed ends, off-center load',
      inputs: { length: 6, support: 'fixed', pointLoads: [{ at: 2, load: 60 }], inertia: 10000 },
      outputs: {
        maxMoment: -53.3333,
        maxDeflection: 2.6122,
        reactions: [
          { force: 44.4444, moment: -53.3333 },
          { force: 15.5556, moment: 26.6667 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Two-span continuous beam',
      inputs: {
        length: 10,
        support: 'twoSpan',
        distributedLoads: [{ start: 0, end: 10, load: 12 }],
        inertia: 15000,
      },
      outputs: {
        maxMoment: -37.5,
        maxMomentAt: 5,
        maxDeflection: 1.354,
        reactions: [{ force: 22.5 }, { force: 75 }, { force: 22.5 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Three-span continuous beam',
      inputs: {
        length: 12,
        support: 'threeSpan',
        distributedLoads: [{ start: 0, end: 12, load: 10 }],
        inertia: 10000,
      },
      outputs: {
        maxMoment: -16,
        maxDeflection: 0.8812,
        reactions: [{ force: 16 }, { force: 44 }, { force: 44 }, { force: 16 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Overhangs and an applied moment',
      inputs: {
        length: 8,
        support: 'custom',
        supports: [{ at: 1 }, { at: 6 }],
        pointLoads: [{ at: 8, load: 15 }],
        distributedLoads: [{ start: 1, end: 6, load: 10 }],
        moments: [{ at: 3, moment: 16 }],
        inertia: 12000,
      },
      outputs: {
        maxMoment: -30,
        maxMomentAt: 6,
        maxShear: -34.2,
        maxDeflection: 1.8213,
        reactions: [{ force: 15.8 }, { force: 49.2 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Steel beam in US units',
      inputs: {
        units: 'us',
        length: 20,
        pointLoads: [{ at: 5, load: 10 }],
        distributedLoads: [{ start: 0, end: 20, load: 2 }],
        inertia: 204,
        modulus: 29000,
      },
      outputs: {
        maxMoment: 126.5625,
        maxMomentAt: 8.75,
        maxDeflection: 1.55286,
        reactions: [{ force: 27.5 }, { force: 22.5 }],
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { length: 5, inertia: 1000 }, message: 'at least one' },
    {
      inputs: { length: 5, inertia: 1000, pointLoads: [{ at: 6, load: 1 }] },
      message: 'past the end',
    },
    {
      inputs: {
        length: 5,
        inertia: 1000,
        support: 'custom',
        supports: [{ at: 2 }],
        pointLoads: [{ at: 1, load: 1 }],
      },
      message: 'One pin',
    },
  ],
});
