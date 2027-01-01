import { check, refuse } from 'formulast';
import { parseCsv, sniff } from 'formulast/lib/csv';

export const MOST_ROWS = 5000;
const BIG = 1e100;

const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const num = (t: string) => (NUM.test(t) ? Number(t) : Number.NaN);
const clip = (t: string) => (t.length > 30 ? `${t.slice(0, 29)}…` : t);

const YES = new Set(['1', 'true', 't', 'yes', 'y', 'pos', 'positive', '+']);
const NO = new Set(['0', '-1', 'false', 'f', 'no', 'n', 'neg', 'negative', '-']);
/** Names that settle the order of two columns when their values could go either way. */
const LABEL_NAMES =
  /^(y|y_?true|actual|truth|target|class|outcome|observed|real|is_.*|.*label.*|.*actual.*|.*outcome.*)$/;
const SCORE_NAMES = /(score|prob|pred|risk|p_?hat|y_?score|rating|logit|confidence)/;

/** Header words: "yTrue" and "y-true" both read "y true", and "prob1" reads "prob 1". */
const words = (h: string) =>
  h
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^Y(?=[A-Z][a-z])/, 'y ')
    .toLowerCase()
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const LABEL_EXACT = new Set([
  'label',
  'labels',
  'y true',
  'ytrue',
  'true label',
  'true labels',
  'label true',
  'ground truth',
  'groundtruth',
  'truth',
  'actual',
  'actual label',
  'actuals',
]);
const LABEL_PLAIN = new Set([
  'y',
  'y test',
  'ytest',
  'target',
  'targets',
  'class',
  'classes',
  'outcome',
  'observed',
  'real',
  'true',
  'gt',
  'response',
  'expected',
  'gold',
]);
const SCORE_EXACT = new Set([
  'score',
  'scores',
  'y score',
  'y scores',
  'yscore',
  'prob',
  'probs',
  'proba',
  'probas',
  'probability',
  'probabilities',
  'y prob',
  'y proba',
  'y probs',
  'yprob',
]);
const SCORE_WORD =
  /(^| )(scores?|scoring|prob|probs|proba|probas|probability|probabilities|logits?|phat|p hat|likelihood|confidence|conf)( |$)|score$|prob(a|ability)?$/;
const PRED_WORD =
  /(^| )(pred|preds|predicted|prediction|predictions|predict|forecast|estimate|estimated|yhat|y hat|output|fitted)( |$)|^pred/;
const TRUE_WORD =
  /(^| )(true|truth|actual|actuals|observed|groundtruth|ground truth|gold|real)( |$)/;
const LABEL_WORD = /(^| )(labels?|targets?|outcomes?|class|classes)( |$)|label$/;
const EVENT_WORD =
  /(^| )(churn|churned|churner|fraud|fraudulent|default|defaulted|clicked|click|converted|conversion|survived|survival|spam|diagnosis|event|died|death|purchased|bought|subscribed|malignant|attrition|exited|responded|approved|passed|disease|readmitted|recurrence|failure|failed|defect|defective|anomaly|is positive)( |$)/;
const ASIDE =
  /(^| )(id|ids|uuid|guid|key|index|idx|row|unnamed|date|datetime|timestamp|time|year|fold|split|weight|weights|sample weight|partition|dataset|set|name|train|test|valid|validation)( |$)/;

/** How strongly a header names the true label; lower is stronger. */
function labelRank(w: string): number {
  if (LABEL_EXACT.has(w)) return 0;
  if (PRED_WORD.test(w) || SCORE_WORD.test(w)) return 9;
  if (LABEL_PLAIN.has(w)) return 1;
  if (TRUE_WORD.test(w)) return 2;
  if (LABEL_WORD.test(w)) return 3;
  if (EVENT_WORD.test(w)) return 4;
  if (/^(is|has|was) /.test(w) && !ASIDE.test(w)) return 5;
  return 9;
}

/** How strongly a header names the model's score; lower is stronger. */
function scoreRank(w: string): number {
  if (SCORE_EXACT.has(w)) return 0;
  if (LABEL_EXACT.has(w) || LABEL_PLAIN.has(w)) return 9;
  if (SCORE_WORD.test(w)) return TRUE_WORD.test(w.replace(/ true$/, '')) ? 3 : 1;
  if (TRUE_WORD.test(w)) return 9;
  if (PRED_WORD.test(w)) return LABEL_WORD.test(w) ? 4 : 2;
  if (/(^| )(risk|rating|margin|decision|decision function|model)( |$)/.test(w)) return 3;
  return 9;
}

/** Labels compare without regard to case, and 1.0 equals 1. */
const norm = (t: string) => {
  const s = t.trim().toLowerCase();
  const x = num(s);
  return Number.isNaN(x) ? s : String(x);
};

