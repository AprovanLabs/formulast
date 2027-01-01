import { check, defineFormula, f, refuse } from 'formulast';

export default defineFormula({
  title: 'Multiclass metrics',
  summary:
    'Scores a classifier with several classes from its confusion matrix, per class and on average.',
  about:
    'Paste a square confusion matrix with one row per true class and one column per predicted class. The macro average weights every class equally, the weighted average weights classes by how often they occur, and the micro average pools all predictions, which equals accuracy when each case has one label. Macro F1 is the mean of the per-class F1 scores. A score with a zero denominator counts as 0, and classes that never appear are left out of the averages. Cohen’s kappa and the Matthews correlation coefficient correct for agreement by chance.',
  tags: [
    'macro f1',
    'micro f1',
    'weighted f1',
    'multiclass',
    'confusion matrix',
    'precision',
    'recall',
    'cohen kappa',
    'balanced accuracy',
    'how to calculate macro f1',
  ],
  equation:
    'precision_c = M[c][c] ÷ column sum\nrecall_c = M[c][c] ÷ row sum\nF1_c = 2·M[c][c] ÷ (row sum + column sum)\nκ = (p_o − p_e) ÷ (1 − p_e)',
  sources: [
    {
      title:
        'Sokolova and Lapalme, A systematic analysis of performance measures for classification tasks (2009)',
      url: 'https://doi.org/10.1016/j.ipm.2009.03.002',
    },
    {
      title:
        'Gorodkin, Comparing two K-category assignments by a K-category correlation coefficient (2004)',
      url: 'https://doi.org/10.1016/j.compbiolchem.2004.09.006',
    },
  ],
  inputs: {
    matrix: f.text({
      label: 'Confusion matrix',
      multiline: true,
      maxLength: 10000,
      help: 'One row per line, counts separated by spaces or commas.',
    }),
    names: f.text({
      label: 'Class names',
      maxLength: 2000,
      default: '',
      help: 'Optional, separated by commas.',
    }),
    rows: f.choice({
      label: 'Rows hold',
      default: 'actual',
      advanced: true,
      options: { actual: 'True classes', predicted: 'Predicted classes' },
    }),
  },
  outputs: {
    macroF1: f.number({ label: 'Macro F1', decimals: 4 }),
    weightedF1: f.number({ label: 'Weighted F1', decimals: 4 }),
    microF1: f.number({ label: 'Micro F1 (accuracy)', decimals: 4 }),
    macroPrecision: f.percent({ label: 'Macro precision', decimals: 2 }),
    macroRecall: f.percent({ label: 'Macro recall', decimals: 2 }),
    weightedPrecision: f.percent({ label: 'Weighted precision', decimals: 2 }),
    weightedRecall: f.percent({ label: 'Weighted recall', decimals: 2 }),
    balanced: f.percent({ label: 'Balanced accuracy', decimals: 2 }),
    kappa: f.optional(f.number({ label: 'Cohen’s kappa', decimals: 4 })),
    mcc: f.optional(f.number({ label: 'Matthews correlation', decimals: 4 })),
    cases: f.integer({ label: 'Cases' }),
    perClass: f.table({
      label: 'Per class',
      columns: {
        name: f.text({ label: 'Class' }),
        precision: f.percent({ label: 'Precision', decimals: 1 }),
        recall: f.percent({ label: 'Recall', decimals: 1 }),
        f1: f.number({ label: 'F1', decimals: 3 }),
        support: f.integer({ label: 'Support' }),
      },
    }),
  },
  compute: ({ matrix, names, rows }) => {
    const lines = matrix
      .replace(/\]\s*,?\s*\[/g, '\n')
      .split(/[\n;]+/)
      .map((l) => l.replace(/[[\]]/g, '').trim())
      .filter((l) => l);
    const k = lines.length;
    check(k >= 2, 'Enter at least two rows, one per line.', 'matrix');
    check(k <= 100, 'Use at most 100 classes.', 'matrix');
    const M = lines.map((l, r) => {
      const cells = l.split(/[\s,|]+/).filter((c) => c);
      check(
        cells.length === k,
        `Row ${r + 1} has ${cells.length} values, but there are ${k} rows.`,
        'matrix',
      );
      return cells.map((c) => {
        if (!/^\d{1,12}$/.test(c))
          refuse(`“${c.slice(0, 20)}” isn’t a whole-number count.`, 'matrix');
        return Number(c);
      });
    });
    const labels = names.trim() ? names.split(',').map((s) => s.trim()) : [];
    check(!labels.length || labels.length === k, `Give ${k} class names or none.`, 'names');
    const t = new Array<number>(k).fill(0);
    const p = new Array<number>(k).fill(0);
    let n = 0;
    let right = 0;
    for (let a = 0; a < k; a++)
      for (let b = 0; b < k; b++) {
        const v = rows === 'actual' ? M[a][b] : M[b][a];
        t[a] += v;
        p[b] += v;
        n += v;
        if (a === b) right += v;
      }
    check(n > 0, 'The matrix needs at least one case.', 'matrix');
    let mp = 0,
      mr = 0,
      mf = 0,
      wp = 0,
      wr = 0,
      wf = 0,
      used = 0,
      present = 0,
      dot = 0,
      tt = 0,
      pp = 0;
    const perClass = t.map((s, c) => {
      const tp = M[c][c];
      const pr = p[c] ? tp / p[c] : 0;
      const rc = s ? tp / s : 0;
      const f1 = s + p[c] ? (2 * tp) / (s + p[c]) : 0;
      if (s + p[c]) {
        used++;
        mp += pr;
        mr += rc;
        mf += f1;
      }
      if (s) present++;
      wp += pr * s;
      wr += rc * s;
      wf += f1 * s;
      dot += s * p[c];
      tt += s * s;
      pp += p[c] * p[c];
      return {
        name: labels[c] || `Class ${c + 1}`,
        precision: pr * 100,
        recall: rc * 100,
        f1,
        support: s,
      };
    });
    const cov = right * n - dot;
    const den = Math.sqrt(n * n - pp) * Math.sqrt(n * n - tt);
    return {
      macroF1: mf / used,
      weightedF1: wf / n,
      microF1: right / n,
      macroPrecision: (mp / used) * 100,
      macroRecall: (mr / used) * 100,
      weightedPrecision: (wp / n) * 100,
      weightedRecall: (wr / n) * 100,
      balanced: (mr / present) * 100,
      kappa: n * n - dot > 0 ? cov / (n * n - dot) : null,
      mcc: den > 0 ? cov / den : null,
      cases: n,
      perClass,
    };
  },
  examples: [
    {
      title: 'Three-class image classifier',
      inputs: { matrix: '45 4 1\n6 30 4\n2 5 18', names: 'cat, dog, bird' },
      outputs: {
        macroF1: 0.7944266929,
        weightedF1: 0.8071223237,
        microF1: 0.8086956522,
        macroPrecision: 80.02986896,
        macroRecall: 79,
        weightedPrecision: 80.68458987,
        weightedRecall: 80.86956522,
        balanced: 79,
        kappa: 0.7002369668,
        mcc: 0.700840334,
      },
    },
    {
      title: 'Imbalanced classes',
      inputs: { matrix: '900 20 5\n40 50 10\n10 5 15' },
      outputs: {
        macroF1: 0.6771428571,
        weightedF1: 0.9100880162,
        microF1: 0.9146919431,
        macroPrecision: 70.46783626,
        macroRecall: 65.76576577,
        weightedPrecision: 90.80402428,
        weightedRecall: 91.46919431,
        balanced: 65.76576577,
        kappa: 0.5796347537,
        mcc: 0.5838469786,
      },
    },
    {
      title: 'A class that is never predicted',
      inputs: { matrix: '5 2 0\n1 6 0\n0 3 0' },
      outputs: {
        macroF1: 0.4786324786,
        weightedF1: 0.5912518854,
        microF1: 0.6470588235,
        macroPrecision: 45.95959596,
        macroRecall: 52.38095238,
        weightedPrecision: 56.77361854,
        weightedRecall: 64.70588235,
        balanced: 52.38095238,
        kappa: 0.4,
        mcc: 0.438718808,
      },
    },
    {
      title: 'Predictions in rows',
      inputs: { matrix: '[[900, 40, 10], [20, 50, 5], [5, 10, 15]]', rows: 'predicted' },
      outputs: {
        macroF1: 0.6771428571,
        weightedF1: 0.9100880162,
        microF1: 0.9146919431,
        macroPrecision: 70.46783626,
        macroRecall: 65.76576577,
        weightedPrecision: 90.80402428,
        weightedRecall: 91.46919431,
        balanced: 65.76576577,
        kappa: 0.5796347537,
        mcc: 0.5838469786,
      },
    },
  ],
  refusals: [{ inputs: { matrix: '1 2 3\n4 5 6' }, message: 'there are 2 rows' }],
});
