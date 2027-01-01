import { formatNumber, mean, Refused, refuse } from 'formulast';
import { budget, type ExprFunction, FUNCTIONS, type Node, parse } from 'formulast/lib/expr';
import { moneyText } from 'formulast/lib/money';
import { FAMILIES, isKeyword, tidy, translate } from './syntax';

export type Kind = 'number' | 'money' | 'percent';
export interface Val {
  v: number;
  k: Kind;
}
export type RowKind = 'heading' | 'item' | 'variable' | 'subtotal' | 'aside' | 'error';
export interface Row {
  line: number;
  kind: RowKind;
  label: string | null;
  text: string;
  val: Val | null;
  running: Val | null;
  error: string | null;
}
export interface Var extends Val {
  name: string;
  line: number;
  uses: number;
}
export interface Part {
  title: string;
  total: Val;
  items: number;
}

export const MAX_LINES = 150;
const MAX_LINE = 300;
export const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

const TOTALS = ['total', 'subtotal', 'sum'];
const GRAND = ['grandtotal', 'overall'];
const AVERAGES = ['avg', 'average'];
const PREV = ['prev', 'ans'];
const RESERVED = [...TOTALS, ...GRAND, ...AVERAGES, ...PREV];
const BANNED = ['__proto__', 'constructor', 'prototype'];
const KEEP = new Set('abs min max sum avg mean median clamp stdev hypot mod'.split(' '));
const ROUND = new Set(['round', 'floor', 'ceil', 'trunc']);

const one: ExprFunction = { args: [1, 1], fn: (x) => x };
const pair = (fn: (a: number, b: number) => number): ExprFunction => ({ args: [2, 2], fn });
const FN: Record<string, ExprFunction> = {
  money_: one,
  share_: one,
  shr_: pair((a, b) => a / b),
  // Measured against the size of the base, so a rise is always positive.
  chg_: pair((a, b) => (b - a) / Math.abs(a)),
  dsc_: pair((a, b) => (b - a) / Math.abs(b)),
};
// These markers are replaced before evaluation.
for (const w of ['of', 'off', 'on']) {
  FN[`${w}_`] = FN[`${w}N_`] = one;
  FN[`inv${w}_`] = pair((a) => a);
}

const num = (value: number): Node => ({ op: 'num', value });
const bin = (op: '+' | '-' | '*' | '/', a: Node, b: Node): Node => ({ op, a, b });
/** The factor a phrase multiplies by: 20% off gives 0.8. */
const factor = (w: string, r: Node) => (w === 'of' ? r : bin(w === 'off' ? '-' : '+', num(1), r));

/** Replaces a node of the parsed tree, which the parser's evaluator then reads. */
function become(n: Node, to: Node) {
  const o = n as unknown as Record<string, unknown>;
  for (const k of Object.keys(o)) delete o[k];
  Object.assign(o, to);
}

