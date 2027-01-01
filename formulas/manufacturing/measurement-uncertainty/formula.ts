import { check, defineFormula, f, sum } from 'formulast';
import { normIsf, tIsf } from '../_shared/dist';

const DIV = { std: 1, k2: 2, k3: 3, rect: Math.sqrt(3), tri: Math.sqrt(6), ushape: Math.SQRT2 };

export default defineFormula({
  title: 'Measurement uncertainty budget',
  summary: 'Combines sources of uncertainty into an expanded uncertainty following the GUM.',
  about:
    'Calibration and test labs build an uncertainty budget by listing everything that affects a result. Each entry is converted to a standard uncertainty: divide an expanded value from a certificate by its coverage factor, and divide the half-width of a limit by √3 for a rectangular, √6 for a triangular, or √2 for a U-shaped distribution. A sensitivity coefficient converts each one into the units of the result. Contributions are treated as independent and added in quadrature. Give degrees of freedom for estimates based on few readings; the Welch–Satterthwaite formula then sets the coverage factor from Student’s t. Empty degrees of freedom count as infinite.',
  tags: [
    'measurement uncertainty',
    'uncertainty budget',
    'gum',
    'expanded uncertainty',
    'combined uncertainty',
    'welch-satterthwaite',
    'coverage factor',
    'iso 17025',
    'calibration',
  ],
  equation:
    'uᵢ(y) = |cᵢ| × value ÷ divisor\nuc = √Σ uᵢ(y)²\nνeff = uc⁴ ÷ Σ (uᵢ(y)⁴ ÷ νᵢ)\nU = k × uc, with k = t(νeff) or a fixed value',
  sources: [
    {
      title: 'JCGM 100:2008, Guide to the expression of uncertainty in measurement',
      url: 'https://www.bipm.org/en/committees/jc/jcgm/publications',
    },
    {
      title: 'JCGM 100:2008 Annex G, Degrees of freedom and levels of confidence',
      url: 'https://www.iso.org/sites/JCGM/GUM/JCGM100/C045315e-html/C045315e_FILES/MAIN_C045315e/AG_e.html',
    },
  ],
  inputs: {
    sources: f.table({
      label: 'Uncertainty sources',
      help: 'For limits, enter the half-width (±). Leave degrees of freedom empty for Type B estimates.',
      min: 1,
      max: 50,
      columns: {
        source: f.text({ label: 'Source', maxLength: 60 }),
        value: f.number({ label: 'Value', min: 0, max: 1e12 }),
        kind: f.choice({
          label: 'Stated as',
          default: 'std',
          options: {
            std: 'Standard (1σ)',
            k2: 'Expanded, k = 2',
            k3: 'Expanded, k = 3',
            rect: 'Rectangular',
            tri: 'Triangular',
            ushape: 'U-shaped',
          },
        }),
        c: f.number({ label: 'Sensitivity', min: -1e9, max: 1e9, default: 1 }),
        dof: f.optional(f.number({ label: 'Deg. of freedom', min: 1, max: 1e6 })),
      },
    }),
    method: f.choice({
      label: 'Coverage factor',
      default: 't',
      options: { t: 'From a coverage probability', fixed: 'Fixed k' },
    }),
    coverage: f.percent({
      label: 'Coverage probability',
      min: 50,
      max: 99.9,
      default: 95,
      when: { method: 't' },
    }),
    fixedK: f.number({ label: 'k', min: 0.5, max: 10, default: 2, when: { method: 'fixed' } }),
    result: f.optional(
      f.number({
        label: 'Measured value',
        min: -1e12,
        max: 1e12,
        help: 'Optional. Adds the interval around it.',
      }),
    ),
  },
  outputs: {
    expanded: f.number({ label: 'Expanded uncertainty (U)' }),
    combined: f.number({ label: 'Combined standard uncertainty (uc)' }),
    k: f.number({ label: 'Coverage factor (k)', decimals: 2 }),
    dof: f.optional(f.number({ label: 'Effective degrees of freedom', decimals: 1 })),
    low: f.optional(f.number({ label: 'Lower end of interval' })),
    high: f.optional(f.number({ label: 'Upper end of interval' })),
    relative: f.optional(f.percent({ label: 'Relative expanded uncertainty', decimals: 3 })),
    budget: f.table({
      label: 'Budget',
      columns: {
        source: f.text({ label: 'Source' }),
        divisor: f.number({ label: 'Divisor', decimals: 3 }),
        u: f.number({ label: 'Standard uncertainty' }),
        uy: f.number({ label: 'Contribution' }),
        share: f.percent({ label: 'Share of variance', decimals: 1 }),
      },
    }),
  },
  compute: ({ sources, method, coverage, fixedK, result }) => {
    const rows = sources.map((s) => {
      const divisor = DIV[s.kind];
      const u = s.value / divisor;
      return { source: s.source, divisor, u, uy: Math.abs(s.c) * u, dof: s.dof };
    });
    const top = Math.max(...rows.map((r) => r.uy));
    check(top > 1e-100, 'At least one source needs an uncertainty above zero.', 'sources');
    // Work in scaled units so fourth powers stay finite.
    const v = sum(rows.map((r) => (r.uy / top) ** 2));
    const combined = top * Math.sqrt(v);
    const den = sum(rows.map((r) => (r.dof === null ? 0 : (r.uy / top) ** 4 / r.dof)));
    const dof = den > 0 ? (v * v) / den : null;
    const q = (1 - coverage / 100) / 2;
    const k =
      method === 'fixed'
        ? fixedK
        : dof === null || dof > 1e7
          ? normIsf(q)
          : tIsf(q, Math.max(1, dof));
    const expanded = k * combined;
    return {
      expanded,
      combined,
      k,
      dof: dof !== null && dof <= 1e7 ? dof : null,
      low: result === null ? null : result - expanded,
      high: result === null ? null : result + expanded,
      relative: result ? (100 * expanded) / Math.abs(result) : null,
      budget: rows.map(({ dof: _, ...r }) => ({ ...r, share: (100 * (r.uy / top) ** 2) / v })),
    };
  },
  examples: [
    {
      title: 'Length measurement in mm',
      inputs: {
        result: 25.012,
        sources: [
          { source: 'Repeatability', value: 0.02, dof: 9 },
          { source: 'Calibration certificate', value: 0.03, kind: 'k2' },
          { source: 'Resolution', value: 0.005, kind: 'rect' },
          { source: 'Temperature (°C)', value: 2, kind: 'rect', c: 0.01 },
        ],
      },
      outputs: {
        combined: 0.02768874621,
        dof: 33.0625,
        k: 2.034369203,
        expanded: 0.05632913255,
        low: 24.95567087,
        high: 25.06832913,
      },
    },
    {
      title: 'GUM G.4.1 example, in percent',
      inputs: {
        sources: [
          { source: 'x1', value: 0.25, dof: 9 },
          { source: 'x2', value: 0.57, dof: 4 },
          { source: 'x3', value: 0.82, dof: 14 },
        ],
      },
      outputs: { combined: 1.029465881, dof: 18.99874231, k: 2.093033432, expanded: 2.154706506 },
    },
    {
      title: 'Type B budget with k = 2',
      inputs: {
        method: 'fixed',
        sources: [
          { source: 'Drift', value: 0.6, kind: 'tri' },
          { source: 'Mismatch', value: 0.4, kind: 'ushape' },
          { source: 'Reference', value: 0.3, kind: 'k2', c: 2 },
        ],
      },
      outputs: { combined: 0.4795831523, k: 2, expanded: 0.9591663047, dof: null },
    },
  ],
  refusals: [{ inputs: { sources: [{ source: 'None', value: 0 }] }, message: 'above zero' }],
});
