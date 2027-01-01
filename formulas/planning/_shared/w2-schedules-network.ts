// Names, task networks, and working calendars shared by the scheduling widgets.
import { check, dayNumber, f, refuse, type When } from 'formulast';
import { dateAt, weekdayOf } from 'formulast/lib/clock';

/** A name with stray spaces and line breaks collapsed. */
export const tidy = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim();
export const fold = (t: string | null | undefined) => tidy(t).toLowerCase();

export const clip = (t: string, most = 2000) =>
  t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t;

/** Cleaned, distinct names and a lookup that ignores case. */
export function nameIndex(raw: readonly string[], noun: string, field: string) {
  const names: string[] = [];
  const index = new Map<string, number>();
  raw.forEach((r, i) => {
    const name = tidy(r);
    check(name, `Give ${noun} ${i + 1} a name.`, field);
    check(!/[,;]/.test(name), `Leave commas and semicolons out of the name "${name}".`, field);
    const k = name.toLowerCase();
    check(!index.has(k), `Two entries are named "${name}". Give each ${noun} its own name.`, field);
    index.set(k, i);
    names.push(name);
  });
  const find = (t: string, where: string, at = field): number => {
    const i = index.get(fold(t));
    if (i === undefined) refuse(`${where} names "${clip(tidy(t), 60)}", which is not listed.`, at);
    return i;
  };
  const list = (t: string | null | undefined, where: string, at = field): number[] => {
    const out: number[] = [];
    for (const part of (t ?? '').split(/[,;\n]/)) {
      if (!part.trim()) continue;
      const i = find(part, where, at);
      if (!out.includes(i)) out.push(i);
    }
    return out;
  };
  return { names, find, list };
}

export interface Network {
  names: string[];
  before: number[][];
  after: number[][];
  /** Tasks with every predecessor ahead of its successors. */
  order: number[];
}

export function network(raw: readonly string[], deps: readonly (string | null)[], field: string) {
  const { names, list } = nameIndex(raw, 'task', field);
  const n = names.length;
  const before = deps.map((d, i) => {
    const b = list(d, `"${names[i]}"`);
    check(!b.includes(i), `"${names[i]}" can't come after itself.`, field);
    return b;
  });
  const after: number[][] = names.map(() => []);
  before.forEach((b, i) => {
    for (const p of b) after[p].push(i);
  });
  const left = before.map((b) => b.length);
  const order: number[] = [];
  for (let i = 0; i < n; i++) if (!left[i]) order.push(i);
  for (let k = 0; k < order.length; k++)
    for (const s of after[order[k]]) if (--left[s] === 0) order.push(s);
  if (order.length < n) {
    // Every task left over waits on another left over, so walking back finds a loop.
    let at = left.findIndex((x) => x > 0);
    const seen = new Map<number, number>();
    const walk: number[] = [];
    while (!seen.has(at)) {
      seen.set(at, walk.length);
      walk.push(at);
      at = before[at].find((p) => left[p] > 0)!;
    }
    const loop = walk.slice(seen.get(at)).reverse();
    loop.push(loop[0]);
    refuse(
      `These tasks wait on each other in a loop: ${clip(loop.map((i) => names[i]).join(' → '), 300)}. Remove one dependency.`,
      field,
    );
  }
  const net: Network = { names, before, after, order };
  return net;
}

export const WEEKS = {
  monFri: 'Monday to Friday',
  sunThu: 'Sunday to Thursday',
  monSat: 'Monday to Saturday',
  every: 'Every day',
};
export type Week = keyof typeof WEEKS;
const WORKS: Record<Week, number[]> = {
  monFri: [1, 1, 1, 1, 1, 0, 0],
  sunThu: [1, 1, 1, 1, 0, 0, 1],
  monSat: [1, 1, 1, 1, 1, 1, 0],
  every: [1, 1, 1, 1, 1, 1, 1],
};

export const weekInput = (def: Week = 'monFri', advanced = false, when?: When) =>
  f.choice({ label: 'Working days', options: WEEKS, default: def, advanced, when });

export const daysOffInput = (label = 'Holidays', when?: When) =>
  f.list({
    label,
    of: f.date({ label: 'Day off' }),
    max: 100,
    default: [],
    advanced: !when,
    when,
    help: 'Dates with no work, written YYYY-MM-DD.',
  });

/** Whether a day number is a working day. */
export function worksOn(week: Week, off: readonly string[]) {
  const mask = WORKS[week];
  const skip = new Set(off.map(dayNumber));
  return (d: number) => mask[weekdayOf(d)] === 1 && !skip.has(d);
}

/** Working days counted from `start`, found as they are needed. */
export function workCalendar(start: string, week: Week, off: readonly string[], field: string) {
  const works = worksOn(week, off);
  const days: number[] = [];
  let next = dayNumber(start);
  const day = (i: number) => {
    while (days.length <= i) {
      if (works(next)) days.push(next);
      next++;
    }
    return days[i];
  };
  /** The working day on which work ending `t` days in is done. */
  const finish = (t: number) => dateAt(day(Math.max(0, Math.ceil(t - 1e-9) - 1)), field);
  /** Working days from the start through `date`. */
  const through = (date: string) => {
    const end = dayNumber(date);
    let count = 0;
    for (let d = dayNumber(start); d <= end; d++) if (works(d)) count++;
    return count;
  };
  return { day, finish, through };
}
