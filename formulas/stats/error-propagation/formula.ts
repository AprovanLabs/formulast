import { check, defineFormula, f, formatNumber } from 'formulast';
import { budget, parse } from 'formulast/lib/expr';
import { normSf } from 'formulast/lib/stats';
import { nameInput, namesOf, nodes } from '../_shared/w2-models-expr';
import { type Dual, differentiate, JUMPY } from './diff';

const BIG = 1e100;
const q = (name: string, value: number, u: number) => ({ name, value, u });

/** "9.811 ± 0.088" with two significant digits in the uncertainty. */
function rounded(y: number, u: number): string {
  if (u === 0) return `${formatNumber(y)} ± 0`;
  const e = Math.floor(Math.log10(u));
  const places = 1 - e;
  const scale = Math.max(Math.abs(y), u);
  if (places > 12 || scale >= 1e15) {
    const p = Math.floor(Math.log10(scale));
    const d = Math.min(12, Math.max(0, p - e + 1));
    return `(${(y / 10 ** p).toFixed(d)} ± ${(u / 10 ** p).toFixed(d)})e${p}`;
  }
  if (places >= 0) return `${y.toFixed(places)} ± ${u.toFixed(places)}`;
  const s = 10 ** -places;
  const r = (v: number) => formatNumber(Math.round(v / s) * s, { decimals: 0 });
  return `${r(y)} ± ${r(u)}`;
}

/** Whether a correlation matrix is positive semidefinite. */
function consistent(r: number[][]): boolean {
  const n = r.length;
  const l = r.map(() => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = r[i][j];
      for (let m = 0; m < j; m++) s -= l[i][m] * l[j][m];
      if (i === j) {
        if (s < -1e-9) return false;
        l[i][i] = Math.sqrt(Math.max(s, 0));
      } else if (l[j][j] > 1e-9) l[i][j] = s / l[j][j];
      else if (Math.abs(s) > 1e-7) return false;
    }
  return true;
}

const JUMP_OPS = new Set(['if', 'not', 'and', 'or', '%', '<', '<=', '>', '>=', '==', '!=']);
const coil = [q('V', 4.999, 0.0032), q('I', 0.019661, 0.0000095), q('phi', 1.04446, 0.00075)];
const many = Array.from({ length: 20 }, (_, i) => q(`x${i}`, i + 1.5, 0.1));

