import { check, f } from 'formulast';
import type { Node } from 'formulast/lib/expr';

/** A name people can use inside an expression. */
export const nameInput = () => f.text({ label: 'Name', maxLength: 24 });

/** Checks the names of an input table and returns them trimmed, with their positions. */
export function namesOf(rows: { name: string }[], field: string): Map<string, number> {
  const names = new Map<string, number>();
  rows.forEach((r, i) => {
    const n = r.name.trim();
    check(
      /^[A-Za-z_][A-Za-z0-9_]*$/.test(n),
      `Row ${i + 1}: use a name made of letters, digits, and underscores, such as "price" or "x1".`,
      field,
    );
    check(
      !['and', 'or', 'not', 'if', 'of', '__proto__', 'constructor'].includes(n),
      `"${n}" can't be used as a name.`,
      field,
    );
    check(!names.has(n), `The name "${n}" is used twice.`, field);
    names.set(n, i);
  });
  return names;
}

/** The nodes directly below one. */
export function below(n: Node): Node[] {
  if (n.op === 'call') return n.args;
  if (n.op === 'if') return [n.c, n.a, n.b];
  if ('b' in n) return [n.a, n.b];
  return 'a' in n ? [n.a] : [];
}

/** Every node of a tree. */
export function nodes(n: Node, out: Node[] = []): Node[] {
  out.push(n);
  for (const c of below(n)) nodes(c, out);
  return out;
}
