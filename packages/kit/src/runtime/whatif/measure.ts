// Whether two results of one output measure the same thing, so that one can be taken from the other.
import { dependsOn, type Spec, type Value, type Values } from '../../core/fields';
import type { Subject } from './scale';

const UNIT_KEY = /^(units?|currency|scale)$|(Units?|Currency)$/;
const UNIT_LABEL = /\b(units?|currency|measured in)\b/i;
const NOT_UNIT = /vector|ratio/i;

const names = (k: string, s: Spec) =>
  (UNIT_KEY.test(k) || UNIT_LABEL.test(s.label) || /\bscale\b/i.test(s.label)) &&
  !NOT_UNIT.test(s.label);

const plain = (s: Spec) => s.kind === 'number' && !s.unit && (!s.format || s.format === 'plain');
const period = (l: string) => /\bper\s+(.+)$/i.exec(l)?.[1].toLowerCase() ?? '';
const noted = (l: string) => /\(([^)]+)\)\s*$/.exec(l)?.[1] ?? '';

/** Whether two answers from `measures` describe different things. */
export function unlike(a: string, b: string): boolean {
  if (a === b) return false;
  const [pa, ...ra] = JSON.parse(a);
  const [pb, ...rb] = JSON.parse(b);
  return (!!pa && !!pb && pa !== pb) || JSON.stringify(ra) !== JSON.stringify(rb);
}

/** The unit a field declares, as files and agents read it. */
export const unitName = (s: Spec): string | undefined =>
  s.format === 'percent' ? '%' : s.format === 'duration' ? 's' : (s.currency ?? s.unit);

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
  const carriers = outs.filter((k) => {
    const s = f.outputs[k];
    return s.kind === 'text' && s.syntax === undefined && names(k, s);
  });
  // A converter's target unit decides what its result is measured in.
  const { from, to } = f.inputs;
  const converter =
    from?.kind === 'choice' &&
    to?.kind === 'choice' &&
    Object.keys(from.options!).join() === Object.keys(to.options!).join();
  const money = ins.filter(
    (k) => f.inputs[k].kind === 'choice' && /currency/i.test(`${k} ${f.inputs[k].label}`),
  );

  return (k, s, inputs, outputs) => {
    const relabels = s.kind === 'number' && !!f.outputs[k].follows;
    const parts: (Value | undefined)[] = [
      relabels ? period(s.label) : '',
      s.unit ?? '',
      s.currency ?? '',
    ];
    if (relabels) {
      parts.push(noted(s.label));
      // A label that changes with a choice of unit usually carries that unit.
      if (dependsOn(f.outputs[k]).some((d) => f.inputs[d] && names(d, f.inputs[d])))
        parts.push(s.label);
    }
    if (plain(s) && !s.integer) {
      if (carriers.length) for (const c of carriers) parts.push(outputs[c]);
      else if (converter) parts.push(inputs.to);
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
  const units = each.some((s) => unitName(s) !== unitName(first));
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
    },
  };
}
