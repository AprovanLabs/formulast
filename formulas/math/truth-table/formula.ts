import { check, defineFormula, f } from 'formulast';
import {
  column,
  constant,
  type Memo,
  parseLogic,
  parts,
  type Style,
  show,
  type Tree,
  variablesOf,
} from './logic';
import { minimize, type Term } from './minimize';

const MAX_VARS = 8;
const MAX_PARTS = 10;

function write(terms: Term[], vars: string[], s: Style, product: boolean): string {
  const n = vars.length;
  if (!terms.length) return constant(product, s);
  if (terms.some((t) => t.care === 0)) return constant(!product, s);
  const join = (op: 'and' | 'or', xs: Tree[]) => xs.reduce((a, b) => ({ op, a, b }));
  const groups = terms.map((t) => {
    const lits: Tree[] = [];
    vars.forEach((name, i) => {
      const bit = 1 << (n - 1 - i);
      if (!(t.care & bit)) return;
      const v: Tree = { op: 'var', name };
      lits.push(!!(t.bits & bit) !== product ? v : { op: 'not', a: v });
    });
    return join(product ? 'or' : 'and', lits);
  });
  const outer = { words: [' OR ', ' AND '], symbols: [' ∨ ', ' ∧ '], code: [' || ', ' && '] }[s][
    product ? 1 : 0
  ];
  const text = groups
    .map((g) => (groups.length > 1 && 'b' in g ? `(${show(g, s)})` : show(g, s)))
    .join(outer);
  check(
    text.length <= 10000,
    'The simplified form is too long to show. Use shorter variable names.',
    'expression',
  );
  return text;
}

const order = (a: string, b: string) => {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
};
/** Longest heading that keeps the table readable. */
const WIDE = 40;

const V8 = ['a', 'b', 'c', 'd', 'e', 'g', 'h', 'k'];

