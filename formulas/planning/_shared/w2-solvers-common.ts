import { check } from 'formulast';

/** Trimmed names, refusing blanks and repeats. */
export function uniqueNames(names: readonly string[], noun: string, field: string): string[] {
  const seen = new Set<string>();
  return names.map((raw, i) => {
    const name = raw.trim();
    check(name, `Give ${noun} ${i + 1} a name.`, field);
    check(
      !seen.has(name),
      `Two entries are named "${name}". Give each ${noun} its own name.`,
      field,
    );
    seen.add(name);
    return name;
  });
}

/**
 * Turns decimal numbers into whole numbers of one common unit, so sums and comparisons are
 * exact: 0.1 + 0.2 then equals 0.3. Uses the coarsest power of ten that holds every value,
 * or the finest that keeps their total below 2^48.
 */
export function fixed(values: readonly number[]) {
  let total = 0;
  for (const v of values) total += Math.abs(v);
  let scale = 1;
  while (scale < 1e12 && (total + 1) * scale * 10 < 2 ** 48) {
    if (
      values.every((v) => {
        const x = v * scale;
        return Math.abs(x - Math.round(x)) <= Math.min(1e-3, 1e-7 + 8e-16 * Math.abs(x));
      })
    )
      break;
    scale *= 10;
  }
  return {
    scale,
    to: (v: number) => Math.round(v * scale),
    from: (v: number) => v / scale || 0,
  };
}
