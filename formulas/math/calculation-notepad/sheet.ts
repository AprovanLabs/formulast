import { formatNumber, mean, Refused, refuse } from 'formulast';
import { budget, FUNCTIONS, type Node, parse } from 'formulast/lib/expr';
import { moneyText } from 'formulast/lib/money';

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

const SIGNS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };
const CODES = ['USD', 'EUR', 'GBP', 'JPY', 'INR', 'CAD', 'AUD'];
const SCALE: Record<string, number> = {
  k: 1e3,
  K: 1e3,
  thousand: 1e3,
  M: 1e6,
  million: 1e6,
  bn: 1e9,
  billion: 1e9,
};
const TOTALS = ['total', 'subtotal', 'sum'];
const GRAND = ['grandtotal', 'overall'];
const AVERAGES = ['avg', 'average'];
const PREV = ['prev', 'ans'];
const RESERVED = [...TOTALS, ...GRAND, ...AVERAGES, ...PREV];
const BANNED = ['__proto__', 'constructor', 'prototype', 'and', 'or', 'not', 'if', 'of', 'off'];
const KEEP = [
  'abs',
  'min',
  'max',
  'sum',
  'avg',
  'mean',
  'median',
  'round',
  'floor',
  'ceil',
  'trunc',
  'clamp',
  'stdev',
];

const FN = {
  money_: { args: [1, 1] as [number, number], fn: (x: number) => x },
  pct_: { args: [1, 1] as [number, number], fn: (x: number) => x },
  share_: { args: [1, 1] as [number, number], fn: (x: number) => x },
};

const NUM = String.raw`(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?`;
const GROUP = String.raw`\((?:[^()]|\([^()]*\))*\)`;
const OPERAND = String.raw`(?:(?:[A-Za-z_]\w*)?${GROUP}|${NUM}|[A-Za-z_]\w*)`;
const PCTWORD = '(?:%|percent)';
const tidy = (x: number) => (Math.abs(x) > 1e-300 ? Number(x.toPrecision(15)) : x);

/** Rewrites everyday number and percentage spellings into plain expressions. */
function rewrite(src: string, known: (n: string) => Val | undefined, money: (c: string) => void) {
  let s = src.replace(/[−–]/g, '-').replace(/\s*=\s*$/, '');

  // Thousands separators, except inside function calls where commas separate arguments.
  if (s.includes(',')) {
    const stack: boolean[] = [];
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '(') stack.push(stack.includes(true) || /[A-Za-z_]\w*\s*$/.test(out.slice(-40)));
      else if (ch === ')') stack.pop();
      if (/\d/.test(ch) && !/[\w.,]/.test(s[i - 1] ?? '') && !stack.includes(true)) {
        const m = /^\d{1,3}(?:,\d{3})+(?![\d,])/.exec(s.slice(i));
        if (m) {
          out += m[0].replace(/,/g, '');
          i += m[0].length - 1;
          continue;
        }
      }
      out += ch;
    }
    s = out;
  }

  // 1.5k, 2 million
  s = s.replace(
    new RegExp(String.raw`(^|[^\w.])(${NUM})( ?)(k|K|M|bn|thousand|million|billion)\b`, 'g'),
    (all, pre, n, gap, w) => {
      if (known(w) || (gap && w.length < 3)) return all;
      return `${pre}${tidy(Number(n) * SCALE[w])}`;
    },
  );
  // Money.
  s = s.replace(new RegExp(String.raw`([$€£¥₹])\s*(${NUM})`, 'g'), (_, c, n) => {
    money(SIGNS[c]);
    return `money_(${n})`;
  });
  s = s.replace(new RegExp(String.raw`(${NUM})\s*([$€£¥₹])`, 'g'), (_, n, c) => {
    money(SIGNS[c]);
    return `money_(${n})`;
  });
  s = s.replace(
    new RegExp(String.raw`(${NUM})\s*(${CODES.join('|')}|dollars?|euros?)\b`, 'g'),
    (_, n, c) => {
      money(c.startsWith('d') ? 'USD' : c.startsWith('e') ? 'EUR' : c);
      return `money_(${n})`;
    },
  );
  s = s.replace(new RegExp(String.raw`\b(${CODES.join('|')})\s*(${NUM})`, 'g'), (_, c, n) => {
    money(c);
    return `money_(${n})`;
  });
  if (/[$€£¥₹]/.test(s)) refuse('Put the currency sign next to a number, as in $20.');

  // 3 x 4
  if (!known('x')) s = s.replace(/([\d)%])\s+[xX]\s+(?=[\d(A-Za-z.])/g, '$1 * ');
  s = s.replace(/\bgrand\s+total\b/gi, 'grandtotal');
  s = s.replace(/(\d)\s*percent\b/gi, '$1%');

  // Whole-line percentage questions.
  const whole: [RegExp, (a: string, b: string) => string][] = [
    [
      new RegExp(
        String.raw`^(.+?)\s+(?:as\s+(?:an?\s+)?|is\s+what\s+)${PCTWORD}\s+of\s+(.+)$`,
        'i',
      ),
      (a, b) => `share_((${a})/(${b}))`,
    ],
    [
      new RegExp(String.raw`^what\s+${PCTWORD}\s+of\s+(.+?)\s+is\s+(.+)$`, 'i'),
      (b, a) => `share_((${a})/(${b}))`,
    ],
    [
      new RegExp(
        String.raw`^(.+?)\s+(?:as\s+(?:an?\s+)?|is\s+what\s+)${PCTWORD}\s+(?:on|off|change\s+from)\s+(.+)$`,
        'i',
      ),
      (a, b) => `share_(((${a})-(${b}))/(${b}))`,
    ],
    [
      new RegExp(
        String.raw`^(?:from\s+)?(.+?)\s+to\s+(.+?)\s+(?:as|in)\s+(?:an?\s+)?${PCTWORD}(?:\s+change)?$`,
        'i',
      ),
      (a, b) => `share_(((${b})-(${a}))/(${a}))`,
    ],
    [
      new RegExp(String.raw`^(.+?)\s+(?:as|in|to)\s+(?:an?\s+)?${PCTWORD}$`, 'i'),
      (a) => `share_(${a})`,
    ],
  ];
  for (const [re, make] of whole) {
    const m = re.exec(s);
    if (m) {
      s = make(m[1], m[2] ?? '');
      break;
    }
  }

  // A named rate: "tax% of price" or "tax of price".
  const rate = (n: string) => {
    const k = known(n);
    return k?.k === 'percent' ? `(${n}*100)` : n;
  };
  s = s.replace(/\b([A-Za-z_]\w*)\s*%(?=\s*(?:of|off|on)\b|\s*$|\s*[-+*/)])/g, (all, n) =>
    known(n) ? `${rate(n)}%` : all,
  );
  s = s.replace(/\b([A-Za-z_]\w*)\s+(of|off)\s+/g, (all, n, w) =>
    known(n)?.k === 'percent' ? `(${n}*100)% ${w} ` : all,
  );
  // "price + tax" adds the rate when tax holds a percentage.
  s = s.replace(/([-+]\s*)([A-Za-z_]\w*)\b(?!\s*[(%*/^])/g, (all, op, n) =>
    known(n)?.k === 'percent' ? `${op}pct_(${n})` : all,
  );

  s = s.replace(
    new RegExp(String.raw`(${OPERAND})\s*%\s*(off|on)\s+(${OPERAND})`, 'g'),
    (_, p, w, b) => `((1 ${w === 'off' ? '-' : '+'} (${p})/100) * (${b}))`,
  );
  s = s.replace(
    new RegExp(String.raw`(${OPERAND})\s*%\s*of\s+(${GROUP}|[A-Za-z_]\w*${GROUP})`, 'g'),
    (_, p, b) => `((${p})/100 * (${b}))`,
  );
  return s;
}

