// Whether two results of one output measure the same thing, so that one can be taken from the other.
import { activeChanges, dependsOn, type Spec, type Value, type Values } from '../../core/fields';
import type { Subject } from './scale';

const UNIT_KEY = /^(units?|currency|scale)$|(Units?|Currency)$/;
const UNIT_LABEL = /\b(units?|currency|measured in)\b/i;
const NOT_UNIT = /vector|ratio/i;

const names = (k: string, s: Spec) =>
  (UNIT_KEY.test(k) || UNIT_LABEL.test(s.label) || /\bscale\b/i.test(s.label)) &&
  !NOT_UNIT.test(s.label);

/** A label that names a unit outright, such as "Target unit" or "Unit of k". */
const CARRIER =
  /^(?:(?:target|output|result|resulting|converted|new) )?(?:units?|currency|unit of measure(?:ment)?)(?: (?:of|for) (.+))?$/i;

const plain = (s: Spec) => s.kind === 'number' && !s.unit && (!s.format || s.format === 'plain');
const period = (l: string) => /\bper\s+(.+)$/i.exec(l)?.[1].toLowerCase() ?? '';
/** A unit written at the end of a label, such as (%) or (kg). */
const noted = (l: string) => /\(([^)\s]{1,8})\)\s*$/.exec(l)?.[1] ?? '';

/** Whether two answers from `measures` describe different things. */
export function unlike(a: string, b: string): boolean {
  if (a === b) return false;
  const [pa, ...ra] = JSON.parse(a);
  const [pb, ...rb] = JSON.parse(b);
  return (!!pa && !!pb && pa !== pb) || JSON.stringify(ra) !== JSON.stringify(rb);
}

/** The unit a field declares, as files and agents read it. */
export const unitName = (s: Spec): string | undefined =>
  s.format === 'percent'
    ? '%'
    : s.format === 'duration'
      ? 's'
      : s.currency && s.unit
        ? `${s.currency}${s.unit[0] === '/' ? '' : ' '}${s.unit}`
        : (s.currency ?? s.unit);

const formOf = (s: Spec) => s.format ?? 'plain';

/**
 * Tells what an output is measured in for one run. Two runs with different answers
 * can't be subtracted. Besides declared units this reads a unit carried by the label,
 * by a separate output, or by a converter's target unit.
 */
export function measures(
  f: Subject,
): (k: string, s: Spec, inputs: Values, outputs: Values) => string {
  const outs = Object.keys(f.outputs);
  const ins = Object.keys(f.inputs);
  /** For each output that names a unit, the outputs it applies to, or null for all. */
  const carriers: [string, string[] | null][] = [];
  for (const k of outs) {
    const s = f.outputs[k];
    const m = s.kind === 'text' && s.syntax === undefined ? CARRIER.exec(s.label.trim()) : null;
    if (!m) continue;
    const of = m[1]?.toLowerCase();
    carriers.push([
      k,
      of
        ? outs.filter(
            (o) =>
              o.toLowerCase() === of || f.outputs[o].label.toLowerCase().split(/\s+/).includes(of),
          )
        : null,
    ]);
  }
  // A converter's target unit decides what its result is measured in.
  const { from, to } = f.inputs;
  const converter =
    from?.kind === 'choice' &&
    to?.kind === 'choice' &&
    /^(from|to)\b|unit/i.test(to.label) &&
    Object.keys(from.options!).join() === Object.keys(to.options!).join();
  const money = ins.filter(
    (k) => f.inputs[k].kind === 'choice' && /currency/i.test(`${k} ${f.inputs[k].label}`),
  );

  return (k, s, inputs, outputs) => {
    const relabels = s.kind === 'number' && !!f.outputs[k].follows;
    const byUnit =
      relabels &&
      dependsOn(f.outputs[k]).some((d) => {
        const c = Object.hasOwn(f.inputs, d) ? f.inputs[d] : f.outputs[d];
        return !!c && names(d, c);
      });
    const parts: (Value | undefined)[] = [
      relabels && (!s.unit || byUnit) ? period(s.label) : '',
      s.unit ?? '',
      s.currency ?? '',
      formOf(s),
    ];
    if (relabels) {
      // A declared factor changes what the number counts even when the unit stays.
      let factor: unknown = '';
      for (const c of activeChanges(f.outputs[k], { ...inputs, ...outputs }))
        if (c.convert !== undefined && c.convert !== 'difference')
          factor = c.convert === false ? '' : c.convert;
        else if (c.unit !== undefined || c.format !== undefined) factor = '';
      parts.push(JSON.stringify(factor));
    }
    // Otherwise a declared unit settles the question.
    if (relabels && !s.unit) {
      parts.push(noted(s.label));
      // A label that changes with a choice of unit usually carries that unit.
      if (byUnit) parts.push(s.label);
    }
    if (plain(s) && !s.integer) {
      if (carriers.length) {
        for (const [c, of] of carriers) if (!of || of.includes(k)) parts.push(outputs[c]);
      } else if (converter) parts.push(inputs.to);
    }
    if (s.format === 'money' && !s.currency) for (const p of money) parts.push(inputs[p]);
    return JSON.stringify(parts);
  };
}

/** The words every label starts with, or `base` when they share none. */
function common(labels: string[], base: string) {
  const words = labels.map((l) => l.split(' '));
  let n = 0;
  while (words.every((w) => n < w.length && w[n] === words[0][n])) n++;
  while (n > 0 && /^(per|in|of|at|by|for|the|a|on|to)$/i.test(words[0][n - 1])) n--;
  return n ? words[0].slice(0, n).join(' ').replace(/[,:]$/, '') : base;
}

/** One field standing for the same field across rows, and whether its unit or label varies. */
export function shared(base: Spec, each: Spec[]): { spec: Spec; mixed: boolean } {
  if (!each.length) return { spec: base, mixed: false };
  const first = each[0];
  const units = each.some((s) => unitName(s) !== unitName(first) || formOf(s) !== formOf(first));
  const labels = each.some((s) => s.label !== first.label);
  if (!units && !labels) return { spec: first, mixed: false };
  return {
    mixed: true,
    spec: {
      ...first,
      label: labels
        ? common(
            each.map((s) => s.label),
            base.label,
          )
        : first.label,
      ...(units ? { unit: undefined, currency: undefined } : {}),
      ...(each.some((s) => formOf(s) !== formOf(first))
        ? { format: undefined, decimals: undefined }
        : {}),
    },
  };
}