function split(text: string): string[][] {
  const t = text.replace(/^﻿/, '').trim();
  check(t, 'Enter one row per case with its label and score.', 'data');
  const first = t.slice(0, 2000).split(/\r?\n/)[0];
  if (/[,\t;|]/.test(first)) return parseCsv(t, sniff(t), 'data');
  return t
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => l.trim().split(/\s+/));
}

export interface Cases {
  positive: boolean[];
  scores: number[];
  positiveLabel: string;
  /** Which columns were read. */
  columns: string;
}

export function readCases(text: string, wanted: string | null): Cases {
  const rows = split(text);
  check(rows.length > 0, 'Enter one row per case with its label and score.', 'data');
  const head = rows[0].map((c) => c.trim().toLowerCase());
  check(
    head.length >= 2,
    'Each row needs two columns, a label and a score, separated by a comma or tab.',
    'data',
  );
  const want = wanted === null || !wanted.trim() ? null : norm(wanted);
  const known = (c: string) => {
    const k = norm(c);
    return !Number.isNaN(num(k)) || YES.has(k) || NO.has(k) || k === want;
  };
  const named = (c: string) => !known(c);
  const ws = rows[0].map(words);
  const lr = ws.map(labelRank);
  const sr = ws.map(scoreRank);
  const numeric = (r: string[], i: number) => !Number.isNaN(num((r[i] ?? '').trim()));
  const s0 = head.findIndex((c) => named(c) && SCORE_NAMES.test(c));
  const l0 = head.findIndex((c, i) => i !== s0 && named(c) && LABEL_NAMES.test(c));
  const header =
    s0 >= 0 ||
    l0 >= 0 ||
    head.some((c, i) => named(c) && (lr[i] <= 3 || sr[i] < 9)) ||
    (head.length === 2 && head.some((c, i) => c === 'y' && named(head[1 - i]))) ||
    (head.some((c, i) => named(c) && lr[i] < 9) && !head.some(known)) ||
    (rows.length > 1 && !head.some(known) && rows[1].some((_, i) => numeric(rows[1], i)));
  const body = header ? rows.slice(1) : rows;
  check(body.length >= 2, 'Enter at least two cases.', 'data');
  check(body.length <= MOST_ROWS, `Enter at most ${MOST_ROWS} cases.`, 'data');
  const off = header ? 2 : 1;
  const title = (i: number) =>
    header && head[i] ? `“${clip(rows[0][i].trim())}”` : `column ${i + 1}`;

  const allNum = (i: number) => body.every((r) => numeric(r, i));
  const binary = (i: number) =>
    body.every((r) => {
      const k = norm(r[i] ?? '');
      return k === '0' || k === '1';
    });
  let li = -1;
  let si = -1;
  if (head.length === 2) {
    // The values decide when only one order works. Names settle the rest.
    const [a, b] = [allNum(0), allNum(1)];
    /** Up to three distinct values of a column. */
    const some = (i: number) => {
      const vals = new Set<string>();
      for (const r of body) {
        vals.add(norm(r[i] ?? ''));
        if (vals.size > 2) break;
      }
      return [...vals];
    };
    const vs = [some(0), some(1)];
    const works = (l: number) => (l ? a : b) && vs[l].length === 2 && !vs[l].includes('');
    const clear = (l: number) => {
      const [p, q] = vs[l];
      return (
        vs[1 - l].length > 2 ||
        (want !== null && vs[l].includes(want)) ||
        (YES.has(p) && NO.has(q)) ||
        (YES.has(q) && NO.has(p))
      );
    };
    if (works(0) && !works(1) && clear(0)) [li, si] = [0, 1];
    else if (works(1) && !works(0) && clear(1)) [li, si] = [1, 0];
    else if (l0 >= 0) [li, si] = [l0, 1 - l0];
    else if (s0 >= 0) [li, si] = [1 - s0, s0];
    else {
      const swap =
        a && !b
          ? !body.every((r) => YES.has(norm(r[0])) || NO.has(norm(r[0])))
          : a && b && !binary(0) && binary(1);
      [li, si] = swap ? [1, 0] : [0, 1];
    }
  } else {
    check(
      header && ws.some((_, i) => lr[i] <= 5 || sr[i] < 9),
      'With more than two columns, add a header row naming the “label” and “score” columns.',
      'data',
    );
    const cols = ws.map((_, i) => i);
    /** Up to three distinct values of a column, and whether most of it is numeric. */
    const look = (i: number) => {
      const vals = new Set<string>();
      let nums = 0;
      let filled = 0;
      for (const r of body) {
        const c = (r[i] ?? '').trim();
        if (!c) continue;
        filled++;
        if (!Number.isNaN(num(c))) nums++;
        if (vals.size < 3) vals.add(norm(c));
        else if (filled > 50) break;
      }
      const v = [...vals];
      const pair = v.length === 2;
      return {
        pair,
        many: v.length > 2,
        numeric: filled > 0 && nums * 2 > filled,
        fits:
          pair &&
          (want !== null
            ? v.includes(want)
            : (YES.has(v[0]) && NO.has(v[1])) || (YES.has(v[1]) && NO.has(v[0]))),
      };
    };
    const seenAs = new Map<number, ReturnType<typeof look>>();
    const shape = (i: number) => {
      let s = seenAs.get(i);
      if (!s) {
        s = look(i);
        seenAs.set(i, s);
      }
      return s;
    };
    const pick = (cands: [number, number][], role: string) => {
      if (!cands.length) return -1;
      const best = Math.min(...cands.map((c) => c[1]));
      const top = cands.filter((c) => c[1] === best).map((c) => c[0]);
      const exact = top.find((i) => ws[i] === role);
      if (exact !== undefined) return exact;
      check(
        top.length === 1,
        `Several columns could be the ${role}: ${top.slice(0, 5).map(title).join(', ')}. Rename the one to use “${role}”.`,
        'data',
      );
      return top[0];
    };
    const aside = (i: number) => !ws[i] || ASIDE.test(ws[i]);

    // A label column named outright wins; otherwise values with two classes come first.
    const labelCands: [number, number][] = [];
    for (const i of cols) {
      if (sr[i] < 9 || (lr[i] === 9 && aside(i))) continue;
      const s = shape(i);
      if (lr[i] === 9 && !s.pair) continue;
      const content = s.fits ? 0 : s.pair ? 1 : 2;
      if (lr[i] <= 3) labelCands.push([i, (s.many ? 100 : 0) + lr[i] * 3 + content]);
      else if (lr[i] < 9) labelCands.push([i, s.many ? 150 + lr[i] : 20 + content * 10 + lr[i]]);
      else labelCands.push([i, content]);
    }
    // The score is settled first so that a fallback score can't be taken for the label.
    const scoreCands = (skip: number): [number, number][] => {
      const out: [number, number][] = [];
      for (const i of cols) {
        if (i === skip || (sr[i] === 9 && (lr[i] < 9 || aside(i)))) continue;
        const s = shape(i);
        if (!s.numeric) {
          if (sr[i] < 9) out.push([i, 200 + sr[i]]);
          continue;
        }
        // Hard 0/1 predictions rank below any graded score.
        const grade = s.many ? 0 : 50;
        const side = /(^| )(0|neg|negative|false)$/.test(ws[i]) ? 1 : 0;
        const plain = /^(value|values|val|p|x)$/.test(ws[i]) ? 6 : sr[i];
        out.push([i, grade + plain * 2 + side]);
      }
      return out;
    };
    let namedLabel = labelCands.filter(([i]) => lr[i] < 9);
    // A loosely named column without two classes yields to an unnamed one that has them.
    if (
      namedLabel.every(([i, r]) => lr[i] > 3 && r >= 150) &&
      labelCands.some(([i]) => lr[i] === 9)
    )
      namedLabel = [];
    const namedScore = scoreCands(-1).filter(([i]) => sr[i] < 9);
    check(
      namedLabel.length > 0 || namedScore.length > 0,
      'With more than two columns, add a header row naming the “label” and “score” columns.',
      'data',
    );
    li = pick(namedLabel, 'label');
    si = pick(namedScore.length ? namedScore : scoreCands(li), 'score');
    if (li < 0)
      li = pick(
        labelCands.filter(([i]) => i !== si),
        'label',
      );
    check(li >= 0 && si >= 0, 'Name the two columns to use “label” and “score”.', 'data');
  }

  const labels: string[] = [];
  const scores: number[] = [];
  const seen = new Map<string, string>();
  const memo = new Map<string, string>();
  for (let i = 0; i < body.length; i++) {
    const r = body[i];
    const raw = (r[li] ?? '').trim();
    const cell = (r[si] ?? '').trim();
    if (r.length !== head.length && head.length === 2)
      refuse(`Row ${i + off} has ${r.length} columns instead of 2.`, 'data');
    if (!raw) refuse(`Row ${i + off} has no label.`, 'data');
    const x = num(cell);
    if (Number.isNaN(x))
      refuse(
        cell
          ? `The score in row ${i + off}, “${clip(cell)}”, isn’t a number.`
          : `Row ${i + off} has no score.`,
        'data',
      );
    if (Math.abs(x) > BIG) refuse(`The score in row ${i + off} is too large.`, 'data');
    let k = memo.get(raw);
    if (k === undefined) {
      k = norm(raw);
      memo.set(raw, k);
    }
    if (!seen.has(k)) {
      seen.set(k, raw);
      if (seen.size > 2)
        refuse(
          `ROC curves need exactly two labels, but found ${[...seen.values()].map((v) => `“${clip(v)}”`).join(', ')}.`,
          'data',
        );
    }
    labels.push(k);
    scores.push(x === 0 ? 0 : x);
  }
  const keys = [...seen.keys()];
  check(
    keys.length === 2,
    `Every case is labelled “${clip(seen.get(keys[0])!)}”. Include both positive and negative cases.`,
    'data',
  );
  let pos: string | undefined;
  if (want !== null) {
    check(
      seen.has(want),
      `No case is labelled “${clip(wanted!.trim())}”. The labels are “${clip(seen.get(keys[0])!)}” and “${clip(seen.get(keys[1])!)}”.`,
      'positiveLabel',
    );
    pos = want;
  } else {
    const [a, b] = keys;
    if (YES.has(a) && NO.has(b)) pos = a;
    else if (YES.has(b) && NO.has(a)) pos = b;
    else if (a === '-1' && b === '0') pos = b;
    else
      refuse(
        `Say which label is positive: “${clip(seen.get(a)!)}” or “${clip(seen.get(b)!)}”.`,
        'positiveLabel',
      );
  }
  return {
    positive: labels.map((k) => k === pos),
    scores,
    positiveLabel: clip(seen.get(pos)!),
    columns: `Label ${title(li)} (positive: ${clip(seen.get(pos)!)}), score ${title(si)}`,
  };
}

