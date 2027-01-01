import { check, defineFormula, f, formatNumber } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';

const MAX = 1e12;
const keyOf = (s: string) => s.trim().toLowerCase();
const better = { higher: 'Higher is better', lower: 'Lower is better' };

function names(list: string[], what: string, field: string) {
  const seen = new Map<string, number>();
  const out = list.map((raw, i) => {
    const n = raw.trim();
    check(n, `Give ${what} ${i + 1} a name.`, field);
    check(!seen.has(keyOf(n)), `The name "${n}" is used twice. Give each ${what} its own.`, field);
    seen.set(keyOf(n), i);
    return n;
  });
  return { out, seen };
}

type Edge = { t: number; who: number; far: number } | null;

const crit = (criterion: string, weight: number, direction: 'higher' | 'lower' = 'higher') => ({
  criterion,
  weight,
  direction,
});

const vendors = {
  columns: ['Price', 'Features', 'Support', 'Setup weeks'],
  labels: ['Northwind', 'Contoso', 'Fabrikam', 'Tailspin'],
  rows: [
    [1200, 8, 8, 3],
    [900, 6, 6, 2],
    [1600, 9, 9, 6],
    [1100, 6, 7, 5],
  ],
};
const vendorCriteria = [
  crit('Price', 35, 'lower'),
  crit('Features', 30),
  crit('Support', 20),
  crit('Setup weeks', 15, 'lower'),
];

const wide = Array.from({ length: 20 }, (_, j) => `C${j}`);