/** Whether a result is money, a percentage, or a plain number. */
function kindOf(n: Node, known: (n: string) => Val | undefined): Kind {
  const of = (x: Node) => kindOf(x, known);
  switch (n.op) {
    case 'var':
      return known(n.name)?.k ?? 'number';
    case 'pct':
      return 'percent';
    case 'neg':
      return of(n.a);
    case 'if':
      return of(n.a);
    case 'call':
      if (n.name === 'money_') return 'money';
      if (n.name === 'pct_' || n.name === 'share_') return 'percent';
      if (KEEP.includes(n.name) && n.args.length) {
        const ks = n.args.map(of);
        return ks.includes('money') ? 'money' : ks[0];
      }
      return 'number';
    case '+':
    case '-': {
      const [a, b] = [of(n.a), of(n.b)];
      if (a === 'percent' && b === 'percent') return 'percent';
      return a === 'money' || b === 'money' ? 'money' : 'number';
    }
    case '*': {
      const [a, b] = [of(n.a), of(n.b)];
      if (a === 'money' || b === 'money') return 'money';
      return a === 'percent' && b === 'percent' ? 'percent' : 'number';
    }
    case '/': {
      const [a, b] = [of(n.a), of(n.b)];
      return a === 'money' && b !== 'money' ? 'money' : 'number';
    }
    case '^':
      return of(n.a) === 'money' ? 'money' : 'number';
    default:
      return 'number';
  }
}

const isRate = (n: Node) => n.op === 'pct' || (n.op === 'call' && n.name === 'pct_');

/** Turns `a + rate` into `a * (1 + rate)` when the rate is a named percentage. */
function applyRates(n: Node, known: (n: string) => Val | undefined): Node {
  const go = (x: Node) => applyRates(x, known);
  if (n.op === 'call') return { ...n, args: n.args.map(go) };
  if (n.op === 'if') return { ...n, c: go(n.c), a: go(n.a), b: go(n.b) };
  if ('b' in n) {
    const [a, b] = [go(n.a), go(n.b)];
    if ((n.op === '+' || n.op === '-') && isRate(b) && kindOf(a, known) !== 'percent') {
      const one: Node = { op: 'num', value: 1 };
      return { op: '*', a, b: { op: n.op, a: one, b: { op: 'call', name: 'pct_', args: [b] } } };
    }
    if ((n.op === '+' || n.op === '-') && b.op === 'pct')
      return { op: n.op, a, b: { op: 'call', name: 'pct_', args: [b] } };
    return { ...n, a, b };
  }
  return 'a' in n ? { ...n, a: go(n.a) } : n;
}

