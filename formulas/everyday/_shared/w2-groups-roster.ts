import { check, f } from 'formulast';

/** Longest name accepted for a person, guest, group, or table. */
export const NAME_MAX = 40;

export const nameField = (label: string) => f.text({ label, maxLength: NAME_MAX });
export const maybeName = (label: string) => f.text({ label, maxLength: NAME_MAX, default: '' });

/** A name with stray spaces removed. */
export const tidy = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ');
/** Names match regardless of case and spacing. */
export const keyOf = (s: string | null | undefined) => tidy(s).toLowerCase();

/** Distinct names, found without regard to case. */
export function roster(raw: readonly string[], field: string, noun = 'person') {
  const names = raw.map(tidy);
  const index = new Map<string, number>();
  names.forEach((n, i) => {
    check(n, `Row ${i + 1} needs a name.`, field);
    check(
      !index.has(keyOf(n)),
      `“${n}” is listed twice. Give each ${noun} a different name, such as “${n} 2”.`,
      field,
    );
    index.set(keyOf(n), i);
  });
  const find = (s: string, where: string, row: number) => {
    const i = index.get(keyOf(s));
    check(i !== undefined, `Row ${row}: “${tidy(s)}” is not in the list.`, where);
    return i;
  };
  return { names, index, find };
}

/** Union-find over 0..n-1. */
export function unions(n: number) {
  const up = Array.from({ length: n }, (_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) {
      up[i] = up[up[i]];
      i = up[i];
    }
    return i;
  };
  return {
    root,
    join: (a: number, b: number) => {
      up[root(b)] = root(a);
    },
  };
}

/** "Ana, Ben, and 3 others" */
export function someOf(names: readonly string[], most = 3) {
  if (names.length <= 1) return names.join('');
  if (names.length <= most)
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const rest = names.length - most;
  return `${names.slice(0, most).join(', ')} and ${rest} other${rest === 1 ? '' : 's'}`;
}