export default defineFormula({
  title: 'Weighted decision matrix',
  summary:
    'Ranks options by weighted criteria and shows how far each weight can move before the winner changes.',
  about:
    'Each option gets a weighted sum over the criteria, and weights are scaled to total 100%. "Worst to best" puts the worst option on each criterion at 0 and the best at 100. "Ratio to best" divides by the best value, or divides the lowest value by each value when lower is better. Both depend on which options are listed, and a criterion where all options are equal scores 100. "As entered" uses your numbers unchanged and needs higher to be better everywhere. For robustness, one weight moves at a time while the others keep their proportions. Each limit is the weight where a rival draws level; past it the rival wins. A blank limit means the winner holds all the way to 0% or 100%. In a tie, limits describe the first listed option.',
  tags: [
    'decision matrix',
    'weighted scoring',
    'weighted sum model',
    'pugh matrix',
    'multi-criteria',
    'vendor selection',
    'sensitivity analysis',
    'decision analysis',
    'weights',
    'which option should i choose',
  ],
  equation:
    'score = Σ wⱼ × vⱼ, with wⱼ = weight ÷ Σ weights\nworst to best: v = (x − min) ÷ (max − min), or (max − x) ÷ (max − min)\nratio to best: v = x ÷ max, or min ÷ x\nlimit: the t where t·vⱼ + (1 − t)·rest ties the winner and a rival',
  sources: [
    { title: 'Triantaphyllou, Multi-Criteria Decision Making Methods: A Comparative Study, 2000' },
    {
      title:
        'Triantaphyllou and Sánchez, A sensitivity analysis approach for some deterministic multi-criteria decision-making methods, Decision Sciences, 1997',
      url: 'https://doi.org/10.1111/j.1540-5915.1997.tb01306.x',
    },
    {
      title: 'Weighted sum model (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Weighted_sum_model',
    },
  ],
  inputs: {
    scores: f.grid({
      label: 'Options and scores',
      help: 'One row per option and one column per criterion. Enter raw values such as prices or ratings.',
      of: f.number({ label: 'Value', min: -MAX, max: MAX }),
      labels: true,
      min: 2,
      max: 50,
      minColumns: 1,
      maxColumns: 20,
    }),
    criteria: f.table({
      label: 'Criteria',
      help: 'One row per column above, matched by name. Weights can be percentages or any relative numbers.',
      min: 1,
      max: 20,
      columns: {
        criterion: f.text({ label: 'Criterion', maxLength: 80 }),
        weight: f.number({ label: 'Weight', min: 0, max: 1e9 }),
        direction: f.choice({ label: 'Direction', options: better, default: 'higher' }),
      },
    }),
    scaling: f.choice({
      label: 'How to scale values',
      help: 'Use "As entered" only when every criterion is already on the same scale.',
      options: {
        range: 'Worst to best (0 to 100)',
        ratio: 'Ratio to best (0 to 100)',
        raw: 'As entered',
      },
      default: 'range',
    }),
  },
  outputs: {
    winner: f.text({ label: 'Top option' }),
    topScore: f.number({ label: 'Score' }),
    margin: f.number({ label: 'Lead over second place' }),
    robustness: f.text({ label: 'Robustness' }),
    ranking: f.table({
      label: 'Ranking',
      columns: {
        rank: f.integer({ label: 'Rank' }),
        option: f.text({ label: 'Option' }),
        score: f.number({ label: 'Score' }),
        behind: f.number({ label: 'Behind leader' }),
      },
    }),
    stability: f.table({
      label: 'How far each weight can move',
      help: 'The weight range in which the top option stays on top. Blank means no limit on that side.',
      columns: {
        criterion: f.text({ label: 'Criterion' }),
        weight: f.percent({ label: 'Weight now', decimals: 1 }),
        lower: f.optional(f.percent({ label: 'Lower limit', decimals: 1 })),
        below: f.optional(f.text({ label: 'Wins below' })),
        upper: f.optional(f.percent({ label: 'Upper limit', decimals: 1 })),
        above: f.optional(f.text({ label: 'Wins above' })),
      },
    }),
    smallestShift: f.hidden(
      f.optional(f.number({ label: 'Smallest decisive weight shift (points)' })),
    ),
    scaled: f.grid({
      label: 'Scaled values',
      labels: true,
      of: f.number({ label: 'Scaled value' }),
    }),
    csv: f.code({ label: 'Ranking as CSV', syntax: 'csv', maxLength: 50000 }),
  },
  chart: { type: 'bar', table: 'ranking', x: 'option', y: ['score'], title: 'Weighted scores' },
  compute: ({ scores, criteria, scaling }) => {
    const opts = names(scores.labels ?? [], 'option', 'scores').out;
    const cols = names(scores.columns, 'criterion', 'scores');
    const given = names(
      criteria.map((c) => c.criterion),
      'criterion',
      'criteria',
    );
    given.out.forEach((n) => {
      check(
        cols.seen.has(keyOf(n)),
        `"${n}" is not a column in the scores. Columns are: ${cols.out.slice(0, 8).join(', ')}.`,
        'criteria',
      );
    });
    const spec = cols.out.map((n) => {
      const i = given.seen.get(keyOf(n));
      check(i !== undefined, `Add a weight for "${n}" to the criteria.`, 'criteria');
      return criteria[i];
    });
    const total = spec.reduce((t, c) => t + c.weight, 0);
    check(total > 0, 'Give at least one criterion a weight above zero.', 'criteria');
    const w = spec.map((c) => c.weight / total);
    const n = opts.length;
    const m = w.length;

    const V: number[][] = opts.map(() => new Array(m).fill(0));
    for (let j = 0; j < m; j++) {
      const lower = spec[j].direction === 'lower';
      const col = scores.rows.map((r) => r[j]);
      const lo = Math.min(...col);
      const hi = Math.max(...col);
      const name = cols.out[j];
      if (scaling === 'raw') {
        check(
          !lower,
          `"As entered" needs higher to be better, but "${name}" is lower is better. Pick another scaling or reverse those values.`,
          'scaling',
        );
        for (let i = 0; i < n; i++) V[i][j] = col[i];
        continue;
      }
      if (scaling === 'ratio') {
        check(
          lower ? lo > 0 : lo >= 0,
          lower
            ? `"Ratio to best" needs values above zero for "${name}". Use "Worst to best" instead.`
            : `"Ratio to best" needs values of zero or more for "${name}". Use "Worst to best" instead.`,
          'scaling',
        );
      }
      for (let i = 0; i < n; i++) {
        const x = col[i];
        let v = 1;
        if (hi > lo) {
          if (scaling === 'range') v = (lower ? hi - x : x - lo) / (hi - lo);
          else v = lower ? lo / x : x / hi;
        }
        V[i][j] = v * 100;
      }
    }

    let size = 0;
    for (const r of V) for (const v of r) size = Math.max(size, Math.abs(v));
    const eps = 1e-10 * size;
    const S = V.map((r) => r.reduce((t, v, j) => t + w[j] * v, 0));

    const order = opts.map((_, i) => i).sort((a, b) => S[b] - S[a] || a - b);
    // Group near-equal scores so ties share a rank and keep their input order.
    const ranked: number[] = [];
    const rank: number[] = [];
    for (let a = 0; a < n; ) {
      let b = a + 1;
      while (b < n && S[order[a]] - S[order[b]] <= eps) b++;
      for (const i of order.slice(a, b).sort((x, y) => x - y)) {
        ranked.push(i);
        rank.push(a + 1);
      }
      a = b;
    }
    const top = ranked[0];
    const ties = rank.filter((r) => r === 1).length;
    const gap = (k: number) => (rank[k] === 1 ? 0 : S[top] - S[ranked[k]]);
    const ranking = ranked.map((i, k) => ({
      rank: rank[k],
      option: opts[i],
      score: S[i],
      behind: gap(k),
    }));

    let shift = Infinity;
    let shiftText = '';
    const tEps = 1e-12;
    const stability =
      m < 2
        ? []
        : cols.out.map((criterion, j) => {
            let others = 0;
            for (let k = 0; k < m; k++) if (k !== j) others += spec[k].weight;
            const t0 = w[j];
            let lo: Edge = null;
            let hi: Edge = null;
            if (others > 0) {
              const rest = V.map((r) => {
                let t = 0;
                for (let k = 0; k < m; k++) if (k !== j) t += (spec[k].weight / others) * r[k];
                return t;
              });
              for (let i = 0; i < n; i++) {
                if (i === top) continue;
                const d0 = rest[top] - rest[i];
                const d1 = V[top][j] - V[i][j];
                if (d0 < -eps && d1 > d0) {
                  const t = Math.min(t0, Math.max(0, d0 / (d0 - d1)));
                  if (!lo || t > lo.t + tEps || (Math.abs(t - lo.t) <= tEps && d0 < lo.far))
                    lo = { t, who: i, far: d0 };
                }
                if (d1 < -eps && d0 > d1) {
                  const t = Math.max(t0, Math.min(1, d0 / (d0 - d1)));
                  if (!hi || t < hi.t - tEps || (Math.abs(t - hi.t) <= tEps && d1 < hi.far))
                    hi = { t, who: i, far: d1 };
                }
              }
            }
            for (const e of [lo, hi]) {
              if (e && Math.abs(e.t - t0) < shift) {
                shift = Math.abs(e.t - t0);
                const pts = formatNumber(shift * 100, shift < 0.001 ? undefined : { decimals: 1 });
                const move = `${e === lo ? 'Lowering' : 'Raising'} "${criterion}"`;
                shiftText =
                  ties > 1
                    ? `${move} lets ${opts[e.who]} pull ahead of ${opts[top]}`
                    : `${move} by ${pts} points lets ${opts[e.who]} catch up`;
              }
            }
            return {
              criterion,
              weight: t0 * 100,
              lower: lo ? lo.t * 100 : null,
              below: lo ? opts[lo.who] : null,
              upper: hi ? hi.t * 100 : null,
              above: hi ? opts[hi.who] : null,
            };
          });

    let robustness: string;
    if (m < 2) robustness = 'Only one criterion, so weights have no effect';
    else if (spec.filter((c) => c.weight > 0).length === 1)
      robustness = 'One criterion holds all the weight, so there are no other proportions to keep';
    else if (ties > 1)
      robustness =
        shift < Infinity
          ? `Tied at the top. ${shiftText}`
          : 'Tied at the top, and no single weight change separates them';
    else if (shift < Infinity) robustness = shiftText;
    else robustness = 'No change to a single weight unseats the winner';

    const r = (x: number) => Number(x.toPrecision(12));
    return {
      winner:
        ties === 1
          ? opts[top]
          : ties === 2
            ? `Tie: ${opts[top]} and ${opts[ranked[1]]}`
            : `Tie among ${ties} options`,
      topScore: S[top],
      margin: gap(1),
      robustness,
      ranking,
      stability,
      smallestShift: shift < Infinity ? shift * 100 : null,
      scaled: { columns: cols.out, labels: opts, rows: V },
      csv: writeCsv([
        ['Rank', 'Option', 'Score', 'Behind leader'],
        ...ranking.map((x) => [x.rank, x.option, r(x.score), r(x.behind)]),
      ]),
    };
  },
  checks: {
    'Ranking runs from best to worst': (o) =>
      o.ranking.every((x, i) => i === 0 || x.rank >= o.ranking[i - 1].rank),
    'Limits bracket the current weight': (o) =>
      o.stability.every(
        (s) =>
          (s.lower === null || s.lower <= s.weight + 1e-9) &&
          (s.upper === null || s.upper >= s.weight - 1e-9),
      ),
  },
  probes: [
    {
      scores: {
        columns: wide,
        labels: Array.from({ length: 50 }, (_, i) => `O${i}`),
        rows: Array.from({ length: 50 }, (_, i) =>
          wide.map((_, j) => ((i * 31 + j * 17) % 97) + 1),
        ),
      },
      criteria: wide.map((c, j) => crit(c, j + 1, j % 2 ? 'lower' : 'higher')),
    },
    {
      scores: {
        columns: ['A', 'B'],
        labels: ['X', 'Y'],
        rows: [
          [MAX, -MAX],
          [-MAX, MAX],
        ],
      },
      criteria: [crit('A', 1e-9), crit('B', 1e9)],
    },
  ],
  examples: [
    {
      title: 'Choosing a software vendor',
      inputs: { scores: vendors, criteria: vendorCriteria },
      outputs: {
        winner: 'Northwind',
        topScore: 64.583333,
        margin: 14.583333,
        ranking: [
          { option: 'Northwind', rank: 1 },
          { option: 'Contoso', rank: 2, score: 50 },
          { option: 'Fabrikam', rank: 2, score: 50 },
          { option: 'Tailspin', rank: 4, score: 35.416667 },
        ],
        stability: [
          { lower: 12.727273, below: 'Fabrikam', upper: 51.502591, above: 'Contoso' },
          { lower: 10.4, below: 'Contoso', upper: 51.304348, above: 'Fabrikam' },
          { lower: null, upper: 44.347826, above: 'Fabrikam' },
          { lower: null, upper: 46.315789, above: 'Contoso' },
        ],
      },
    },
    {
      title: 'Laptops by ratio to the best',
      inputs: {
        scores: {
          columns: ['Price', 'Battery hours', 'Weight kg'],
          labels: ['Laptop A', 'Laptop B', 'Laptop C'],
          rows: [
            [1000, 12, 1.5],
            [1250, 16, 1.25],
            [800, 10, 1.6],
          ],
        },
        criteria: [
          crit('Price', 50, 'lower'),
          crit('Battery hours', 30),
          crit('Weight kg', 20, 'lower'),
        ],
        scaling: 'ratio',
      },
      outputs: {
        winner: 'Laptop C',
        topScore: 84.375,
        ranking: [{ score: 84.375 }, { score: 82 }, { score: 79.166667 }],
        smallestShift: 3.531599,
        stability: [
          { lower: 46.468401, below: 'Laptop B', upper: null },
          { lower: null, upper: 34.169279 },
          { lower: null, upper: 27.835052 },
        ],
      },
    },
    {
      title: 'Textbook weighted sum with a tie',
      inputs: {
        scores: {
          columns: ['C1', 'C2', 'C3', 'C4'],
          labels: ['A1', 'A2', 'A3'],
          rows: [
            [25, 20, 15, 30],
            [10, 30, 20, 30],
            [30, 10, 30, 10],
          ],
        },
        criteria: [crit('C1', 0.2), crit('C2', 0.15), crit('C3', 0.4), crit('C4', 0.25)],
        scaling: 'raw',
      },
      outputs: {
        winner: 'Tie: A2 and A3',
        ranking: [{ score: 22 }, { score: 22 }, { option: 'A1', score: 21.5 }],
      },
    },
    {
      title: 'Store sites on two criteria',
      inputs: {
        scores: {
          columns: ['Foot traffic', 'Rent'],
          labels: ['Site 1', 'Site 2', 'Site 3'],
          rows: [
            [500, 3000],
            [800, 4200],
            [650, 3600],
          ],
        },
        criteria: [crit('Foot traffic', 3), crit('Rent', 2, 'lower')],
      },
      outputs: {
        winner: 'Site 2',
        topScore: 60,
        smallestShift: 10,
        stability: [
          { weight: 60, lower: 50, below: 'Site 1' },
          { weight: 40, upper: 50, above: 'Site 1' },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { scores: vendors, criteria: vendorCriteria.slice(1) },
      message: 'Add a weight for "Price"',
    },
    {
      inputs: { scores: vendors, criteria: vendorCriteria, scaling: 'raw' },
      message: 'needs higher to be better',
    },
  ],
});