const atom = (n: Node) =>
  n.op === 'num' || n.op === 'var' || n.op === 'call' ? write(n) : `(${write(n)})`;

function write(n: Node): string {
  switch (n.op) {
    case 'num':
      return String(n.value);
    case 'var':
    case 'unit':
      return n.name;
    case 'neg':
      return `-${atom(n.a)}`;
    case 'not':
      return `not ${atom(n.a)}`;
    case 'pct':
      return `${atom(n.a)}%`;
    case 'if':
      return `if(${write(n.c)}, ${write(n.a)}, ${write(n.b)})`;
    case 'call':
      return `${n.name}(${n.args.map(write).join(', ')})`;
    default: {
      const flat = (n.op === '+' || n.op === '-') && (n.a.op === '+' || n.a.op === '-');
      return `${flat ? write(n.a) : atom(n.a)} ${n.op} ${atom(n.b)}`;
    }
  }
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
    if (raw.startsWith('#') && !/^#\d+\s*($|[-+*/^%)])/.test(raw)) {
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

    let body = raw
      .replace(/\/\/.*$/, '')
      .replace(/#(?!\d).*$/, '')
      .trim();
    body = body.replace(/#(\d+)/g, 'line$1');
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
      const asg = /^([A-Za-z_]\w*)\s*([-+*/]?):?=(?!=)\s*(.*)$/.exec(body);
      let name: string | null = null;
      let src = body;
      if (asg) {
        name = asg[1];
        src = asg[3];
        if (name.length > 30) refuse('Keep names under 30 characters.');
        if (BANNED.includes(name) || /_$/.test(name)) refuse(`"${name}" can't be used as a name.`);
        if (RESERVED.includes(name.toLowerCase()) || /^line\d+$/i.test(name))
          refuse(`"${name}" is reserved. Choose another name.`);
        if (asg[2]) {
          if (!vars.has(name)) refuse(`Give ${name} a value before using ${asg[2]}=.`);
          src = `${name} ${asg[2]} (${src})`;
        }
      } else if (/^([*/^×÷]|\+\s*[\d.]+\s*%)/.test(src)) {
        if (!prev) refuse('There is no earlier result to continue from.');
        src = `prev ${src}`;
      }
      const seen: string[] = [];
      src = rewrite(src.trim(), known, (c) => seen.push(c));
      let cur: string | null = currency;
      for (const c of seen) {
        const dollars = (x: string) => ['USD', 'CAD', 'AUD'].includes(x);
        if (cur && cur !== c && !(dollars(cur) && dollars(c) && (cur === 'USD' || c === 'USD')))
          refuse(`This sheet mixes ${cur} and ${c}. Amounts aren't converted between currencies.`);
        if (!cur || cur === 'USD') cur = c;
      }
      const opts = { functions: FN, budget: work, degrees: o.degrees };
      let e = parse(src, opts);
      const scope: Record<string, number> = {};
      for (const v of e.variables) {
        const val = known(v);
        if (!val) {
          const low = v.toLowerCase();
          if (PREV.includes(low)) refuse('There is no earlier result yet.');
          if (AVERAGES.includes(low)) refuse('There is nothing to average in this section yet.');
          if (/^line\d+$/.test(low)) refuse(`Line ${low.slice(4)} has no result above this one.`);
          if (FUNCTIONS.includes(v)) refuse(`Write ${v}(…) with parentheses.`);
          refuse(`"${clip(v, 30)}" has no value yet. Define it above, as in ${clip(v, 30)} = 10.`);
        }
        scope[v] = val!.v;
      }
      const kind = kindOf(e.ast, known);
      if (src.includes('%') || src.includes('pct_'))
        e = parse(write(applyRates(e.ast, known)), opts);
      work.left -= 400 * (src.match(/fact|!(?!=)/g)?.length ?? 0);
      const v = e.evaluate(scope);
      if (!Number.isFinite(v)) refuse('No finite result. Check for division by zero.');
      if (!Number.isFinite(total.v + v) || !Number.isFinite(carried + total.v + v))
        refuse('The total is too large.');
      const val: Val = { v: tidy(v) + 0, k: kind };
      currency = cur;
      row.val = val;
      byLine.set(line, val);
      prev = val;
      const names = e.variables.map((n) => (vars.has(n) ? '' : n.toLowerCase()));
      for (const n of e.variables) {
        const own = vars.get(n);
        if (own) own.uses++;
      }
      const restates = names.some((n) => TOTALS.includes(n));
      const aside =
        kind === 'percent' || names.some((n) => GRAND.includes(n) || AVERAGES.includes(n));
      if (name) {
        row.kind = 'variable';
        row.label = label ?? name;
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
      const msg = clip(err.message.replace(/(money|pct|share)_/g, 'that'), 200);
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
    currency: currency as string | null,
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