/** Applies percentages in place and tells whether the result is money, a percentage, or a number. */
function lower(
  root: Node,
  known: (n: string) => Val | undefined,
  value: (n: Node) => number,
  scaled = false,
) {
  // Where a rate is expected, "10% * 2" scales the rate. Elsewhere it takes a share of 2.
  let scaling = scaled;
  const asRate = (x: Node): Kind => {
    const was = scaling;
    scaling = true;
    const k = go(x);
    scaling = was;
    return k;
  };
  const rate = (x: Node, w: string) =>
    asRate(x) === 'percent' ? x : refuse(`Put a percentage before "${w}", as in 20% ${w} 80.`);
  const go = (n: Node): Kind => {
    switch (n.op) {
      case 'num':
        return 'number';
      case 'var':
        return known(n.name)?.k ?? 'number';
      case 'neg':
        return go(n.a);
      case 'not':
        go(n.a);
        return 'number';
      case 'pct': {
        const a = go(n.a);
        if (a === 'money') refuse('Put the % sign on a plain number.');
        // "tax%" means the same as tax when tax already holds a percentage.
        become(n, a === 'percent' ? n.a : bin('/', n.a, num(100)));
        return 'percent';
      }
      case 'if': {
        go(n.c);
        const [a, b] = [go(n.a), go(n.b)];
        return a === b || value(n.c) ? a : b;
      }
      case 'call': {
        const f = n.name;
        const args = n.args;
        if (f === 'money_' || f === 'share_') {
          go(args[0]);
          return f === 'money_' ? 'money' : 'percent';
        }
        if (f.startsWith('inv')) {
          const w = f.slice(3, -1);
          const d = factor(w, rate(args[0], w));
          const t = go(args[1]);
          become(n, bin('/', args[1], d));
          return t;
        }
        const t = go(args[0]);
        let cash = t === 'money';
        for (let i = 1; i < args.length; i++) if (go(args[i]) === 'money') cash = true;
        if (ROUND.has(f)) {
          // Percentages round in percentage points.
          if (t === 'percent')
            become(
              n,
              bin(
                '/',
                { op: 'call', name: f, args: [bin('*', args[0], num(100)), ...args.slice(1)] },
                num(100),
              ),
            );
          return t;
        }
        if (f.endsWith('_')) return 'percent';
        return !KEEP.has(f) ? 'number' : cash ? 'money' : t;
      }
    }
    if (!('b' in n)) return 'number';
    if (n.op === '*' && n.a.op === 'pct' && n.a.a.op === 'call') {
      const w = /^(of|off|on)(N?)_$/.exec(n.a.a.name);
      if (w) {
        const x = n.a.a.args[0];
        const r = w[2] ? rate(x, w[1]) : n.a;
        if (!w[2]) {
          n.a.a = x;
          go(r);
        }
        const t = go(n.b);
        n.a = factor(w[1], r);
        return t;
      }
    }
    const a = go(n.a);
    const b = (n.op === '+' || n.op === '-') && a !== 'percent' ? asRate(n.b) : go(n.b);
    const cash = a === 'money' || b === 'money';
    switch (n.op) {
      case '+':
      case '-':
        if (a !== 'percent' && b === 'percent') {
          become(n, bin('*', n.a, bin(n.op, num(1), n.b)));
          return a;
        }
        return cash ? 'money' : a === b ? a : 'number';
      case '*':
        if (cash) return 'money';
        if (a === b) return a;
        return scaling ? 'percent' : 'number';
      case '/':
        if (b === 'number') return a;
        return a === 'money' && b === 'percent' ? a : 'number';
      case '%':
        return a;
      case '^':
        return a === 'money' ? a : 'number';
      default:
        return 'number';
    }
  };
  return go(root);
}

/** The currency of a sheet after one more amount. A bare $ fits any dollar. */
function merge(cur: string | null, c: string): string {
  if (!cur || cur === c) return c;
  if (FAMILIES.get(cur)?.includes(c)) return c;
  if (FAMILIES.get(c)?.includes(cur)) return cur;
  const name = (x: string) => FAMILIES.get(x)?.[0] ?? x;
  return refuse(
    `This sheet mixes ${name(cur)} and ${name(c)}. Amounts aren't converted between currencies.`,
  );
}

/** What may follow a leading #3 when it refers to a line. */
const AFTER_REF = /^#\d+\s*(?:$|[-+*/^%×·÷−–<>=!&|?²³≤≥≠])/;
const WORD_REF =
  /^#\d+\s*(?:x\b|x\d|as\b|in\b|to\b|is\b|of\b|off\b|on\b|and\b|or\b|per\s*cent|percent|pct\b)/i;