/** One operating point: everything at least as positive as `score` is flagged. */
export interface Cut {
  score: number;
  tp: number;
  fp: number;
}

export interface Sweep {
  cuts: Cut[];
  P: number;
  N: number;
  auc: number;
  ap: number;
  /** DeLong standard error of the AUC, or null when it can't be estimated. */
  se: number | null;
}

/** Walks the distinct scores from most to least positive. Tied scores move together. */
export function sweep(positive: boolean[], scores: number[], sign: number): Sweep {
  const n = scores.length;
  const order = new Array<number>(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort(sign > 0 ? (i, j) => scores[j] - scores[i] : (i, j) => scores[i] - scores[j]);
  let P = 0;
  for (const p of positive) if (p) P++;
  const N = n - P;
  const cuts: Cut[] = [];
  const groups: [number, number][] = [];
  let tp = 0;
  let fp = 0;
  let wins = 0;
  let ap = 0;
  for (let i = 0; i < n; ) {
    const s = scores[order[i]];
    let a = 0;
    let b = 0;
    while (i < n && scores[order[i]] === s) {
      if (positive[order[i]]) a++;
      else b++;
      i++;
    }
    tp += a;
    fp += b;
    wins += a * (N - fp) + (a * b) / 2;
    ap += (a / P) * (tp / (tp + fp));
    cuts.push({ score: s, tp, fp });
    groups.push([a, b]);
  }
  const auc = wins / (P * N);
  let se: number | null = null;
  if (P > 1 && N > 1) {
    let above = 0;
    let below = N;
    let vp = 0;
    let vn = 0;
    for (const [a, b] of groups) {
      below -= b;
      const x = (below + b / 2) / N - auc;
      const y = (above + a / 2) / P - auc;
      vp += a * x * x;
      vn += b * y * y;
      above += a;
    }
    const v = vp / (P - 1) / P + vn / (N - 1) / N;
    se = v > 1e-24 ? Math.sqrt(v) : null;
  }
  return { cuts, P, N, auc, ap, se };
}

/** Counts at any threshold. */
export function cutAt(cuts: Cut[], t: number, sign: number): Cut {
  let c: Cut = { score: t, tp: 0, fp: 0 };
  for (const k of cuts) {
    if (sign * (k.score - t) < 0) break;
    c = { score: t, tp: k.tp, fp: k.fp };
  }
  return c;
}

/** Index of the highest value; the earliest wins a tie. */
export function argmax(cuts: Cut[], value: (c: Cut) => number): number {
  let best = 0;
  let top = value(cuts[0]);
  for (let i = 1; i < cuts.length; i++) {
    const v = value(cuts[i]);
    if (v > top + 1e-12 * Math.max(1, Math.abs(top))) {
      top = v;
      best = i;
    }
  }
  return best;
}

/** At most `most` indices spread over 0..n-1, always keeping the ends and `keep`. */
export function thin(idx: number[], most: number, keep: number): number[] {
  if (idx.length <= most) return idx;
  const out = new Set<number>();
  for (let i = 0; i < most - 1; i++) out.add(idx[Math.round((i * (idx.length - 1)) / (most - 2))]);
  if (keep >= 0) out.add(keep);
  return [...out].sort((a, b) => a - b);
}