export default defineFormula({
  title: 'Error propagation',
  summary: 'Carries the uncertainty of measured inputs through your own formula.',
  about:
    'Write the formula for your result and list each measured input with its uncertainty. The tool applies the first-order law of propagation of uncertainty from the GUM: it takes the exact partial derivative of the formula for each input and combines the contributions in quadrature. Reusing a name is handled correctly, so x − x has no uncertainty. Inputs are independent unless you give correlations under More options. With correlations, a share of the variance can be negative or above 100%. The method assumes the formula is nearly straight over the span of each uncertainty; a warning appears when it bends or jumps. Rounding, comparisons, and if() pass on no uncertainty of their own. The coverage probability assumes a normal result.',
  tags: [
    'propagation of uncertainty',
    'uncertainty propagation',
    'gum',
    'combined uncertainty',
    'expanded uncertainty',
    'coverage factor',
    'error analysis',
    'how to propagate error',
    'uncertainty of a calculation',
  ],
  equation:
    'cᵢ = ∂f/∂xᵢ\nuc² = Σᵢ Σⱼ cᵢ cⱼ u(xᵢ) u(xⱼ) r(xᵢ, xⱼ)\nU = k · uc\nshareᵢ = cᵢ u(xᵢ) Σⱼ cⱼ u(xⱼ) r(xᵢ, xⱼ) ÷ uc²',
  sources: [
    {
      title:
        'JCGM 100:2008, Evaluation of measurement data: Guide to the expression of uncertainty in measurement',
      url: 'https://www.bipm.org/en/committees/jc/jcgm/publications',
    },
    { title: 'Taylor, An Introduction to Error Analysis, 2nd ed. (1997)' },
  ],
  inputs: {
    expression: f.text({
      label: 'Formula',
      maxLength: 1000,
      multiline: true,
      help: 'Use the names below, such as 4 * pi^2 * L / T^2. log is base 10 and ln is natural.',
    }),
    quantities: f.table({
      label: 'Measured inputs',
      min: 1,
      max: 20,
      columns: {
        name: nameInput(),
        value: f.number({ label: 'Value', min: -BIG, max: BIG }),
        u: f.number({ label: 'Uncertainty ±', min: 0, max: BIG }),
      },
    }),
    k: f.number({
      label: 'Coverage factor k',
      min: 0.1,
      max: 10,
      step: 0.1,
      default: 2,
      help: 'k = 2 covers about 95% of a normal distribution and k = 3 about 99.7%.',
    }),
    given: f.choice({
      label: 'Input uncertainties are',
      options: {
        standard: 'Standard (1σ)',
        percent: 'Standard, in % of value',
        expanded: 'Expanded',
      },
      default: 'standard',
    }),
    givenK: f.number({
      label: 'Coverage factor of the inputs',
      min: 0.1,
      max: 10,
      default: 2,
      when: { given: 'expanded' },
    }),
    correlations: f.table({
      label: 'Correlations between inputs',
      max: 40,
      default: [],
      advanced: true,
      columns: {
        a: f.text({ label: 'Input', maxLength: 24 }),
        b: f.text({ label: 'With', maxLength: 24 }),
        r: f.number({ label: 'Correlation r', min: -1, max: 1 }),
      },
    }),
    degrees: f.boolean({ label: 'Angles in degrees', default: false, advanced: true }),
  },
  outputs: {
    value: f.number({ label: 'Result' }),
    warning: f.optional(f.text({ label: 'Caution' })),
    expanded: f.number({ label: 'Expanded uncertainty U' }),
    standard: f.number({ label: 'Combined standard uncertainty uc' }),
    relative: f.optional(f.percent({ label: 'Relative standard uncertainty' })),
    reported: f.text({ label: 'Reported as' }),
    lower: f.number({ label: 'Lower bound' }),
    upper: f.number({ label: 'Upper bound' }),
    coverage: f.percent({ label: 'Coverage probability (normal)', decimals: 1 }),
    contributions: f.table({
      label: 'Contributions',
      columns: {
        name: f.text({ label: 'Input' }),
        sensitivity: f.optional(f.number({ label: 'Sensitivity cᵢ' })),
        contribution: f.number({ label: 'Contribution |cᵢ|u(xᵢ)' }),
        share: f.percent({ label: 'Share of variance', decimals: 1 }),
      },
    }),
    shares: f.hidden(
      f.table({
        label: 'Shares',
        columns: {
          name: f.text({ label: 'Input' }),
          share: f.percent({ label: 'Share of variance' }),
        },
      }),
    ),
  },
  chart: {
    type: 'bar',
    table: 'shares',
    x: 'name',
    y: ['share'],
    title: 'Where the uncertainty comes from',
  },
  compute: ({ expression, quantities, k, given, givenK, correlations, degrees }) => {
    const index = namesOf(quantities, 'quantities');
    const names = [...index.keys()];
    const n = names.length;
    const e = parse(expression, {
      field: 'expression',
      variables: names,
      degrees,
      budget: budget(),
    });
    const x = quantities.map((r) => r.value);
    const u = quantities.map((r) =>
      given === 'percent'
        ? (Math.abs(r.value) * r.u) / 100
        : given === 'expanded'
          ? r.u / givenK
          : r.u,
    );

    const r = names.map((_, i) => names.map((_, j): number => (i === j ? 1 : 0)));
    const seen = new Set<number>();
    for (const c of correlations) {
      const i = index.get(c.a.trim());
      const j = index.get(c.b.trim());
      check(
        i !== undefined && j !== undefined,
        `"${(i === undefined ? c.a : c.b).trim()}" is not one of the inputs.`,
        'correlations',
      );
      check(i !== j, 'A correlation needs two different inputs.', 'correlations');
      const key = Math.min(i, j) * n + Math.max(i, j);
      check(
        !seen.has(key),
        `The correlation of ${names[i]} and ${names[j]} is given twice.`,
        'correlations',
      );
      seen.add(key);
      r[i][j] = r[j][i] = c.r;
    }
    check(
      !correlations.length || consistent(r),
      'These correlations contradict each other.',
      'correlations',
    );

    const env: Record<string, number> = Object.create(null);
    names.forEach((m, i) => {
      env[m] = x[i];
    });
    const y = e.evaluate(env);
    check(Math.abs(y) < 1e150, 'The formula has no finite result at these values.', 'expression');
    const vars = new Map<string, Dual>(
      names.map((m, i) => [m, { v: x[i], g: names.map((_, j): number => (i === j ? 1 : 0)) }]),
    );
    const g = differentiate(e.ast, vars, degrees).g ?? new Array<number>(n).fill(0);
    g.forEach((c, i) => {
      check(
        u[i] === 0 || Math.abs(c * u[i]) < 1e150,
        `The formula has no finite slope for "${names[i]}" at this value, so its uncertainty can't be carried through.`,
        'expression',
      );
    });
    const s = g.map((c, i) => (u[i] === 0 ? 0 : c * u[i]));
    const parts = s.map((si, i) => si * s.reduce((t, sj, j) => t + r[i][j] * sj, 0));
    const scale = Math.max(...s.map(Math.abs));
    let v = parts.reduce((t, p) => t + p, 0);
    if (v <= 1e-24 * scale * scale) v = 0;
    const uc = Math.sqrt(v);
    const U = k * uc;
    check(U < 1e150, 'The uncertainty is too large to compute.');

    // Compare the straight-line estimate with the formula one standard uncertainty away.
    let bent = '';
    let worst = 0.1 * uc;
    for (let i = 0; i < n; i++) {
      if (u[i] === 0) continue;
      for (const d of [-1, 1]) {
        env[names[i]] = x[i] + d * u[i];
        const off = Math.abs(e.evaluate(env) - (y + d * s[i]));
        if (!(off <= worst)) {
          worst = Number.isNaN(off) ? Infinity : off;
          bent = names[i];
        }
      }
      env[names[i]] = x[i];
    }
    const unused = names.filter((m) => !e.variables.includes(m));
    const jumpy = nodes(e.ast).some(
      (m) => JUMP_OPS.has(m.op) || (m.op === 'call' && JUMPY.has(m.name)),
    );
    const notes: string[] = [];
    if (bent)
      notes.push(
        `The formula is strongly nonlinear near "${bent}", so this estimate may be off. Consider a Monte Carlo simulation.`,
      );
    else if (jumpy)
      notes.push(
        'Steps, limits, and conditions in the formula are treated locally and may hide uncertainty.',
      );
    if (unused.length)
      notes.push(
        `Not used in the formula: ${unused.slice(0, 5).join(', ')}${unused.length > 5 ? ', …' : ''}.`,
      );

    const contributions = names
      .map((name, i) => ({
        name,
        sensitivity: Math.abs(g[i]) < 1e300 ? g[i] : null,
        contribution: Math.abs(s[i]),
        share: v > 0 ? (100 * parts[i]) / v : 0,
      }))
      .filter((c) => e.variables.includes(c.name))
      .sort((a, b) => Math.abs(b.share) - Math.abs(a.share));
    const rel = y === 0 ? NaN : (100 * uc) / Math.abs(y);
    return {
      value: y,
      expanded: U,
      standard: uc,
      relative: rel < 1e150 ? rel : null,
      reported: `${rounded(y, U)} (k = ${formatNumber(k)})`,
      lower: y - U,
      upper: y + U,
      coverage: 100 * (1 - 2 * normSf(k)),
      warning: notes.length ? notes.join(' ') : null,
      contributions,
      shares: v > 0 ? contributions.map(({ name, share }) => ({ name, share })) : [],
    };
  },
  checks: {
    'Shares add up to the whole': (o) =>
      o.standard === 0 || Math.abs(o.shares.reduce((t, s) => t + s.share, 0) - 100) < 1e-4,
    'Bounds surround the result': (o) => o.lower <= o.value && o.value <= o.upper,
  },
  probes: [
    {
      expression: many.map((m) => `sin(${m.name})*sqrt(${m.name})`).join('+'),
      quantities: many,
      correlations: many.slice(1).map((m, i) => ({ a: `x${i}`, b: m.name, r: 0.3 })),
    },
  ],
  examples: [
    {
      title: 'Gravity from a pendulum',
      inputs: {
        expression: '4 * pi^2 * L / T^2',
        quantities: [q('L', 1, 0.002), q('T', 2.006, 0.004)],
      },
      outputs: {
        value: 9.810652192067229,
        standard: 0.043769617869513736,
        expanded: 0.08753923573902747,
        reported: '9.811 ± 0.088 (k = 2)',
        coverage: 95.44997361036415,
        contributions: [
          { name: 'T', sensitivity: -9.781308267265434, share: 79.90397140716287 },
          { name: 'L', sensitivity: 9.810652192067229, share: 20.09602859283713 },
        ],
      },
    },
    {
      title: 'Coil resistance, GUM H.2, correlated',
      inputs: {
        expression: 'V / I * cos(phi)',
        quantities: coil,
        correlations: [
          { a: 'V', b: 'I', r: -0.36 },
          { a: 'V', b: 'phi', r: 0.86 },
          { a: 'I', b: 'phi', r: -0.65 },
        ],
      },
      outputs: { value: 127.73216992810208, standard: 0.06997872798837175 },
    },
    {
      title: 'Coil resistance, uncorrelated',
      inputs: { expression: 'V / I * cos(phi)', quantities: coil, k: 1 },
      outputs: {
        standard: 0.19411789016826494,
        coverage: 68.26894921370858,
        contributions: [
          { name: 'phi', contribution: 0.1648848839344788 },
          { name: 'V', contribution: 0.08176494174233381 },
          { name: 'I', contribution: 0.06171891634794618 },
        ],
      },
    },
    {
      title: 'Parallel resistors with 5% tolerance',
      inputs: {
        expression: 'R1 * R2 / (R1 + R2)',
        quantities: [q('R1', 100, 5), q('R2', 220, 5)],
        given: 'percent',
        k: 1,
      },
      outputs: { value: 68.75, standard: 2.595966908389459 },
    },
    {
      title: 'Projectile range in degrees',
      inputs: {
        expression: 'v^2 * sin(2 * angle) / 9.81',
        quantities: [q('v', 20, 1), q('angle', 35, 2)],
        given: 'expanded',
        givenK: 2,
        degrees: true,
        k: 3,
      },
      outputs: {
        value: 38.31570319208596,
        standard: 1.9766654828155943,
        coverage: 99.73002039367398,
      },
    },
  ],
  refusals: [
    { inputs: { expression: 'a + b', quantities: [q('a', 1, 0.1)] }, message: 'Unknown name' },
    { inputs: { expression: 'sqrt(a)', quantities: [q('a', 0, 0.1)] }, message: 'no finite slope' },
  ],
});