/** Whether a line that opens with #3 uses it as a reference. */
function refers(t: string, known: (n: string) => Val | undefined) {
  if (AFTER_REF.test(t)) return true;
  if (!WORD_REF.test(t)) return false;
  // "#2 to do list" is a heading; "#2 to #1 as %" is a calculation.
  if (/^#\d+\s*(?:x\b|x\d|of\b|off\b|per|pct)/i.test(t)) return true;
  const last = /^\S+\s+\w+\s+([A-Za-z_]\w*)$/.exec(t)?.[1];
  return (
    /%|per\s*cent|pct\b|#\d+.*#\d+|[\d)]\s*$|\bwhat\s*\??$/i.test(t) || (!!last && !!known(last))
  );
}

export interface Options {
  countVariables: boolean;
  degrees: boolean;
  strict: boolean;
}

export function evaluateSheet(text: string, o: Options) {
  const lines = text.split(/\r?\n/);
  const work = budget(25000);
  const rows: Row[] = [];
  const vars = new Map<string, Var>();
  const byLine = new Map<number, Val>();
  /** Variables named like constants, such as e = 5. */
  const shadows = new Set<string>();
  const parts: Part[] = [];
  let currency: string | null = null;
  let prev: Val | null = null;
  let used = 0;

  let title = '';
  let items: number[] = [];
  let total: Val = { v: 0, k: 'number' };
  let count = 0;
  let carried = 0;
  let carriedKind: Kind = 'number';
  let carriedCount = 0;

  const close = () => {
    if (count) {
      parts.push({ title: title || `Section ${parts.length + 1}`, total, items: count });
      carried += total.v;
      carriedCount += count;
      if (total.k === 'money') carriedKind = 'money';
    }
    [items, total, count, title] = [[], { v: 0, k: 'number' }, 0, ''];
  };
  const grand = (): Val => ({
    v: tidy(carried + total.v),
    k: total.k === 'money' ? 'money' : carriedKind,
  });

  const known = (n: string): Val | undefined => {
    const low = n.toLowerCase();
    const own = vars.get(n);
    if (own) return own;
    if (PREV.includes(low)) return prev ?? undefined;
    if (TOTALS.includes(low)) return total;
    if (GRAND.includes(low)) return grand();
    if (AVERAGES.includes(low)) return items.length ? { v: mean(items), k: total.k } : undefined;
    const m = /^line(\d+)$/.exec(low);
    return m ? byLine.get(Number(m[1])) : undefined;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    const line = i + 1;
    if (!raw) {
      if (count) close();
      continue;
    }
    if (raw.length > MAX_LINE)
      refuse(`Line ${line} is longer than ${MAX_LINE} characters.`, 'notes');
    if (raw.startsWith('//')) continue;
    const clean = raw
      .replace(/\/\/.*$/, '')
      .replace(/#(?!\d).*$/, '')
      .trim();
    if (raw.startsWith('#') && !refers(clean, known)) {
      if (++used > MAX_LINES) refuse(`Keep the sheet to ${MAX_LINES} lines.`, 'notes');
      close();
      title = clip(raw.replace(/^#+/, '').trim(), 80);
      if (title)
        rows.push({
          line,
          kind: 'heading',
          label: title,
          text: '',
          val: null,
          running: null,
          error: null,
        });
      continue;
    }
    if (++used > MAX_LINES) refuse(`Keep the sheet to ${MAX_LINES} lines.`, 'notes');

    let body = clean.replace(/#(\d+)(?=[A-Za-z_])/g, 'line$1 ').replace(/#(\d+)/g, 'line$1');
    let label: string | null = null;
    const lab = /^([^:?=()"']{1,60}?|"[^"]{1,60}")\s*:(?!=)\s*(.*)$/.exec(body);
    if (lab && /[^\d\s.]/.test(lab[1])) {
      label = lab[1].replace(/"/g, '').trim();
      body = lab[2].trim();
    } else {
      const q = /^"([^"]{1,60})"\s*(.*)$/.exec(body);
      if (q) [label, body] = [q[1].trim(), q[2].trim()];
    }
    const row: Row = {
      line,
      kind: 'item',
      label,
      text: clip(body, MAX_LINE),
      val: null,
      running: null,
      error: null,
    };
    rows.push(row);
    try {
      if (!body) refuse('Add a calculation after the label.');
      const asg = /^([A-Za-z_]\w*)\s*([-+*/]?):?=(?!=)\s*(\S.*)$/.exec(body);
      let name: string | null = null;
      let src = body;
      let more = false;
      if (asg) {
        name = asg[1];
        src = asg[3];
        if (name.length > 30) refuse('Keep names under 30 characters.');
        const low = name.toLowerCase();
        if (BANNED.includes(name) || isKeyword(name)) refuse(`"${name}" can't be used as a name.`);
        if (name.endsWith('_')) refuse('End names with a letter or digit.');
        if (RESERVED.includes(low) || /^line\d+$/.test(low))
          refuse(`"${name}" is reserved. Choose another name.`);
        if (asg[2]) {
          if (!vars.has(name)) refuse(`Give ${name} a value before using ${asg[2]}=.`);
          src = `${name} ${asg[2]} (${src})`;
        }
      } else if (/^([*/^×÷·]|[xX]\s+[\d.($€£¥₹₩])/.test(src) && !vars.has(src[0])) {
        if (!prev) refuse('There is no earlier result to continue from.');
        src = `prev ${src}`;
      } else if (prev && /^[-+−–]/.test(src)) more = true;
      let cur: string | null = currency;
      const env = {
        known: (n: string) => !!known(n),
        alias: (n: string) => (shadows.size && shadows.has(n) ? `${n}_` : n),
        spend: (n: number) => {
          work.left -= 6 * n;
          if (work.left < 0) refuse('Too much work.');
        },
        money: (c: string) => {
          cur = merge(cur, c);
        },
      };
      const opts = { functions: FN, budget: work, degrees: o.degrees };
      const look = (n: string) => known(n.endsWith('_') ? n.slice(0, -1) : n);
      let code = translate(src.trim(), env);
      let e = parse(code, opts);
      const scope: Record<string, number> = {};
      for (const v of e.variables) {
        const val = look(v);
        if (!val) {
          const low = v.toLowerCase();
          if (PREV.includes(low)) refuse('There is no earlier result yet.');
          if (AVERAGES.includes(low)) refuse('There is nothing to average in this section yet.');
          if (/^line\d+$/.test(low)) refuse(`Line ${low.slice(4)} has no result above this one.`);
          if (FUNCTIONS.includes(v)) refuse(`Write ${v}(…) with parentheses.`);
          if (isKeyword(v)) refuse(`"${v}" doesn't fit here.`);
          refuse(`"${clip(v, 30)}" has no value yet. Define it above, as in ${clip(v, 30)} = 10.`);
        }
        scope[v] = val!.v;
      }
      const value = (n: Node) => {
        const whole = { ...e.ast };
        become(e.ast, n);
        const v = e.evaluate(scope);
        become(e.ast, whole as Node);
        return v;
      };
      let kind = lower(e.ast, look, value, asg?.[2] === '*' || (more && prev!.k !== 'percent'));
      // "+ 10%" and "- 10%" on their own line adjust the result above.
      if (more && kind === 'percent' && prev!.k !== 'percent') {
        code = `prev ${code}`;
        scope.prev = prev!.v;
        e = parse(code, opts);
        kind = lower(e.ast, look, value);
      }
      work.left -= 400 * (code.match(/fact|!(?!=)/g)?.length ?? 0);
      const v = e.evaluate(scope);
      if (!Number.isFinite(v)) refuse('No finite result. Check for division by zero.');
      if (!Number.isFinite(total.v + v) || !Number.isFinite(carried + total.v + v))
        refuse('The total is too large.');
      const val: Val = { v: tidy(v) + 0, k: kind };
      currency = cur;
      row.val = val;
      byLine.set(line, val);
      prev = val;
      const refs = e.variables.map((n) => (n.endsWith('_') ? n.slice(0, -1) : n));
      const names = refs.map((n) => (vars.has(n) ? '' : n.toLowerCase()));
      for (const n of refs) {
        const own = vars.get(n);
        if (own) own.uses++;
      }
      const restates = names.some((n) => TOTALS.includes(n));
      const aside =
        kind === 'percent' || names.some((n) => GRAND.includes(n) || AVERAGES.includes(n));
      if (name) {
        row.kind = 'variable';
        row.label = label ?? name;
        if (!vars.has(name) && !parse(name).variables.length) shadows.add(name);
        vars.set(name, { ...val, name, line, uses: vars.get(name)?.uses ?? 0 });
      }
      if (name && !o.countVariables) continue;
      if (aside) {
        if (!name) row.kind = 'aside';
        continue;
      }
      if (restates) {
        if (!name) row.kind = 'subtotal';
        total = { v: val.v, k: val.k };
        if (!count) count = 1;
      } else {
        items.push(val.v);
        count++;
        total = { v: tidy(total.v + val.v) + 0, k: val.k === 'money' ? 'money' : total.k };
      }
      row.running = total;
      // Within a money section, bare amounts are money too.
      if (total.k === 'money' && !name) val.k = 'money';
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      if (work.left < 0) refuse('This sheet takes too much work. Shorten it.', 'notes');
      const msg = clip(
        err.message.replace(/\b(?:money|share|shr|chg|dsc|(?:inv)?(?:of|off|on)N?)_/g, 'that'),
        200,
      );
      if (o.strict) refuse(`Line ${line}: ${msg}`, 'notes');
      Object.assign(row, { kind: 'error', val: null, running: null, error: msg });
    }
  }
  close();
  return {
    rows,
    vars: [...vars.values()],
    parts,
    grand: grand(),
    count: carriedCount,
    last: prev as Val | null,
    currency: currency && (FAMILIES.get(currency)?.[0] ?? currency),
  };
}

export function show(x: Val, currency: string, places: number | null): string {
  if (x.k === 'money')
    return places === null ? moneyText(x.v, currency) : formatMoney(x.v, currency, places);
  if (x.k === 'percent')
    return `${formatNumber(x.v * 100, places === null ? { format: 'percent' } : { decimals: places })}%`;
  return formatNumber(x.v, places === null ? undefined : { decimals: places });
}

function formatMoney(v: number, currency: string, places: number) {
  const sign = moneyText(0, currency).replace(/[\d.,]+$/, '');
  const t = formatNumber(v, { decimals: places });
  return t.startsWith('-') ? `-${sign}${t.slice(1)}` : sign + t;
}
