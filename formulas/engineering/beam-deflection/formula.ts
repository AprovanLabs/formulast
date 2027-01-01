import { defineFormula, f, steps } from 'formulast';
import { modulusOf, optional, STRUCTURAL_CAUTION, solidInputs } from '../_shared/common';

// Each case: peak deflection factor on P·L³/EI, peak moment factor on P·L, and shape along x in [0, 1].
const CASES = {
  simplePoint: {
    label: 'Simply supported, load at center',
    d: 1 / 48,
    m: 1 / 4,
    at: (x: number) => {
      const u = Math.min(x, 1 - x);
      return (u * (3 - 4 * u * u)) / 48;
    },
  },
  simpleUniform: {
    label: 'Simply supported, uniform load',
    d: 5 / 384,
    m: 1 / 8,
    at: (x: number) => (x * (1 - 2 * x * x + x ** 3)) / 24,
  },
  cantileverPoint: {
    label: 'Cantilever, load at free end',
    d: 1 / 3,
    m: 1,
    at: (x: number) => (x * x * (3 - x)) / 6,
  },
  cantileverUniform: {
    label: 'Cantilever, uniform load',
    d: 1 / 8,
    m: 1 / 2,
    at: (x: number) => (x * x * (6 - 4 * x + x * x)) / 24,
  },
  fixedPoint: {
    label: 'Fixed both ends, load at center',
    d: 1 / 192,
    m: 1 / 8,
    at: (x: number) => {
      const u = Math.min(x, 1 - x);
      return (u * u * (3 - 4 * u)) / 48;
    },
  },
  fixedUniform: {
    label: 'Fixed both ends, uniform load',
    d: 1 / 384,
    m: 1 / 12,
    at: (x: number) => (x * x * (1 - x) ** 2) / 24,
  },
};
type Case = keyof typeof CASES;

export default defineFormula({
  title: 'Beam deflection',
  summary: 'Estimates the sag and bending moment of a beam under a point or uniform load.',
  about:
    'Uses Euler–Bernoulli beam theory for a straight beam of constant section. For a uniform load, enter the total spread over the whole span. Find the second moment of area in a section table or work it out from the cross-section. The theory suits slender beams and small deflections. It leaves out shear deformation, the beam’s own weight unless you add it to the load, and creep in timber. Fixed ends are rarely fully rigid in practice.',
  tags: [
    'beam deflection',
    'bending',
    'cantilever',
    'sag',
    'structural',
    'bending moment',
    'joist',
    'shelf',
    'how much will my beam deflect',
  ],
  equation:
    'simply supported: δ = PL³/48EI (point), 5WL³/384EI (uniform)\ncantilever: δ = PL³/3EI (point), WL³/8EI (uniform)\nfixed ends: δ = PL³/192EI (point), WL³/384EI (uniform)\nσ = M × c ÷ I',
  sources: [{ title: 'Gere and Goodno, Mechanics of Materials, beam deflection tables' }],
  caution: STRUCTURAL_CAUTION,
  inputs: {
    support: f.choice({
      label: 'Supports and load',
      default: 'simplePoint',
      options: Object.fromEntries(Object.entries(CASES).map(([k, c]) => [k, c.label])) as Record<
        Case,
        string
      >,
    }),
    span: f.number({ label: 'Span', unit: 'm', min: 0.01, max: 500, step: 0.1 }),
    load: f.number({
      label: 'Point load',
      unit: 'kN',
      min: 0.0001,
      max: 1e6,
      follows: {
        support: {
          simpleUniform: { label: 'Total load', help: 'The total over the whole span.' },
          cantileverUniform: { label: 'Total load', help: 'The total over the whole span.' },
          fixedUniform: { label: 'Total load', help: 'The total over the whole span.' },
        },
      },
    }),
    inertia: f.number({ label: 'Second moment of area I', unit: 'cm⁴', min: 0.0001, max: 1e9 }),
    ...solidInputs,
    depth: optional(
      'Section depth',
      'mm',
      0.1,
      1e5,
      'Optional. Adds bending stress for a symmetric section.',
      true,
    ),
  },
  outputs: {
    deflection: f.number({ label: 'Maximum deflection', unit: 'mm', decimals: 2 }),
    spanRatio: f.text({ label: 'Span to deflection' }),
    moment: f.number({ label: 'Maximum bending moment', unit: 'kN·m', decimals: 3 }),
    reaction: f.number({ label: 'Largest support reaction', unit: 'kN', decimals: 3 }),
    stress: f.optional(f.number({ label: 'Maximum bending stress', unit: 'MPa', decimals: 1 })),
    shape: f.table({
      label: 'Deflected shape',
      columns: {
        x: f.number({ label: 'Position', unit: 'm', decimals: 2 }),
        y: f.number({ label: 'Deflection', unit: 'mm', decimals: 3 }),
      },
    }),
  },
  chart: { type: 'line', table: 'shape', x: 'x', y: ['y'], title: 'Deflected shape' },
  compute: ({ support, span, load, inertia, material, modulus, depth }) => {
    const c = CASES[support];
    const ei = modulusOf(material, modulus) * 1e9 * inertia * 1e-8;
    const scale = ((load * 1000 * span ** 3) / ei) * 1000;
    const deflection = c.d * scale;
    const moment = c.m * load * span;
    return {
      deflection,
      spanRatio: `L/${Math.round((span * 1000) / deflection)}`,
      moment,
      reaction: support.startsWith('cantilever') ? load : load / 2,
      stress: depth === null ? null : (moment * 1e6 * (depth / 2)) / (inertia * 1e4),
      shape: steps(0, 1, 41).map((x) => ({ x: x * span, y: -c.at(x) * scale })),
    };
  },
  examples: [
    {
      title: 'Steel beam, 10 kN at midspan',
      inputs: { span: 4, load: 10, inertia: 1943, depth: 200 },
      outputs: { deflection: 3.43112025, moment: 10, stress: 51.4668039, spanRatio: 'L/1166' },
      tolerance: 0.001,
    },
    {
      title: 'Timber joist, uniform load',
      inputs: { support: 'simpleUniform', span: 3.6, load: 6, inertia: 3900, material: 'timber' },
      outputs: { deflection: 8.49650349, moment: 2.7 },
      tolerance: 0.001,
    },
    {
      title: 'Cantilever with end load',
      inputs: {
        support: 'cantileverPoint',
        span: 1.5,
        load: 2,
        inertia: 200,
        material: 'aluminum',
      },
      outputs: { deflection: 16.3043478, reaction: 2 },
      tolerance: 0.001,
    },
    {
      title: 'Cantilever, uniform load',
      inputs: { support: 'cantileverUniform', span: 2, load: 4, inertia: 500 },
      outputs: { deflection: 4, moment: 4 },
      tolerance: 0.001,
    },
    {
      title: 'Fixed ends, center load',
      inputs: {
        support: 'fixedPoint',
        span: 6,
        load: 30,
        inertia: 5000,
        material: 'custom',
        modulus: 210,
      },
      outputs: { deflection: 3.21428568 },
      tolerance: 0.001,
    },
    {
      title: 'Fixed ends, uniform load',
      inputs: { support: 'fixedUniform', span: 6, load: 30, inertia: 5000 },
      outputs: { deflection: 1.68749999, moment: 15 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { span: 2, load: 1, inertia: 100, material: 'custom' }, message: 'modulus' },
  ],
});
