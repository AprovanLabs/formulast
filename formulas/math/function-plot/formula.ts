import { check, defineFormula, f, type Json, plural, refuse } from 'formulast';
import {
  angleInput,
  bound,
  type Curve,
  checkRange,
  clip,
  curve,
  dust,
  findRoots,
  LIMIT,
  Meter,
  num,
  paramsInput,
  price,
  readParams,
  rethrow,
  scaleOf,
  stripLead,
  unknownOf,
} from '../_shared/w2-expressions-numerics';
import { termsOf } from './noise';
import { type Traced, trace, windowOf } from './plot';

const KINDS = {
  crossing: 'Crossing',
  root: 'Root',
  intercept: 'y-intercept',
  max: 'Maximum',
  min: 'Minimum',
  pole: 'Asymptote',
  jump: 'Jump',
};
type Kind = keyof typeof KINDS;
interface Mark {
  kind: Kind;
  curve: string;
  x: number;
  y: number | null;
  on: number;
}

const MOST = 100;
const short = (v: number) => Number(v.toPrecision(7));
const big = (v: number) => Number.isFinite(v) && Math.abs(v) < 1e150;

export default defineFormula({
  title: 'Function plot',
  summary:
    'Plots up to four expressions and marks their roots, intercepts, crossings, and turning points.',
  about:
    'Write one expression per line, such as sin(x), y = x^2/4, or f(t) = exp(-t). The plot marks where each curve meets the axes and where curves cross, and can add local maxima and minima. Curves are broken at asymptotes and jumps, as in tan(x) or floor(x), and stop where they are undefined. Features come from sampling, so detail much finer than about a two-hundredth of the range can be missed; zoom in to check. The range shown for each curve is its lowest and highest sampled value.',
  tags: [
    'graphing calculator',
    'plot a function',
    'graph',
    'intersection of two curves',
    'where do two graphs intersect',
    'x intercept',
    'local maximum and minimum',
    'how to graph an equation',
    'asymptote',
  ],
  sources: [
    { title: 'R. P. Brent, Algorithms for Minimization without Derivatives (1973), chapters 4–5' },
  ],
  inputs: {
    expressions: f.list({
      label: 'Expressions',
      of: f.text({ label: 'Expression', maxLength: 200 }),
      min: 1,
      max: 4,
      help: 'One per line, up to four. For example sin(x) or y = x^2 - 3.',
    }),
    from: bound('x from'),
    to: bound('x to'),
    extrema: f.boolean({ label: 'Mark maxima and minima', default: true }),
    yFrom: f.optional(f.number({ label: 'y from', min: -LIMIT, max: LIMIT, advanced: true })),
    yTo: f.optional(f.number({ label: 'y to', min: -LIMIT, max: LIMIT, advanced: true })),
    constants: paramsInput(),
    angles: angleInput(),
  },
  outputs: {
    summary: f.text({ label: 'Key points' }),
    points: f.table({
      label: 'Points of interest',
      max: MOST,
      columns: {
        kind: f.choice({ label: 'Kind', options: KINDS }),
        curve: f.text({ label: 'Curve' }),
        x: f.number({ label: 'x' }),
        y: f.optional(f.number({ label: 'y' })),
      },
    }),
    curves: f.table({
      label: 'Curves',
      max: 4,
      columns: {
        curve: f.text({ label: 'Curve' }),
        intercept: f.optional(f.number({ label: 'y-intercept' })),
        lowest: f.optional(f.number({ label: 'Lowest' })),
        highest: f.optional(f.number({ label: 'Highest' })),
        roots: f.integer({ label: 'Roots' }),
      },
    }),
    note: f.optional(f.text({ label: 'Note' })),
    rootCount: f.hidden(f.integer({ label: 'Roots' })),
    crossingCount: f.hidden(f.integer({ label: 'Crossings' })),
    variable: f.hidden(f.text({ label: 'Variable' })),
    drawing: f.hidden(f.json({ label: 'Drawing', shape: 'object' })),
    samples: f.hidden(
      f.table({
        label: 'Samples',
        max: 300,
        columns: {
          x: f.number({ label: 'x' }),
          y1: f.optional(f.number({ label: 'Curve 1' })),
          y2: f.optional(f.number({ label: 'Curve 2' })),
          y3: f.optional(f.number({ label: 'Curve 3' })),
          y4: f.optional(f.number({ label: 'Curve 4' })),
        },
      }),
    ),
  },
  chart: { type: 'line', table: 'samples', x: 'x', y: ['y1', 'y2', 'y3', 'y4'], scale: 'fit' },
  compute: ({ expressions, from, to, extrema, yFrom, yTo, constants, angles }) => {
    checkRange(from, to, 'to');
    if (yFrom !== null && yTo !== null) checkRange(yFrom, yTo, 'yTo');
    const params = readParams(constants, angles === 'degrees');
    const field = 'expressions';
    const lines = expressions.map((e) => e.trim()).filter(Boolean);
    check(lines.length, 'Enter at least one expression, such as sin(x).', field);
    const guard = <T>(i: number, fn: () => T): T => {
      try {
        return fn();
      } catch (err) {
        return rethrow(err, lines.length > 1 ? `Line ${i + 1}: ` : '', field);
      }
    };
    const parts = lines.map((l, i) =>
      guard(i, () => {
        const p = stripLead(l);
        check(p.body, 'Enter an expression after the = sign.', field);
        return p;
      }),
    );
    const given = parts.find((p) => p.name)?.name;
    check(
      parts.every((p) => !p.name || p.name === given),
      'Use the same variable on every line.',
      field,
    );
    for (let i = 0; i < parts.length; i++)
      guard(i, () => unknownOf([parts[i].body], params, field, given));
    const v = unknownOf(
      parts.map((p) => p.body),
      params,
      field,
      given,
    );
    const meter = new Meter(44000);
    const cs: Curve[] = parts.map((p, i) =>
      guard(i, () => curve(p.body, v, params, meter, field, angles === 'degrees')),
    );
    const names = cs.map((c, i) => {
      const t = clip(c.text, 40);
      return cs.findIndex((d) => clip(d.text, 40) === t) < i ? `${t} (${i + 1})` : t;
    });

    const pairs = (cs.length * (cs.length - 1)) / 2;
    const each = (pairs ? 32000 : 44000) / cs.length;
    const cost = Math.max(...cs.map(price));
    const n = Math.max(40, Math.min(cs.length > 2 ? 240 : 320, Math.floor((each * 0.5) / cost)));
    const terms = cs.map((c) => termsOf(c, angles === 'degrees'));
    const traced: Traced[] = cs.map((c, i) =>
      trace(c.fn, from, to, n, meter, each, extrema, terms[i]),
    );
    if (traced.every((t) => !t.ys.some(big)))
      refuse(`Nothing to draw for ${v} between ${num(from)} and ${num(to)}.`, 'from');

    const span = to - from;
    const marks: Mark[] = [];
    const notes: string[] = [];
    let cut = false;
    const inside = from <= 0 && to >= 0;
    /** Zeroes a value that is only rounding dust left by the terms behind it. */
    const clean = (y: number, x: number, scale: number, i: number) =>
      dust(y, scale) === 0 && y !== 0 ? dust(y, Math.min(scale, terms[i](x))) : y;
    const flat = (t: Traced) => t.ys.every((y) => y === t.ys[0]);
    /** A level curve has no larger values to compare with, so only its terms tell. */
    const level = (y: number, i: number) => {
      if (y === 0 || Math.abs(y) > 1e-6) return y;
      const m = terms[i](from);
      return Number.isFinite(m) ? dust(y, m) : y;
    };
    const cell = (x: number) => Math.max(0, Math.min(n - 1, Math.floor(((x - from) / span) * n)));
    const onRoot = (t: Traced, x: number, reach: number, touch = false) =>
      t.roots.some((r) => Math.abs(r.x - x) <= reach && (!touch || r.kind === 'touching'));
    const rows = traced.map((t, i) => {
      const name = names[i];
      const scale = scaleOf(t.ys);
      const y0 = cs[i].fn(0);
      const intercept = !big(y0)
        ? null
        : onRoot(t, 0, 1e-9 * span) && dust(y0, scale) === 0
          ? 0
          : flat(t)
            ? level(y0, i)
            : clean(y0, 0, scale, i);
      for (const r of t.roots) marks.push({ kind: 'root', curve: name, x: r.x, y: 0, on: i });
      if (intercept !== null && inside)
        marks.push({ kind: 'intercept', curve: name, x: 0, y: intercept, on: i });
      for (const e of t.turns)
        if (big(e.y)) {
          const y =
            onRoot(t, e.x, (0.1 * span) / n, true) && Math.abs(e.y) <= 1e-9 * scale
              ? 0
              : clean(e.y, e.x, scale, i);
          marks.push({ kind: e.kind, curve: name, x: e.x, y, on: i });
        }
      for (const g of t.gaps) marks.push({ kind: g.kind, curve: name, x: g.x, y: null, on: i });
      const ys = [...t.ys.filter(big), ...t.turns.map((e) => e.y).filter(big)];
      if (!ys.length) notes.push(`${name} has no values in this range.`);
      if (t.flat) notes.push(`${name} is zero over a stretch.`);
      cut ||= t.cut;
      return {
        curve: name,
        intercept,
        lowest: ys.length ? Math.min(...ys) : null,
        highest: ys.length ? Math.max(...ys) : null,
        roots: t.roots.length,
      };
    });

    let crossings = 0;
    let left = pairs;
    for (let i = 0; i < cs.length; i++)
      for (let j = i + 1; j < cs.length; j++) {
        const [A, B] = [traced[i], traced[j]];
        const diff = A.ys.map((y, k) => y - B.ys[k]);
        const size = Math.max(scaleOf(A.ys), scaleOf(B.ys));
        const name = `(${clip(names[i], 24)}) and (${clip(names[j], 24)})`;
        left--;
        if (
          diff.some(Number.isFinite) &&
          diff.every(
            (d, k) =>
              !Number.isFinite(d) ||
              (Math.abs(d) <= 1e-12 * size &&
                (d === 0 ||
                  Math.abs(d) <= 1e-12 * Math.max(Math.abs(A.ys[k]), Math.abs(B.ys[k])) ||
                  Math.abs(d) <= 1e-12 * Math.max(terms[i](A.xs[k]), terms[j](A.xs[k])))),
          )
        ) {
          notes.push(`(${names[i]}) and (${names[j]}) coincide in this range.`);
          continue;
        }
        const share = meter.left / (left + 1);
        const scan = findRoots((x) => cs[i].fn(x) - cs[j].fn(x), A.xs, diff, {
          most: 12,
          tol: 1e-12,
          meter,
          reserve: meter.left - share + 200,
          noise: (x) => Math.min(size, Math.max(terms[i](x), terms[j](x))),
          local: true,
        });
        cut ||= scan.cut;
        for (const r of scan.roots) {
          const still = flat(B) ? j : flat(A) ? i : -1;
          const y = still >= 0 ? level(traced[still].ys[0], still) : cs[i].fn(r.x);
          if (!big(y)) continue;
          crossings++;
          // A crossing that sits on a root of either curve is on the axis.
          const k = cell(r.x);
          const near = Math.max(
            0,
            ...[A.ys[k], A.ys[k + 1], B.ys[k], B.ys[k + 1]].filter(big).map(Math.abs),
          );
          const soft = r.kind === 'touching';
          const reach = (soft ? 0.1 : 1e-4) * (span / n);
          // A level curve off the axis keeps its height.
          const axis =
            still < 0 &&
            (onRoot(A, r.x, reach) || onRoot(B, r.x, reach)) &&
            Math.abs(y) <= (soft ? 1e-6 : 1e-5) * near;
          const shown = still >= 0 ? y : axis ? 0 : clean(clean(y, r.x, size, i), r.x, size, j);
          marks.push({ kind: 'crossing', curve: name, x: r.x, y: shown, on: i });
        }
      }
    if (cut || meter.spent) notes.push('Some points were left out. Zoom in to see them all.');

    const rank = Object.keys(KINDS);
    marks.sort((p, q) => rank.indexOf(p.kind) - rank.indexOf(q.kind) || p.x - q.x);
    if (marks.length > MOST) notes.push(`Only the first ${MOST} points are listed.`);
    const kept = marks.slice(0, MOST);

    let [y0, y1] = windowOf(traced);
    if (yFrom !== null) y0 = yFrom;
    if (yTo !== null) y1 = yTo;
    if (yFrom !== null && yTo === null && y1 <= y0) y1 = y0 + (Math.abs(y0) || 1);
    if (yTo !== null && yFrom === null && y1 <= y0) y0 = y1 - (Math.abs(y1) || 1);
    const hgt = y1 - y0;
    const hold = (y: number) => Math.max(y0 - hgt, Math.min(y1 + hgt, y));
    const sx = (x: number) => (span < 1e-3 * Math.abs(from) ? x : short(x));

    const drawing: Json = {
      x: [from, to],
      y: [y0, y1],
      names,
      pieces: traced.map((t) =>
        t.pieces.map((p) => p.flatMap(([x, y]) => [sx(x), short(hold(y))])),
      ),
      on: kept.map((m) => m.on),
    };

    const every = Math.ceil(n / 160);
    const samples = [];
    for (let k = 0; k <= n; k += every) {
      const cell = (i: number) => {
        const y = traced[i]?.ys[k];
        return y !== undefined && y >= y0 - hgt * 0.01 && y <= y1 + hgt * 0.01 ? y : null;
      };
      samples.push({ x: traced[0].xs[k], y1: cell(0), y2: cell(1), y3: cell(2), y4: cell(3) });
    }

    const roots = traced.reduce((s, t) => s + t.roots.length, 0);
    const turns = traced.reduce((s, t) => s + t.turns.length, 0);
    const bits: string[] = [];
    if (crossings) bits.push(plural(crossings, 'crossing'));
    if (roots) bits.push(plural(roots, 'root'));
    if (turns) bits.push(plural(turns, 'turning point'));
    const poles = traced.reduce((s, t) => s + t.gaps.filter((g) => g.kind === 'pole').length, 0);
    const jumps = traced.reduce((s, t) => s + t.gaps.length, 0) - poles;
    if (poles) bits.push(plural(poles, 'asymptote'));
    if (!bits.length && jumps) bits.push(plural(jumps, 'jump'));
    return {
      summary: bits.length ? bits.join(', ') : 'No roots or crossings',
      points: kept.map(({ kind, curve, x, y }) => ({ kind, curve, x, y })),
      curves: rows,
      note: notes.length ? clip(notes.join(' '), 600) : null,
      rootCount: roots,
      crossingCount: crossings,
      variable: v,
      drawing: drawing as Record<string, Json>,
      samples,
    };
  },
  checks: {
    'Points lie inside the range': (o, i) =>
      o.points.every(
        (p) => p.x >= i.from - 1e-9 * (i.to - i.from) && p.x <= i.to + 1e-9 * (i.to - i.from),
      ),
    'Roots sit on the x axis': (o) => o.points.every((p) => p.kind !== 'root' || p.y === 0),
    'Lowest is not above highest': (o) =>
      o.curves.every((c) => c.lowest === null || c.highest === null || c.lowest <= c.highest),
    'One row per curve': (o, i) => o.curves.length === i.expressions.filter((e) => e.trim()).length,
  },
  probes: [
    { expressions: ['tan(x)', 'sin(3x)', 'floor(x)', '1/(x^2-4)'], from: -20, to: 20 },
    { expressions: ['sin(x)', 'cos(x)', 'sin(2x)', 'cos(3x)'], from: -50, to: 50 },
    {
      expressions: [1, 2, 3, 4].map(
        (k) => `sin(${k}x)+cos(${k + 1}x)*exp(-x/50)+atan(x)+sqrt(abs(x-${k}))+sin(${k + 5}x)/3`,
      ),
      from: -30,
      to: 30,
    },
    { expressions: ['exp(x)', 'x^50'], from: -1e12, to: 1e12 },
    { expressions: ['mod(x, 0.1)', 'round(sin(40x))'], from: 0, to: 10 },
    {
      expressions: ['sin(x)', 'cos(x)', 'sin(2x)', 'cos(3x)'].map((s) => `${s}*1e-20+exp(x)`),
      from: -100,
      to: 40,
    },
  ],
  examples: [
    {
      title: 'A cubic and a parabola',
      inputs: { expressions: ['x^3/3 - x', '1 - x^2/2'], from: -2.8, to: 2.8 },
      outputs: {
        crossingCount: 3,
        rootCount: 5,
        points: [
          {
            kind: 'crossing',
            curve: '(x^3/3 - x) and (1 - x^2/2)',
            x: -2.2413064596612937,
            y: -1.5117273230597212,
          },
          { kind: 'crossing', x: -0.8442084331402399, y: 0.6436560607074506 },
          { kind: 'crossing', x: 1.585514892801533, y: -0.2569287376477283 },
          { kind: 'root', x: -1.7320508075688772 },
          { kind: 'root', x: -Math.SQRT2 },
          { kind: 'root', x: 0 },
          { kind: 'root', x: Math.SQRT2 },
          { kind: 'root', x: 1.7320508075688772 },
          { kind: 'intercept', y: 0 },
          { kind: 'intercept', y: 1 },
          { kind: 'max', x: -1, y: 2 / 3 },
          { kind: 'max', x: 0, y: 1 },
          { kind: 'min', x: 1, y: -2 / 3 },
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'Damped oscillation',
      inputs: { expressions: ['f(t) = exp(-0.3t) cos(2t)'], from: 0.5, to: 6 },
      outputs: {
        variable: 't',
        points: [
          { kind: 'root', x: 0.7853981633974483 },
          { kind: 'root', x: 2.356194490192345 },
          { kind: 'root', x: 3.9269908169872414 },
          { kind: 'root', x: 5.497787143782138 },
          { kind: 'max', x: 3.0671476797850445, y: 0.39405309952262385 },
          { kind: 'min', x: 1.496351352990148, y: -0.6312642588537856 },
          { kind: 'min', x: 4.637944006579941, y: -0.24597914908937143 },
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'Bell curve crossing a parabola',
      inputs: { expressions: ['exp(-x^2)', 'x^2/2'], from: 0.2, to: 3, extrema: false },
      outputs: {
        points: [{ kind: 'crossing', x: 0.9233663964070413, y: 0.4263027510068627 }],
      },
      tolerance: 1e-8,
    },
    {
      title: 'Tangent with asymptotes',
      inputs: { expressions: ['tan(x)'], from: -2.5, to: 2.5, yFrom: -5, yTo: 5 },
      outputs: {
        points: [
          { kind: 'root', x: 0 },
          { kind: 'intercept', y: 0 },
          { kind: 'pole', x: -Math.PI / 2, y: null },
          { kind: 'pole', x: Math.PI / 2, y: null },
        ],
      },
      tolerance: 1e-8,
    },
    {
      title: 'Staircase',
      inputs: { expressions: ['floor(x) + 0.5'], from: 0.5, to: 2.5 },
      outputs: {
        points: [
          { kind: 'jump', x: 1 },
          { kind: 'jump', x: 2 },
        ],
      },
      tolerance: 1e-8,
    },
    {
      title: 'Lowest point with a constant',
      inputs: { expressions: ['x + k/x'], from: 0.5, to: 8, constants: 'k = 4' },
      outputs: { points: [{ kind: 'min', x: 2, y: 4 }] },
      tolerance: 1e-6,
    },
  ],
  refusals: [
    { inputs: { expressions: ['ln(x)'], from: -5, to: -1 }, message: 'Nothing to draw' },
    { inputs: { expressions: ['x', 'x +'], from: 0, to: 1 }, message: 'Line 2' },
    { inputs: { expressions: ['x', 't'], from: 0, to: 1 }, message: 'Only one variable' },
  ],
});
