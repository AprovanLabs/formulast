import { check, f } from 'formulast';

type Table = Record<string, readonly [string, number]>;

/** A material picker with a custom value under "More options". */
export function materialInputs<T extends Table>(
  table: T,
  first: keyof T & string,
  unit: string,
  label: string,
  min: number,
  max: number,
) {
  type K = (keyof T & string) | 'custom';
  return {
    material: f.choice<K>({
      label: 'Material',
      default: first,
      options: Object.fromEntries([
        ...Object.entries(table).map(([k, [n, v]]) => [k, `${n} (${v} ${unit})`]),
        ['custom', 'Custom'],
      ]) as Record<K, string>,
    }),
    custom: f.optional(
      f.number({
        label,
        unit,
        min,
        max,
        advanced: true,
        help: 'Used only when the material is set to custom.',
      }),
    ),
  };
}

export function materialValue(table: Table, key: string, custom: number | null) {
  if (key !== 'custom') return table[key][1];
  check(custom !== null, 'Enter a value for the custom material.', 'custom');
  return custom;
}
