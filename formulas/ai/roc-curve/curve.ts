import { check, refuse } from 'formulast';
import { parseCsv, sniff } from 'formulast/lib/csv';

export const MOST_ROWS = 5000;
const BIG = 1e100;

const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const num = (t: string) => (NUM.test(t) ? Number(t) : Number.NaN);
const clip = (t: string) => (t.length > 30 ? `${t.slice(0, 29)}…` : t);

const YES = new Set(['1', 'true', 't', 'yes', 'y', 'pos', 'positive', '+']);
const NO = new Set(['0', '-1', 'false', 'f', 'no', 'n', 'neg', 'negative', '-']);
const LABEL_NAMES =
  /^(y|y_?true|actual|truth|target|class|outcome|observed|real|is_.*|.*label.*|.*actual.*|.*outcome.*)$/;
const SCORE_NAMES = /(score|prob|pred|risk|p_?hat|y_?score|rating|logit|confidence)/;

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
  let si = head.findIndex((c) => named(c) && SCORE_NAMES.test(c));
  let li = head.findIndex((c, i) => i !== si && named(c) && LABEL_NAMES.test(c));
  const numeric = (r: string[], i: number) => !Number.isNaN(num((r[i] ?? '').trim()));
  const header =
    li >= 0 ||
    si >= 0 ||
    (rows.length > 1 && !head.some(known) && rows[1].some((_, i) => numeric(rows[1], i)));
  const body = header ? rows.slice(1) : rows;
  check(body.length >= 2, 'Enter at least two cases.', 'data');
  check(body.length <= MOST_ROWS, `Enter at most ${MOST_ROWS} cases.`, 'data');
  const off = header ? 2 : 1;

  const allNum = (i: number) => body.every((r) => numeric(r, i));
  const binary = (i: number) =>
    body.every((r) => {
      const k = norm(r[i] ?? '');
      return k === '0' || k === '1';
    });
  if (head.length === 2) {
    if (li < 0 && si >= 0) li = 1 - si;
    else if (li >= 0) si = 1 - li;
    else {
      const [a, b] = [allNum(0), allNum(1)];
      const swap =
        a && !b
          ? !body.every((r) => YES.has(norm(r[0])) || NO.has(norm(r[0])))
          : a && b && !binary(0) && binary(1);
      [li, si] = swap ? [1, 0] : [0, 1];
    }
  } else {
    check(
      header && (li >= 0 || si >= 0),
      'With more than two columns, add a header row naming the “label” and “score” columns.',
      'data',
    );
    const others = head.map((_, i) => i).filter((i) => i !== li && i !== si);
    if (si < 0) si = others.find(allNum) ?? -1;
    if (li < 0) li = others.find((i) => !allNum(i) || binary(i)) ?? -1;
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
