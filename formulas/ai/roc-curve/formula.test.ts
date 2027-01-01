import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const csv = (rows: [number | string, number][]) => rows.map((r) => r.join(',')).join('\n');

/** AUC by comparing every pair, and average precision by trying every threshold. */
function brute(rows: [number, number][]) {
  const pos = rows.filter((r) => r[0]).map((r) => r[1]);
  const neg = rows.filter((r) => !r[0]).map((r) => r[1]);
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += p > n ? 1 : p === n ? 0.5 : 0;
  let ap = 0;
  for (const t of new Set(pos)) {
    const flagged = rows.filter((r) => r[1] >= t);
    const tp = flagged.filter((r) => r[0]).length;
    const here = pos.filter((p) => p === t).length;
    ap += (here / pos.length) * (tp / flagged.length);
  }
  return { auc: wins / (pos.length * neg.length), ap };
}

describe('roc curve', () => {
  it('matches brute force with many ties, in any row order', () => {
    const rnd = seeded(11);
    for (let trial = 0; trial < 20; trial++) {
      const rows: [number, number][] = [
        [1, 3],
        [0, 3],
      ];
      for (let i = 0; i < 40; i++) rows.push([rnd() < 0.4 ? 1 : 0, Math.floor(rnd() * 6)]);
      const want = brute(rows);
      const a = run(formula, { data: csv(rows) });
      const b = run(formula, { data: csv([...rows].reverse()) });
      expect(a.auc).toBeCloseTo(want.auc, 12);
      expect(a.averagePrecision).toBeCloseTo(want.ap, 12);
      expect(b).toEqual(a);
      expect(a.thresholds.length).toBe(new Set(rows.map((r) => r[1])).size);
    }
  });

  it('draws the precision-recall steps over the average precision', () => {
    const o = run(formula, formula.spec.examples[0].inputs as any);
    let area = 0;
    for (let k = 1; k < o.pr.length; k++)
      area += ((o.pr[k].recall - o.pr[k - 1].recall) * o.pr[k].precision) / 1e4;
    expect(area).toBeCloseTo(o.averagePrecision, 4);
  });

  it('is unchanged by rescaling and shifting scores', () => {
    const rows: [number, number][] = [
      [1, 5],
      [0, 5],
      [1, 4],
      [0, 2],
      [1, 3],
      [0, 1],
    ];
    const a = run(formula, { data: csv(rows) });
    for (const k of [1e-12, 1e12]) {
      const b = run(formula, { data: csv(rows.map(([y, s]) => [y, (s - 3) * k])) });
      expect(b.auc).toBe(a.auc);
      expect(b.aucLow).toBeCloseTo(a.aucLow, 12);
      expect(Math.abs(b.threshold / k + 3 - a.threshold)).toBeLessThan(1e-9);
    }
  });

  it('handles constant scores and perfect separation', () => {
    const flat = run(formula, { data: '1,2\n0,2\n1,2\n0,2' });
    expect(flat.auc).toBe(0.5);
    expect(flat.averagePrecision).toBe(0.5);
    expect(flat.aucLow).toBeNull();
    expect(flat.note).toContain('same score');
    const perfect = run(formula, { data: '1,9\n1,8\n0,2\n0,1' });
    expect(perfect.auc).toBe(1);
    expect(perfect.threshold).toBe(8);
    expect(perfect.aucHigh).toBeNull();
    const two = run(formula, { data: '1,0\n0,1' });
    expect(two.auc).toBe(0);
    expect(two.note).toContain('backward');
  });

  it('reads other layouts and labels', () => {
    const want = 0.75;
    for (const data of [
      '0.1,0\n0.4,0\n0.35,1\n0.8,1',
      'score,label\n0.1,0\n0.4,0\n0.35,1\n0.8,1',
      'id,y_true,prob\n7,false,0.1\n8,false,0.4\n9,true,0.35\n10,true,0.8',
      'no\t0.1\nno\t0.4\nyes\t0.35\nyes\t0.8',
      '-1 0.1\n-1 0.4\n1 0.35\n1 0.8',
      'a;b\n0;0.1\n0;0.4\n1;0.35\n1;0.8',
    ])
      expect(run(formula, { data }).auc).toBe(want);
    const odd = '__proto__,0.8\nconstructor,0.1\n__proto__,0.35\nconstructor,0.4';
    expect(run(formula, { data: odd, positiveLabel: '__proto__' }).auc).toBe(want);
  });

  it('finds the right columns among extras and reports them', () => {
    const y = [0, 0, 0, 1, 1, 1, 0, 1];
    const hard = [0, 1, 0, 0, 1, 1, 0, 1];
    const prob = [0.1, 0.6, 0.3, 0.4, 0.8, 0.9, 0.2, 0.7];
    const table = (cols: Record<string, (number | string)[]>) =>
      [
        Object.keys(cols).join(','),
        ...y.map((_, i) =>
          Object.values(cols)
            .map((c) => c[i])
            .join(','),
        ),
      ].join('\n');
    const id = y.map((_, i) => i + 1);
    const cases: [Record<string, (number | string)[]>, string, string][] = [
      [{ y_true: y, y_pred: hard, y_prob: prob }, 'y_true', 'y_prob'],
      [{ pred_prob: prob, pred_label: hard, true_label: y }, 'true_label', 'pred_prob'],
      [{ id, label: y, value: prob }, 'label', 'value'],
      [{ customer_id: id, label: y, model_out: prob }, 'label', 'model_out'],
      [{ is_test: hard, label: y, score: prob }, 'label', 'score'],
      [
        { gender: y.map((_, i) => (i % 2 ? 'M' : 'F')), churned: y, score: prob },
        'churned',
        'score',
      ],
      [{ gender: y.map((_, i) => (i % 2 ? 'M' : 'F')), left: y, score: prob }, 'left', 'score'],
      [{ prediction: hard, actual: y, predicted_value: prob }, 'actual', 'predicted_value'],
      [{ target: y, proba_0: prob.map((p) => 1 - p), proba_1: prob }, 'target', 'proba_1'],
      [{ predScore: prob, trueLabel: y, fold: hard }, 'trueLabel', 'predScore'],
    ];
    for (const [cols, l, sc] of cases) {
      const o = run(formula, { data: table(cols) });
      expect(o.auc).toBe(0.9375);
      expect(o.columnsUsed).toBe(`Label “${l}” (positive: 1), score “${sc}”`);
    }
    expect(run(formula, { data: table({ score: prob, label: y }) }).columnsUsed).toContain(
      'Label “label”',
    );
    expect(run(formula, { data: csv(y.map((v, i) => [v, prob[i]])) }).columnsUsed).toContain(
      'score column 2',
    );
    expect(refusal(formula, { data: table({ label: y, score_a: prob, score_b: prob }) })).toContain(
      'Several columns could be the score',
    );
    expect(refusal(formula, { data: table({ label: y, a: prob, b: id }) })).toContain(
      'Several columns',
    );
    expect(refusal(formula, { data: table({ a: y, b: hard, score: prob }) })).toContain(
      'Several columns could be the label',
    );
  });

  it('lets the values of two columns outrank their names', () => {
    const rows = [
      [0, 0.1],
      [0, 0.4],
      [1, 0.3],
      [1, 0.8],
      [1, 0.9],
    ];
    const heads = [
      'retained,p_churn',
      'output,chol',
      'decision,gpa',
      'died,expected',
      'status,response',
      'repaid,p_default',
      'signup,conversion_rate',
      'cancer,malignant',
      'score,label',
      'label,1',
      'y,age',
      'is_fraud,yes',
    ];
    for (const h of heads) {
      const [l, sc] = h.split(',');
      const o = run(formula, { data: [h, ...rows.map((r) => r.join(','))].join('\n') });
      expect(o.auc).toBeCloseTo(5 / 6);
      const back = run(formula, {
        data: [`${sc},${l}`, ...rows.map((r) => `${r[1]},${r[0]}`)].join('\n'),
      });
      expect(back.auc).toBeCloseTo(5 / 6);
      expect(back.columnsUsed).toContain(`Label “${l}”`);
    }
    // When both orders work, the names decide.
    const hard = run(formula, { data: 'pred,actual\n0,0\n1,0\n1,1\n1,1' });
    expect(hard.columnsUsed).toContain('Label “actual”');
  });

  it('recognizes numbered scores and prefers the exact name on a tie', () => {
    const rows = [
      [0, 0.1, 0],
      [0, 0.4, 1],
      [1, 0.3, 0],
      [1, 0.8, 1],
      [1, 0.9, 1],
    ];
    const table = (h: string, f: (r: number[]) => number[]) =>
      [h, ...rows.map((r) => f(r).join(','))].join('\n');
    for (const n of ['prob1', 'proba1', 'score1'])
      expect(run(formula, { data: table(`y_true,${n},y_pred`, (r) => r) }).auc).toBeCloseTo(5 / 6);
    const sides = table('label,prob_true,prob_false', ([y, p]) => [y, p, 1 - p]);
    expect(run(formula, { data: sides }).auc).toBeCloseTo(5 / 6);
    const tie = table('label,probability,score', ([y, p]) => [y, 1 - p, p]);
    expect(run(formula, { data: tie }).auc).toBeCloseTo(5 / 6);
    const two = table('actual,label,score', ([y, p]) => [1 - y, y, p]);
    expect(run(formula, { data: two }).auc).toBeCloseTo(5 / 6);
  });

  it('covers thresholds at the edges', () => {
    const data = '0,0.9\n1,0.8\n0,0.5\n1,0.4';
    const none = run(formula, { data, rule: 'fpr', maxFpr: 10 });
    expect(none.threshold).toBeNull();
    expect(none.confusion).toEqual([]);
    const above = run(formula, { data, rule: 'custom', cutoff: 5 });
    expect(above.precision).toBeNull();
    expect(above.recall).toBe(0);
    const below = run(formula, { data, rule: 'custom', cutoff: -5 });
    expect(below.recall).toBe(100);
    expect(run(formula, { data, rule: 'cost', missCost: 0.1 }).note).toContain('flagging nothing');
  });

  it('thins long curves but keeps the chosen point', () => {
    const rnd = seeded(5);
    const rows: [number, number][] = Array.from({ length: 2000 }, (_, i) => [
      i % 2,
      rnd() + (i % 2) * 0.3,
    ]);
    const o = run(formula, { data: csv(rows) });
    expect(o.auc).toBeCloseTo(brute(rows).auc, 10);
    expect(o.thresholds.some((t: any) => t.threshold === o.threshold)).toBe(true);
    expect(o.roc.filter((p: any) => p.chosen !== null).length).toBe(1);
    expect(o.pr.filter((p: any) => p.chosen !== null).length).toBe(1);
  });

  it('refuses unusable data', () => {
    expect(refusal(formula, { data: ' ' })).toContain('one row per case');
    expect(refusal(formula, { data: '1,2,3\n0,1,2' })).toContain('header row');
    expect(refusal(formula, { data: '1,a\n0,b\n1,0.5' })).toContain('isn’t a number');
    expect(refusal(formula, { data: '1,0.1\n0,0.2\n2,0.3' })).toContain('exactly two labels');
    expect(refusal(formula, { data: '1,0.1\n0,0.2', positiveLabel: 'x' })).toContain('No case');
    expect(refusal(formula, { data: '1,1e300\n0,0.2' })).toContain('too large');
    expect(refusal(formula, { data: '1,0.1\n0,0.2', rule: 'custom' })).toContain('required');
  });
});
