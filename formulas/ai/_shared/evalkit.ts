import { check, f } from 'formulast';

export const numbers = (
  label: string,
  o: { min?: number; max?: number; lo?: number; hi?: number; help?: string; whole?: boolean },
) => {
  const item = { label: 'Value', min: o.lo ?? 0, max: o.hi ?? 1e12 };
  return f.list({
    label,
    help: o.help,
    of: o.whole ? f.integer(item) : f.number(item),
    min: o.min ?? 1,
    max: o.max ?? 500,
  });
};

export function pairUp(a: unknown[], b: unknown[], field: string) {
  check(
    a.length === b.length,
    `Both lists need the same length, but they have ${a.length} and ${b.length} values.`,
    field,
  );
}

export const GIB = 2 ** 30;
/** Rounds up, ignoring floating-point noise. */
export const up = (x: number) => Math.ceil(x - Math.abs(x) * 1e-12);
