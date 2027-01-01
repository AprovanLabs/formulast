import { check, Refused, refuse } from 'formulast';
import { budget, type Expr, FUNCTIONS, type Node, parse, print } from 'formulast/lib/expr';

export const MAX_VARS = 12;
export const MAX_ROWS = 24;

interface Lin {
  k: number;
  t: Map<string, number>;
}
export interface Constraint {
  label: string;
  /** Coefficients of the left side once variables are gathered there. */
  t: Map<string, number>;
  op: '<=' | '>=' | '=';
  b: number;
  /** Constant written on the left, kept so that activity reads as written. */
  shift: number;
}

const scaled = (l: Lin, s: number): Lin => ({
  k: l.k * s,
  t: new Map([...l.t].map(([v, c]) => [v, c * s])),
});
const plus = (a: Lin, b: Lin, s = 1): Lin => {
  const t = new Map(a.t);
  for (const [v, c] of b.t) t.set(v, (t.get(v) ?? 0) + s * c);
  return { k: a.k + s * b.k, t };
};

// Numbers and names as the expression parser splits them.
const TOKEN = /(?:(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?|\$|[A-Za-z_πµμΩ°][A-Za-z0-9_πµμΩ]*)/g;
const OPS: Record<string, string> = { '≤': '<=', '≥': '>=', '==': '=' };
const KEEP = new Set(['pi', 'π', 'and', 'or', 'not', ...FUNCTIONS]);

/** Whether a signed exponent such as `2e-3f` is really two terms. */
const twoTerms = (src: string, exp: string, end: number) =>
  /^[eE][-+]/.test(exp) && /^(?:\.\d*)?\s*(?:[A-Za-z_πµμΩ°([]|\.\d)/.test(src.slice(end));

/** Names used as variables anywhere in the model. */
function usedNames(texts: string[]): Set<string> {
  const out = new Set<string>();
  for (const src of texts)
    for (const m of src.matchAll(TOKEN)) {
      if (m[1] === undefined) out.add(m[0]);
      else if (m[2] && twoTerms(src, m[2], m.index + m[0].length)) out.add(m[2][0]);
    }
  return out;
}

/** Separates terms that look like scientific notation, such as `2e-3f` and `2e1`. */
function spell(src: string, used: Set<string>, field?: string): string {
  const out = src.replace(TOKEN, (all: string, num?: string, exp?: string, at?: number) => {
    if (num === undefined || !exp) return all;
    const letter = exp[0];
    if (exp[1] === '-' || exp[1] === '+')
      return used.has(letter) || twoTerms(src, exp, at! + all.length) ? `${num} ${exp}` : all;
    if (used.has(exp)) return `${num} ${exp}`;
    if (used.has(letter))
      refuse(
        `"${all}" is unclear when ${letter} is a variable. Write the number out in full, or put a space or * before the name.`,
        field,
      );
    return all;
  });
  // "50%x" and "50% (x + y)" scale what follows.
  return out.replace(/([\d)])%(\s*)(?=[A-Za-z_πµμΩ°([])(?!of\b)/g, '$1%*$2');
}

/** Text for a constant part that reads back the same. */
function text(n: Node): string {
  if (n.op === 'neg') return `(-${text(n.a)})`;
  if (n.op === 'pct') return `(${text(n.a)})%`;
  if (n.op === 'call') return `${n.name}(${n.args.map(text).join(', ')})`;
  if ('b' in n && 'a' in n && n.op !== 'if') return `(${text(n.a)} ${n.op} ${text(n.b)})`;
  return print(n);
}

/** Reads an objective and constraints written as text. */
export function readModel(objective: string, constraints: string) {
  const work = budget();
  const vars: string[] = [];
  const names = (e: Expr, field: string) => {
    for (const v of e.variables) {
      check(v.length <= 30, 'Keep variable names to 30 characters.', field);
      if (!vars.includes(v)) vars.push(v);
    }
    check(vars.length <= MAX_VARS, `Use at most ${MAX_VARS} variables.`, field);
  };

  const read = (e: Expr, field: string): Lin => {
    names(e, field);
    const bad = (): never =>
      refuse(
        'Only linear terms such as 3x + 2y work here. Variables can’t be multiplied together or put inside functions.',
        field,
      );
    const free = (n: Node): boolean =>
      n.op === 'var'
        ? false
        : n.op === 'call'
          ? n.args.every(free)
          : n.op === 'if'
            ? false
            : 'b' in n
              ? free(n.a) && free(n.b)
              : 'a' in n
                ? free(n.a)
                : true;
    const go = (n: Node): Lin => {
      switch (n.op) {
        case 'num':
          return { k: n.value, t: new Map() };
        case 'var':
          return { k: 0, t: new Map([[n.name, 1]]) };
        case 'neg':
          return scaled(go(n.a), -1);
        case 'pct':
          return scaled(go(n.a), 0.01);
        case '+':
        case '-': {
          const a = go(n.a);
          const b = go(n.b);
          const s = n.op === '+' ? 1 : -1;
          if (n.b.op === 'pct') return b.t.size ? bad() : scaled(a, 1 + s * b.k);
          return plus(a, b, s);
        }
        case '*': {
          const a = go(n.a);
          const b = go(n.b);
          return !b.t.size ? scaled(a, b.k) : !a.t.size ? scaled(b, a.k) : bad();
        }
        case '%':
          if (free(n)) break;
          return bad();
        case '/': {
          const a = go(n.a);
          const b = go(n.b);
          if (b.t.size) bad();
          check(b.k !== 0, 'Division by zero.', field);
          return scaled(a, 1 / b.k);
        }
      }
      if (!free(n)) bad();
      return {
        k: parse(text(n), { field, variables: [], budget: work }).evaluate(),
        t: new Map(),
      };
    };
    const l = e.variables.length ? go(e.ast) : { k: e.evaluate(), t: new Map<string, number>() };
    for (const v of [l.k, ...l.t.values()])
      check(
        Math.abs(v) <= 1e12 && (v === 0 || Math.abs(v) >= 1e-9),
        'Keep numbers between 1e-9 and 1e12 in size.',
        field,
      );
    return l;
  };

  const lines = constraints.split(/\r\n?|\n|;/);
  const bodies = lines.map((raw) =>
    raw
      .replace(/(#|\/\/).*$/, '')
      .trim()
      .replace(/^[^:<>=]{1,40}:/, ''),
  );
  const used = usedNames([objective, ...bodies]);
  for (const v of ['__proto__', 'constructor'])
    check(!used.has(v), `"${v}" can't be used as a name.`, 'objective');
  // Declaring every name keeps `e` and `tau` from being read as constants.
  const variables = [...used].filter((v) => !KEEP.has(v));
  const side = (s: string, field?: string) =>
    parse(spell(s, used, field), { field, variables, logic: false, budget: work });
  const obj = read(side(objective, 'objective'), 'objective');

  const rows: Constraint[] = [];
  const labels = new Set<string>();
  lines.forEach((raw, i) => {
    let line = raw.replace(/(#|\/\/).*$/, '').trim();
    if (!line) return;
    const where = `Line ${i + 1}`;
    const named = /^([^:<>=]{1,40}):(.*)$/.exec(line);
    let label = named ? named[1].trim() : '';
    if (named) line = named[2].trim();
    if (label) {
      check(!labels.has(label), `${where}: the label "${label}" is used twice.`, 'constraints');
      labels.add(label);
    } else label = line.length > 60 ? `${line.slice(0, 59)}…` : line;
    line = line.replace(/=<|[≦⩽]/g, '<=').replace(/=>|[≧⩾]/g, '>=');
    check(
      !/!=|<>|≠/.test(line),
      `${where}: "not equal" can't be used in a linear program.`,
      'constraints',
    );
    const parts = line.split(/(<=|>=|==|≤|≥|=|<|>)/);
    check(
      parts.length === 3 || parts.length === 5,
      `${where}: write a constraint such as 2x + y <= 10.`,
      'constraints',
    );
    try {
      for (let p = 0; p + 2 < parts.length; p += 2) {
        check(rows.length < MAX_ROWS, `Use at most ${MAX_ROWS} constraints.`, 'constraints');
        const r = {
          op: OPS[parts[p + 1]] ?? parts[p + 1],
          left: side(parts[p]),
          right: side(parts[p + 2]),
        };
        check(r.op !== '<' && r.op !== '>', 'Use <= or >= in place of < or >.', 'constraints');
        if (parts.length === 5)
          check(
            r.op !== '=' && parts[1].replace('≤', '<').replace('≥', '>')[0] === r.op[0],
            'A range needs both signs pointing the same way, as in 2 <= x <= 8.',
          );
        let left = read(r.left, 'constraints');
        let right = read(r.right, 'constraints');
        let op = r.op as Constraint['op'];
        // Read "5 <= x" as "x >= 5", so that limits and shadow prices refer to the constant side.
        if (!left.t.size && right.t.size) {
          [left, right] = [right, left];
          op = op === '<=' ? '>=' : op === '>=' ? '<=' : op;
        }
        const d = plus(left, right, -1);
        check(d.t.size > 0, 'Each constraint needs a variable.');
        rows.push({
          label: parts.length === 5 ? `${label} (${p === 0 ? 1 : 2})` : label,
          t: d.t,
          op,
          b: -d.k,
          shift: left.k,
        });
      }
    } catch (e) {
      if (e instanceof Refused) refuse(`${where}: ${e.message}`, 'constraints');
      throw e;
    }
  });
  check(vars.length > 0, 'The objective needs at least one variable, as in 3x + 5y.', 'objective');
  return { obj, rows, vars };
}
