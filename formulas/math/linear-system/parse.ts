import { check } from 'formulast';

export interface System {
  names: string[];
  rows: number[][];
}

const PLAIN = '(?:\\d+\\.?\\d*|\\.\\d+)';
const NUM = `${PLAIN}(?:e[-+]?\\d+)?`;

function number(s: string): number {
  const [a, b] = s.split('/');
  const v = b === undefined ? Number(a) : Number(a) / Number(b);
  check(
    Number.isFinite(v) && Math.abs(v) <= 1e12,
    `“${s.slice(0, 20)}” is out of range or divides by zero.`,
    'equations',
  );
  return v;
}

/** Adds the terms of one side into `into`, times `side`. The constant lives under ''. */
function side(text: string, sign: number, into: Map<string, number>, line: string) {
  // In equations an e is always an unknown, so exponents are left out.
  const term = new RegExp(`([+-]?)(${PLAIN}(?:/${PLAIN})?)?\\*?([a-z]\\d?)?`, 'y');
  let at = 0;
  check(text.length > 0, `“${line}” is missing one side of the equals sign.`, 'equations');
  while (at < text.length) {
    term.lastIndex = at;
    const m = term.exec(text)!;
    const [all, s, k, v] = m;
    check(
      all && (k || v) && (at === 0 || s) && !(all.includes('*') && !(k && v)),
      `Couldn’t read “${line}”. Write terms like 3x - 2y = 7.`,
      'equations',
    );
    const value = (k ? number(k) : 1) * (s === '-' ? -1 : 1) * sign;
    const key = v ?? '';
    into.set(key, (into.get(key) ?? 0) + value);
    at += all.length;
  }
}

export function parseSystem(text: string): System {
  const lines = text
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  check(lines.length > 0, 'Enter at least one equation.', 'equations');
  check(lines.length <= 8, 'Use at most 8 equations.', 'equations');
  if (!lines.some((l) => l.includes('='))) {
    const rows = lines.map((l) =>
      l
        .split(/[\s,|]+/)
        .filter(Boolean)
        .map((s) => {
          const t = s.replace(/^−/, '-');
          check(
            new RegExp(`^[-+]?${NUM}(/${NUM})?$`).test(t),
            `“${s.slice(0, 20)}” isn’t a number. Include an equals sign to write equations.`,
            'equations',
          );
          return number(t);
        }),
    );
    const w = rows[0].length;
    check(
      w >= 2 && rows.every((r) => r.length === w),
      'Give each row the same count: the coefficients, then the constant.',
      'equations',
    );
    check(w <= 7, 'Use at most 6 unknowns.', 'equations');
    const names = ['x', 'y', 'z', 'w', 'v', 'u'].slice(0, w - 1);
    return { names, rows };
  }
  const parsed = lines.map((line) => {
    const t = line.toLowerCase().replace(/[−–]/g, '-').replace(/×/g, '*').replace(/\s+/g, '');
    const parts = t.split('=');
    check(parts.length === 2, `“${line.slice(0, 40)}” needs exactly one equals sign.`, 'equations');
    const into = new Map<string, number>();
    side(parts[0], 1, into, line.slice(0, 40));
    side(parts[1], -1, into, line.slice(0, 40));
    return into;
  });
  const names = [...new Set(parsed.flatMap((m) => [...m.keys()]))].filter(Boolean).sort();
  check(names.length > 0, 'Include at least one unknown, such as x.', 'equations');
  check(names.length <= 6, 'Use at most 6 unknowns.', 'equations');
  return {
    names,
    rows: parsed.map((m) => [...names.map((n) => m.get(n) ?? 0), -(m.get('') ?? 0) || 0]),
  };
}