export default defineFormula({
  title: 'Truth table',
  summary: 'Builds the truth table of a logic expression, simplifies it, and checks equivalence.',
  about:
    "Write logic with words or symbols. NOT: !, ~, ¬, or a trailing '. AND: &, &&, *, ∧. OR: |, ||, +, ∨. XOR: ^, ⊕, !=. Implies: ->, =>, →. If and only if: iff, <->, ==, ↔, XNOR. NAND and NOR work too. NOT binds tightest, then AND, XOR, OR, implication, and equivalence. Names are whole words, so AB is one variable. Up to 8 variables are allowed. The Quine–McCluskey method finds the form with the fewest terms and then the fewest literals. Add a second expression to test whether the two always agree.",
  tags: [
    'boolean logic',
    'propositional logic',
    'logical equivalence',
    'quine mccluskey',
    'boolean simplification',
    'tautology',
    'karnaugh map',
    'sum of products',
    'are these expressions equivalent',
    'simplify boolean expression',
  ],
  sources: [
    {
      title:
        'Quine, The Problem of Simplifying Truth Functions, American Mathematical Monthly 59 (1952)',
    },
    {
      title:
        'McCluskey, Minimization of Boolean Functions, Bell System Technical Journal 35 (1956)',
    },
  ],
  inputs: {
    expression: f.text({
      label: 'Expression',
      maxLength: 500,
      multiline: true,
      help: 'Operators: AND &, OR |, NOT !, XOR ^, ->, <->, NAND, NOR. ^ means XOR.',
    }),
    compare: f.optional(
      f.text({
        label: 'Compare with',
        maxLength: 500,
        help: 'A second expression to test for equivalence.',
      }),
    ),
    steps: f.boolean({ label: 'Show intermediate columns', default: false }),
    style: f.choice({
      label: 'Write results with',
      options: {
        words: 'Words (AND, OR, NOT)',
        symbols: 'Symbols (∧, ∨, ¬)',
        code: 'Code (&&, ||, !)',
      },
      default: 'words',
      advanced: true,
    }),
    cells: f.choice({
      label: 'Show values as',
      options: { bits: '1 and 0', letters: 'T and F' },
      default: 'bits',
      advanced: true,
    }),
  },
  outputs: {
    simplified: f.text({ label: 'Simplified form', maxLength: 10000 }),
    verdict: f.optional(f.text({ label: 'Equivalence' })),
    kind: f.choice({
      label: 'Classification',
      options: {
        tautology: 'Tautology (always true)',
        contradiction: 'Contradiction (always false)',
        contingent: 'Contingent (sometimes true)',
      },
    }),
    equivalent: f.hidden(f.optional(f.boolean({ label: 'Equivalent' }))),
    counterexample: f.optional(f.text({ label: 'First row where they differ' })),
    differences: f.optional(f.integer({ label: 'Rows that differ' })),
    trueRows: f.integer({ label: 'True rows' }),
    totalRows: f.integer({ label: 'Total rows' }),
    productOfSums: f.text({ label: 'Product of sums', maxLength: 10000 }),
    minimal: f.boolean({ label: 'Proven minimal' }),
    table: f.grid({ label: 'Truth table', max: 256, maxColumns: 24 }),
    variables: f.hidden(f.list({ label: 'Variables', of: f.text({ label: 'Variable' }) })),
    minterms: f.hidden(f.list({ label: 'Minterms', of: f.integer({ label: 'Row' }), max: 256 })),
    lead: f.choice({ label: 'Lead', options: { simplified: 'Simplified', verdict: 'Verdict' } }),
  },
  headline: 'lead',
  compute: ({ expression, compare, steps, style, cells }) => {
    const one = parseLogic(expression, 'expression');
    const two = compare?.trim() ? parseLogic(compare, 'compare') : null;
    const set = variablesOf(one, new Set());
    if (two) variablesOf(two, set);
    check(
      set.size <= MAX_VARS,
      `Use at most ${MAX_VARS} variables. This has ${set.size}.`,
      'expression',
    );
    const vars = [...set].sort(order);
    const n = vars.length;
    const total = 1 << n;
    const memo: Memo = new Map();
    const a = column(one, vars, memo);
    const b = two ? column(two, vars, memo) : null;

    const on: number[] = [];
    const off: number[] = [];
    for (let r = 0; r < total; r++) (a[r] ? on : off).push(r);
    const sop = minimize(on, n);
    const pos = minimize(off, n);

    const cell = (v: number) => (cells === 'bits' ? v : v ? 'T' : 'F');
    const cols: { name: string; v: Uint8Array }[] = vars.map((name) => ({
      name,
      v: column({ op: 'var', name }, vars),
    }));
    const inner = style === 'symbols' ? 'symbols' : 'short';
    const taken = (h: string) => cols.some((c) => c.name === h);
    const free = (h: string) => (taken(h) ? `${h} (2)` : h);
    if (steps) {
      const seen = new Set([show(one, inner)]);
      for (const p of parts(one)) {
        const h = show(p, inner);
        if (seen.has(h) || h.length > WIDE) continue;
        seen.add(h);
        if (seen.size > MAX_PARTS + 1) break;
        cols.push({ name: free(h.replace(/ /g, '\u00a0')), v: column(p, vars, memo) });
      }
    }
    cols.push({ name: free('Result'), v: a });
    let diff = 0;
    let first = -1;
    if (b && two) {
      cols.push({ name: free('Compare'), v: b });
      const d = new Uint8Array(total);
      for (let r = 0; r < total; r++)
        if (a[r] !== b[r]) {
          d[r] = 1;
          diff++;
          if (first < 0) first = r;
        }
      if (diff) cols.push({ name: free('Differs'), v: d });
    }
    const rows = Array.from({ length: total }, (_, r) => cols.map((c) => cell(c.v[r])));
    return {
      simplified: write(sop.terms, vars, style, false),
      verdict: b ? (diff ? 'Not equivalent' : 'Equivalent') : null,
      kind: !off.length
        ? ('tautology' as const)
        : !on.length
          ? ('contradiction' as const)
          : ('contingent' as const),
      equivalent: b ? diff === 0 : null,
      counterexample:
        first < 0
          ? null
          : n
            ? vars.map((v, i) => `${v} = ${cell(cols[i].v[first])}`).join(', ')
            : 'The only row',
      differences: b ? diff : null,
      trueRows: on.length,
      totalRows: total,
      productOfSums: write(pos.terms, vars, style, true),
      minimal: sop.exact && pos.exact,
      table: { columns: cols.map((c) => c.name), rows },
      variables: vars,
      minterms: on,
      lead: b ? ('verdict' as const) : ('simplified' as const),
    };
  },
  checks: {
    'One row per combination': (o) =>
      o.table.rows.length === 2 ** o.variables.length && o.totalRows === o.table.rows.length,
    'Simplified form matches the table': (o) => {
      const c = column(parseLogic(o.simplified, 'expression'), o.variables);
      return c.reduce((s, v) => s + v, 0) === o.trueRows && o.minterms.every((m) => c[m] === 1);
    },
    'Product of sums matches the table': (o) => {
      const c = column(parseLogic(o.productOfSums, 'expression'), o.variables);
      return c.reduce((s, v) => s + v, 0) === o.trueRows && o.minterms.every((m) => c[m] === 1);
    },
  },
  probes: [
    { expression: V8.join(' xor ') },
    {
      expression:
        '(((!e&c)^(e^!f))&((!b&!g)^(!d^e)))^(((g&a)&(a|!g))|((h|g)|(!g&!c)))^(((a^b)^(!c&!c))&((d|!c)|(g|!b)))|(a&b&c&d&e&f&g&h)',
    },

    {
      expression:
        '(a xor b xor c) or (d and e) or (g xor h and k) or (a and d and not k) or (b xor e and h)',
      compare: '(c or g) and (a nand k) xor (d -> e)',
      steps: true,
    },
    {
      expression:
        '((a and b) or (c and d) or (e and g)) xor ((h or k or a) and (c xor e)) xor (b nand g)',
      style: 'words',
    },
    {
      expression: V8.map(
        (v, i) =>
          `(${v} and ${V8[(i + 3) % 8]}) or (${V8[(i + 1) % 8]} xor ${V8[(i + 5) % 8]} and ${v})`,
      ).join(' xor '),
    },
  ],
  examples: [
    {
      title: 'Majority of three',
      inputs: {
        expression: '(A and B) or (A and not B and C) or (not A and B and C)',
      },
      outputs: {
        simplified: '(A AND B) OR (A AND C) OR (B AND C)',
        productOfSums: '(A OR B) AND (A OR C) AND (B OR C)',
        kind: 'contingent',
        trueRows: 4,
        minterms: [3, 5, 6, 7],
      },
    },
    {
      title: 'De Morgan’s law',
      inputs: {
        expression: 'not (p or q)',
        compare: 'not p and not q',
        style: 'symbols',
        cells: 'letters',
      },
      outputs: {
        equivalent: true,
        simplified: '¬p ∧ ¬q',
        table: {
          rows: [
            ['F', 'F', 'T', 'T'],
            ['F', 'T', 'F', 'F'],
            ['T', 'F', 'F', 'F'],
            ['T', 'T', 'F', 'F'],
          ],
        },
      },
    },
    {
      title: 'Chain of implications',
      inputs: { expression: '((p -> q) && (q -> r)) -> (p -> r)', steps: true },
      outputs: { kind: 'tautology', simplified: 'TRUE', trueRows: 8 },
    },
    {
      title: 'Implication is not its converse',
      inputs: { expression: 'rain -> wet', compare: 'wet -> rain' },
      outputs: { equivalent: false, differences: 2, counterexample: 'rain = 0, wet = 1' },
    },
    {
      title: 'Redundant consensus term',
      inputs: { expression: "A*B + A'*C + B*C", style: 'code' },
      outputs: { simplified: '(A && B) || (!A && C)', productOfSums: '(!A || B) && (A || C)' },
    },
    {
      title: 'Four-variable circuit',
      inputs: { expression: '(A & ~B) | (B & C) | (~A & ~C & D) | (A & B & D) | (C & D)' },
      outputs: { trueRows: 12, minterms: [1, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15] },
    },
    {
      title: 'Contradiction',
      inputs: { expression: 'x and not x' },
      outputs: { kind: 'contradiction', simplified: 'FALSE', trueRows: 0 },
    },
  ],
  refusals: [
    { inputs: { expression: 'A and' }, message: 'ends too soon' },
    { inputs: { expression: 'a b' }, message: 'Expected an operator' },
    { inputs: { expression: 'a|b|c|d|e|g|h|i|j' }, message: 'at most 8' },
  ],
});
