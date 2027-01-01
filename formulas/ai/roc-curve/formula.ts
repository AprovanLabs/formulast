import { clamp, defineFormula, f, round } from 'formulast';
import { normIsf } from 'formulast/lib/stats';
import { argmax, type Cut, cutAt, readCases, sweep, thin } from './curve';
import samples from './samples.json';

const example = samples.example.join('\n');
const rare = samples.rare.join('\n');

const Z95 = normIsf(0.025);
const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 1 });
const maybe = (label: string, help?: string) => f.optional(pct(label, help));
const pairs = (y: number[], s: number[]) => y.map((v, i) => `${v},${s[i]}`).join('\n');
const tidy = (x: number) => round(x * 100, 4);

const FAWCETT = pairs(
  [1, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
  [
    0.9, 0.8, 0.7, 0.6, 0.55, 0.54, 0.53, 0.52, 0.51, 0.505, 0.4, 0.39, 0.38, 0.37, 0.36, 0.35,
    0.34, 0.33, 0.3, 0.1,
  ],
);
const TIES = pairs([1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0], [5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 1, 1]);
const SMALL = pairs([0, 0, 1, 1], [0.1, 0.4, 0.35, 0.8]);
const LOW = pairs([1, 1, 0, 1, 0, 0, 0, 1], [2.1, 3.4, 5.0, 4.2, 4.2, 6.8, 7.5, 3.9]);

export default defineFormula({
  title: 'ROC curve',
  summary:
    'Draws ROC and precision-recall curves from scored cases and finds the AUC and best threshold.',
  about:
    'The AUC is the chance that a random positive case outranks a random negative one, so 0.5 is guessing. Cases with equal scores always move together: a tied pair counts half in the AUC and draws a diagonal step. Average precision sums precision weighted by each gain in recall, without interpolation. A case is flagged when its score is at or beyond the threshold. The best threshold is one of the observed scores, and the strictest wins when several score equally. It is chosen on the same data that scores it, so expect worse results on new cases. The 95% interval uses DeLong’s method, clipped to 0–1, and is left out when it can’t be estimated. Long curves are thinned for display only.',
  tags: [
    'auc',
    'auroc',
    'precision recall curve',
    'average precision',
    'youden index',
    'classification threshold',
    'sensitivity specificity',
    'best cutoff',
    'how to calculate auc',
    'what threshold should i use',
  ],
  equation:
    'AUC = P(score⁺ > score⁻) + ½ P(score⁺ = score⁻)\naverage precision = Σ (Rₙ − Rₙ₋₁) Pₙ\nYouden’s J = TPR − FPR\nFβ = (1 + β²) TP ÷ ((1 + β²) TP + β² FN + FP)\ncost = FP + c × FN',
  sources: [
    {
      title: 'T. Fawcett, An introduction to ROC analysis, Pattern Recognition Letters 27 (2006)',
      url: 'https://doi.org/10.1016/j.patrec.2005.10.010',
    },
    {
      title: 'W. J. Youden, Index for rating diagnostic tests, Cancer 3 (1950)',
    },
    {
      title:
        'E. R. DeLong, D. M. DeLong, D. L. Clarke-Pearson, Comparing the areas under two or more correlated ROC curves, Biometrics 44 (1988)',
      url: 'https://doi.org/10.2307/2531595',
    },
    {
      title:
        'J. Davis and M. Goadrich, The relationship between Precision-Recall and ROC curves, ICML (2006)',
      url: 'https://doi.org/10.1145/1143844.1143874',
    },
  ],
  inputs: {
    data: f.bulk({
      label: 'Labels and scores',
      help: 'One case per row: the true label (1 or 0, yes or no) and the model’s score. Up to 5,000 cases. With extra columns, name these two “label” and “score”.',
      syntax: 'csv',
    }),
    rule: f.choice({
      label: 'Choose the threshold by',
      default: 'youden',
      options: {
        youden: 'Youden’s J (balanced)',
        f1: 'Highest F1 or F-beta',
        closest: 'Closest to the top-left corner',
        recall: 'A minimum recall',
        fpr: 'A maximum false positive rate',
        cost: 'Lowest cost of errors',
        custom: 'My own threshold',
      },
    }),
    beta: f.number({
      label: 'Beta',
      help: '1 gives F1. Above 1 favors recall, below 1 favors precision.',
      min: 0.1,
      max: 10,
      step: 0.5,
      default: 1,
      when: { rule: 'f1' },
    }),
    minRecall: f.percent({
      label: 'Minimum recall',
      help: 'Picks the strictest threshold that finds at least this share of positives.',
      min: 1,
      max: 100,
      default: 90,
      when: { rule: 'recall' },
    }),
    maxFpr: f.percent({
      label: 'Maximum false positive rate',
      help: 'Picks the loosest threshold that flags no more than this share of negatives.',
      min: 0,
      max: 100,
      default: 10,
      when: { rule: 'fpr' },
    }),
    missCost: f.number({
      label: 'Cost of a miss',
      help: 'How many false alarms one missed positive is worth.',
      min: 0.01,
      max: 10000,
      default: 5,
      when: { rule: 'cost' },
    }),
    cutoff: f.number({
      label: 'Your threshold',
      min: -1e100,
      max: 1e100,
      when: { rule: 'custom' },
    }),
    direction: f.choice({
      label: 'Positive cases have',
      options: { higher: 'Higher scores', lower: 'Lower scores' },
      default: 'higher',
    }),
    positiveLabel: f.optional(
      f.text({
        label: 'Positive label',
        help: 'Needed only for labels other than 1/0, true/false, yes/no, or positive/negative.',
        maxLength: 100,
      }),
    ),
  },
  outputs: {
    auc: f.number({ label: 'Area under the ROC curve (AUC)', decimals: 3 }),
    averagePrecision: f.number({
      label: 'Average precision (PR AUC)',
      help: 'Compare with the prevalence: guessing scores about that share.',
      decimals: 3,
    }),
    threshold: f.optional(
      f.number({
        label: 'Best threshold',
        follows: { rule: { custom: { label: 'Threshold' } } },
      }),
    ),
    recall: maybe('Recall (sensitivity)'),
    precision: maybe('Precision'),
    specificity: maybe('Specificity'),
    fScore: f.optional(
      f.number({
        label: 'F1 score',
        decimals: 3,
        follows: { rule: { f1: { label: 'F-beta score' } } },
      }),
    ),
    aucLow: f.optional(f.number({ label: 'AUC 95% interval, lower', decimals: 3 })),
    aucHigh: f.optional(f.number({ label: 'AUC 95% interval, upper', decimals: 3 })),
    prevalence: pct('Share of positives (prevalence)'),
    columnsUsed: f.text({ label: 'Columns used' }),
    note: f.optional(f.text({ label: 'Note' })),
    confusion: f.table({
      label: 'Confusion matrix at the threshold',
      columns: {
        actual: f.text({ label: 'Actual' }),
        flagged: f.integer({ label: 'Flagged' }),
        cleared: f.integer({ label: 'Not flagged' }),
      },
    }),
    roc: f.hidden(
      f.table({
        label: 'ROC points',
        max: 400,
        columns: {
          fpr: pct('False positive rate'),
          tpr: pct('True positive rate'),
          chance: pct('Chance'),
          chosen: maybe('Threshold'),
        },
      }),
    ),
    pr: f.hidden(
      f.table({
        label: 'Precision-recall points',
        max: 700,
        columns: {
          recall: pct('Recall'),
          precision: pct('Precision'),
          chance: pct('Chance'),
          chosen: maybe('Threshold'),
        },
      }),
    ),
    thresholds: f.table({
      label: 'Operating points',
      max: 400,
      columns: {
        threshold: f.number({ label: 'Threshold' }),
        tp: f.integer({ label: 'True positives' }),
        fp: f.integer({ label: 'False positives' }),
        recall: pct('Recall'),
        fpr: pct('False positive rate'),
        precision: pct('Precision'),
        f1: f.number({ label: 'F1', decimals: 3 }),
      },
    }),
  },
  chart: [
    {
      type: 'line',
      title: 'ROC curve',
      table: 'roc',
      x: 'fpr',
      y: ['tpr', 'chance'],
      points: ['chosen'],
      xRange: [0, 100],
      yRange: [0, 100],
    },
    {
      type: 'line',
      title: 'Precision-recall curve',
      table: 'pr',
      x: 'recall',
      y: ['precision', 'chance'],
      points: ['chosen'],
      xRange: [0, 100],
      yRange: [0, 100],
    },
  ],
  compute: (i) => {
    const { positive, scores, columns } = readCases(i.data, i.positiveLabel);
    const sign = i.direction === 'lower' ? -1 : 1;
    const { cuts, P, N, auc, ap, se } = sweep(positive, scores, sign);
    const b2 = i.rule === 'f1' ? i.beta * i.beta : 1;
    const fb = (c: Cut, k = 1) => ((1 + k) * c.tp) / ((1 + k) * c.tp + k * (P - c.tp) + c.fp);
    const tpr = (c: Cut) => c.tp / P;
    const fpr = (c: Cut) => c.fp / N;
    const prec = (c: Cut) => c.tp / (c.tp + c.fp);

    let at = -1;
    let cut: Cut | null = null;
    const notes: string[] = [];
    switch (i.rule) {
      case 'youden':
        at = argmax(cuts, (c) => c.tp * N - c.fp * P);
        break;
      case 'f1':
        at = argmax(cuts, (c) => fb(c, b2));
        break;
      case 'closest':
        at = argmax(cuts, (c) => -(fpr(c) ** 2 + (1 - tpr(c)) ** 2));
        break;
      case 'cost':
        at = argmax(cuts, (c) => -(c.fp + i.missCost * (P - c.tp)));
        if (cuts[at].fp + i.missCost * (P - cuts[at].tp) > i.missCost * P)
          notes.push('At this cost, flagging nothing would cost less than any threshold.');
        break;
      case 'recall':
        at = cuts.findIndex((c) => c.tp * 100 >= i.minRecall * P - 1e-9);
        break;
      case 'fpr':
        for (let k = 0; k < cuts.length && cuts[k].fp * 100 <= i.maxFpr * N + 1e-9; k++) at = k;
        if (at < 0) notes.push('No threshold keeps the false positive rate that low.');
        break;
      case 'custom':
        cut = cutAt(cuts, i.cutoff, sign);
        at = cuts.findIndex((c) => c.tp === cut!.tp && c.fp === cut!.fp);
        break;
    }
    if (!cut && at >= 0) cut = cuts[at];
    if (auc < 0.5)
      notes.push(
        `An AUC below 0.5 means the ranking runs backward. Check the positive label and whether positive cases have ${sign > 0 ? 'lower' : 'higher'} scores.`,
      );
    if (cuts.length === 1) notes.push('Every case has the same score, so nothing is ranked.');
    else if (Math.min(P, N) < 10)
      notes.push('With fewer than 10 cases in one class, these figures are rough.');

    const all = cuts.map((_, k) => k);
    // Interior points of a straight run add nothing to the ROC curve.
    const corners = all.filter((k) => {
      if (k === cuts.length - 1 || k === at) return true;
      const [a, b, c] = [k ? cuts[k - 1] : { tp: 0, fp: 0 }, cuts[k], cuts[k + 1]];
      return (b.tp - a.tp) * (c.fp - b.fp) !== (c.tp - b.tp) * (b.fp - a.fp);
    });
    const base = tidy(P / (P + N));
    const roc = [
      { fpr: 0, tpr: 0, chance: 0, chosen: cut && at < 0 ? 0 : null },
      ...thin(corners, 300, at).map((k) => {
        const c = cuts[k];
        return {
          fpr: tidy(fpr(c)),
          tpr: tidy(tpr(c)),
          chance: tidy(fpr(c)),
          chosen: k === at ? tidy(tpr(c)) : null,
        };
      }),
    ];

    // Each gain in recall is drawn flat at the precision reached, so the area is the average precision.
    const steps = all.filter((k) => cuts[k].tp > (k ? cuts[k - 1].tp : 0) || k === at);
    const pr: { recall: number; precision: number; chance: number; chosen: number | null }[] = [];
    let before = 0;
    for (const k of thin(steps, 300, at)) {
      const r = tidy(tpr(cuts[k]));
      const p = tidy(prec(cuts[k]));
      if (r > before || !pr.length)
        pr.push({ recall: before, precision: p, chance: base, chosen: null });
      pr.push({ recall: r, precision: p, chance: base, chosen: k === at ? p : null });
      before = r;
    }

    const shown = thin(all, 300, at);
    if (shown.length < cuts.length)
      notes.push(`The table lists ${shown.length} of ${cuts.length} thresholds.`);
    const flagged = cut ? cut.tp + cut.fp : 0;
    return {
      auc,
      averagePrecision: ap,
      threshold: cut ? cut.score : null,
      recall: cut ? tpr(cut) * 100 : null,
      precision: cut && flagged ? prec(cut) * 100 : null,
      specificity: cut ? ((N - cut.fp) / N) * 100 : null,
      fScore: cut ? fb(cut, b2) : null,
      aucLow: se === null ? null : clamp(auc - Z95 * se, 0, 1),
      aucHigh: se === null ? null : clamp(auc + Z95 * se, 0, 1),
      prevalence: (P / (P + N)) * 100,
      columnsUsed: columns,
      note: notes.length ? notes.join(' ') : null,
      confusion: cut
        ? [
            { actual: 'Positive', flagged: cut.tp, cleared: P - cut.tp },
            { actual: 'Negative', flagged: cut.fp, cleared: N - cut.fp },
          ]
        : [],
      roc,
      pr,
      thresholds: shown.map((k) => {
        const c = cuts[k];
        return {
          threshold: c.score,
          tp: c.tp,
          fp: c.fp,
          recall: tpr(c) * 100,
          fpr: fpr(c) * 100,
          precision: prec(c) * 100,
          f1: fb(c),
        };
      }),
    };
  },
  checks: {
    'The ROC curve spans the square': (o) => {
      const end = o.roc[o.roc.length - 1];
      return o.roc[0].fpr === 0 && end.fpr === 100 && end.tpr === 100;
    },
    'The area under the drawn curve matches the AUC': (o) => {
      if (o.thresholds.length >= 299) return true;
      let a = 0;
      for (let k = 1; k < o.roc.length; k++)
        a += ((o.roc[k].fpr - o.roc[k - 1].fpr) * (o.roc[k].tpr + o.roc[k - 1].tpr)) / 2;
      return Math.abs(a / 1e4 - o.auc) < 1e-4;
    },
  },
  examples: [
    {
      title: 'Churn model on 100 customers',
      inputs: { data: example },
      outputs: {
        auc: 0.8248697917,
        averagePrecision: 0.7460692748,
        threshold: 0.32,
        recall: 88.88888889,
        precision: 58.18181818,
        aucLow: 0.7398914611,
        aucHigh: 0.9098481222,
      },
    },
    {
      title: 'Catch 90% of churners',
      inputs: { data: example, rule: 'recall', minRecall: 90 },
      outputs: { threshold: 0.27, recall: 91.66666667, precision: 51.5625 },
    },
    {
      title: 'Rare fraud, costly misses',
      inputs: { data: rare, rule: 'cost', missCost: 10 },
      outputs: {
        auc: 0.9548611111,
        averagePrecision: 0.7778532609,
        threshold: 0.353,
        confusion: [
          { flagged: 7, cleared: 1 },
          { flagged: 5, cleared: 67 },
        ],
      },
    },
    {
      title: 'Fawcett’s example, F2',
      inputs: { data: FAWCETT, rule: 'f1', beta: 2 },
      outputs: {
        auc: 0.68,
        averagePrecision: 0.7357475806,
        threshold: 0.3,
        fScore: 0.8474576271,
        aucLow: 0.4310511385,
        aucHigh: 0.9289488615,
      },
    },
    {
      title: 'Tied ratings',
      inputs: { data: TIES, rule: 'closest' },
      outputs: {
        auc: 0.6857142857,
        averagePrecision: 0.54,
        threshold: 4,
        aucLow: 0.3701761092,
        aucHigh: 1,
      },
    },
    {
      title: 'Four cases',
      inputs: { data: SMALL },
      outputs: { auc: 0.75, averagePrecision: 0.8333333333, threshold: 0.8 },
    },
    {
      title: 'Lower scores are positive',
      inputs: { data: LOW, direction: 'lower', rule: 'fpr', maxFpr: 25 },
      outputs: { auc: 0.96875, averagePrecision: 0.95, threshold: 4.2, recall: 100 },
    },
    {
      title: 'A fixed threshold of 0.5',
      inputs: { data: example, rule: 'custom', cutoff: 0.5 },
      outputs: {
        threshold: 0.5,
        confusion: [
          { flagged: 23, cleared: 13 },
          { flagged: 12, cleared: 52 },
        ],
      },
    },
    {
      title: 'Named labels',
      inputs: {
        data: 'outcome,score\nstay,0.1\nstay,0.4\nleave,0.35\nleave,0.8',
        positiveLabel: 'leave',
        rule: 'f1',
      },
      outputs: { auc: 0.75, threshold: 0.35, fScore: 0.8 },
    },
  ],
  refusals: [
    { inputs: { data: '1,0.2\n1,0.7' }, message: 'both positive and negative' },
    { inputs: { data: 'a,0.2\nb,0.7' }, message: 'which label is positive' },
  ],
});
