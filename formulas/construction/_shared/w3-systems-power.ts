/** Whole units needed to cover `need`, ignoring floating-point dust. */
export const ceilUnits = (need: number, unit: number) => Math.max(0, Math.ceil(need / unit - 1e-9));

/** Names for chart and table rows: blanks get a number and repeats a suffix. */
export function uniqueNames(names: string[], fallback: string, taken: string[] = []): string[] {
  const used = new Set(taken.map((t) => t.toLowerCase()));
  return names.map((raw, i) => {
    const base = raw.trim().replace(/\s+/g, ' ') || `${fallback} ${i + 1}`;
    let name = base;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `${base} (${k})`;
    used.add(name.toLowerCase());
    return name;
  });
}

/**
 * The load a supply must carry at once: every load together scaled by `together` (0 to 1),
 * but never less than the largest single one.
 */
export function coincident(watts: number[], together: number) {
  let total = 0;
  let top = 0;
  for (const w of watts) {
    total += w;
    if (w > top) top = w;
  }
  return Math.max(top, total * together);
}

/** The largest extra draw one load adds while starting. */
export const startExtra = (loads: { watts: number; surge: number | null }[]) =>
  loads.reduce((m, l) => Math.max(m, (l.surge ?? l.watts) - l.watts), 0);
