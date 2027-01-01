import { check, refuse } from 'formulast';

export const MAX_ELEMENTS = 100;
export const MAX_UNKNOWNS = 60;

export interface Element {
  name: string;
  kind: 'R' | 'V' | 'I';
  /** Node indexes; -1 is ground. */
  a: number;
  b: number;
  value: number;
  /** Row of a voltage source's current. */
  k: number;
}

export interface Circuit {
  elements: Element[];
  nodes: string[];
  index: Map<string, number>;
  size: number;
  notes: string[];
}

const SCALE = new Map<string, number>([
  ['t', 1e12],
  ['g', 1e9],
  ['meg', 1e6],
  ['k', 1e3],
  ['', 1],
  ['m', 1e-3],
  ['u', 1e-6],
  ['µ', 1e-6],
  ['μ', 1e-6],
  ['n', 1e-9],
  ['p', 1e-12],
  ['f', 1e-15],
]);
const UNIT: Record<string, string> = { R: '(?:ohms?|Ω|r)?', V: '(?:v|volts?)?', I: '(?:a|amps?)?' };
const NUM = '([+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[+-]?\\d+)?)';
const PATTERN = new Map(
  Object.keys(UNIT).map((k) => [k, new RegExp(`^${NUM}(meg|[tgkmuµμnpf])?${UNIT[k]}$`, 'i')]),
);

const clip = (t: string) => (t.length > 24 ? `${t.slice(0, 23)}…` : t);
const fail = (m: string): never => refuse(m, 'netlist');

export const nodeKey = (n: string) => {
  const k = n.trim().toLowerCase();
  return k === 'gnd' ? '0' : k;
};

function readValue(raw: string, kind: string, at: string): number {
  const euro = kind === 'R' ? /^(\d+)([kKmMrR])(\d+)$/.exec(raw) : null;
  if (euro) {
    const s =
      euro[2] === 'M' ? 1e6 : euro[2].toLowerCase() === 'k' ? 1e3 : euro[2] === 'm' ? 1e-3 : 1;
    return Number(`${euro[1]}.${euro[3]}`) * s;
  }
  const m = PATTERN.get(kind)!.exec(raw);
  if (!m)
    fail(
      `${at}: can’t read the value "${clip(raw)}". Write a number such as 220, 4.7k, 2meg, or 1e-3.`,
    );
  if (m![2] === 'M')
    fail(
      `${at}: "${clip(raw)}" is ambiguous, since SPICE reads M as milli. Write meg for mega or m for milli.`,
    );
  return Number(m![1]) * SCALE.get((m![2] ?? '').toLowerCase())!;
}

const IGNORED = new Set([
  '.op',
  '.end',
  '.backanno',
  '.probe',
  '.print',
  '.plot',
  '.options',
  '.option',
  '.width',
  '.tran',
  '.ac',
  '.save',
]);
const OTHER = new Map([
  ['C', 'Capacitors are open circuits at DC, so leave this line out'],
  ['L', 'Inductors are short circuits at DC, so join the two nodes or use a 0 V source'],
  ['D', 'Diodes aren’t supported'],
  ['Q', 'Transistors aren’t supported'],
  ['M', 'Transistors aren’t supported'],
  ['E', 'Dependent sources aren’t supported'],
  ['F', 'Dependent sources aren’t supported'],
  ['G', 'Dependent sources aren’t supported'],
  ['H', 'Dependent sources aren’t supported'],
  ['X', 'Subcircuits aren’t supported'],
]);

export function parse(text: string): Circuit {
  const lines: { n: number; t: string }[] = [];
  const raw = text.split(/\r\n|\r|\n/);
  for (let i = 0; i < raw.length; i++) {
    let t = raw[i].trim();
    if (!t || t[0] === '*' || t[0] === '#') continue;
    t = t.split(/;|\/\/|\s\$/)[0].trim();
    if (!t) continue;
    if (t[0] === '+' && lines.length) lines[lines.length - 1].t += ` ${t.slice(1)}`;
    else lines.push({ n: i + 1, t });
    if (lines.length > MAX_ELEMENTS + 20) fail(`Use at most ${MAX_ELEMENTS} elements.`);
  }
  const elements: Element[] = [];
  const nodes: string[] = [];
  const index = new Map<string, number>([['0', -1]]);
  const names = new Set<string>();
  const notes: string[] = [];
  let sources = 0;
  let grounded = false;
  const node = (n: string, at: string) => {
    if (n.length > 24 || !/^[A-Za-z0-9_.:+\-#$]+$/.test(n))
      fail(`${at}: node names use up to 24 letters, digits, or _ . : + - # $.`);
    const k = nodeKey(n);
    if (k === '0') grounded = true;
    let i = index.get(k);
    if (i === undefined) {
      i = nodes.length;
      nodes.push(n);
      index.set(k, i);
    }
    return i;
  };
  for (const { n, t } of lines) {
    const at = `Line ${n}`;
    const w = t.replace(/[(),]/g, ' ').trim().split(/\s+/);
    const head = w[0];
    if (head[0] === '.') {
      const cmd = head.toLowerCase();
      if (cmd === '.end') break;
      if (!IGNORED.has(cmd))
        fail(
          `${at}: ${clip(head)} isn’t supported. Write plain values in place of parameters and subcircuits.`,
        );
      if (cmd !== '.op' && cmd !== '.backanno' && notes.length < 5)
        notes.push(`${at}: ignored ${clip(head)}; only the DC operating point is solved.`);
      continue;
    }
    const kind = head.charAt(0).toUpperCase();
    if (kind !== 'R' && kind !== 'V' && kind !== 'I') {
      const why = OTHER.get(kind);
      fail(
        `${at}: ${why && w.length >= 3 ? `${why}.` : `"${clip(head || t.trim())}" isn’t an element.`} Start each line with R, V, or I, such as "R1 in out 1k", and comments with *.`,
      );
    }
    if (head.length > 24 || !/^[A-Za-z0-9_.:+\-#$]+$/.test(head))
      fail(`${at}: element names use up to 24 letters, digits, or _ . : + - # $.`);
    if (names.has(head.toLowerCase())) fail(`${at}: the name ${head} is used twice.`);
    names.add(head.toLowerCase());
    let rest = w.slice(3);
    if (kind !== 'R' && rest[0]?.toLowerCase() === 'dc') rest = rest.slice(1);
    if (kind === 'R' && rest[0]) rest[0] = rest[0].replace(/^r=/i, '');
    if (w.length < 4 || !rest.length) fail(`${at}: write ${head} as "${head} node1 node2 value".`);
    if (kind !== 'R' && rest.length === 3 && rest[1].toLowerCase() === 'ac')
      rest = rest.slice(0, 1);
    if (rest.length > 1)
      fail(`${at}: unexpected "${clip(rest[1])}" after the value. Give one DC value per element.`);
    const value = readValue(rest[0], kind, at);
    if (kind === 'R') {
      if (!(value >= 1e-3 && value <= 1e10))
        fail(
          `${at}: resistance must be between 1 mΩ and 10 GΩ.${value === 0 ? ' For a short, join the nodes or use a 0 V source.' : ''}`,
        );
    } else if (!(Math.abs(value) <= 1e9)) fail(`${at}: source values must be within ±1e9.`);
    const a = node(w[1], at);
    const b = node(w[2], at);
    if (a === b) fail(`${at}: both ends of ${head} are on the same node.`);
    if (elements.length >= MAX_ELEMENTS) fail(`Use at most ${MAX_ELEMENTS} elements.`);
    elements.push({
      name: head,
      kind: kind as Element['kind'],
      a,
      b,
      value,
      k: kind === 'V' ? sources++ : -1,
    });
  }
  if (!elements.length) fail('Add at least one element, such as "V1 in 0 5".');
  if (!grounded) fail('Connect at least one element to ground, named 0 or gnd.');
  const size = nodes.length + sources;
  if (size > MAX_UNKNOWNS)
    fail(
      `This circuit has ${size} unknowns (nodes plus voltage sources). Use at most ${MAX_UNKNOWNS}.`,
    );
  for (const e of elements) if (e.k >= 0) e.k += nodes.length;
  inspect(elements, nodes);
  return { elements, nodes, index, size, notes };
}

/** Refuses loops of voltage sources and nodes with no path to ground. */
function inspect(elements: Element[], nodes: string[]) {
  const sets = () => {
    const up = Array.from({ length: nodes.length + 1 }, (_, i) => i);
    const find = (i: number) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
    return { find, join: (a: number, b: number) => (up[find(a + 1)] = find(b + 1)) };
  };
  const v = sets();
  const all = sets();
  for (const e of elements) {
    if (e.kind === 'I') continue;
    if (e.kind === 'V') {
      if (v.find(e.a + 1) === v.find(e.b + 1))
        fail(
          `${e.name} closes a loop made only of voltage sources, so its current is undefined. Put a small resistor in series.`,
        );
      v.join(e.a, e.b);
    }
    all.join(e.a, e.b);
  }
  for (let i = 0; i < nodes.length; i++)
    if (all.find(i + 1) !== all.find(0))
      fail(
        `Node ${nodes[i]} floats: no path of resistors or voltage sources reaches ground. Add one, such as a 1g resistor.`,
      );
}

/** Solves A·x = b in place by Gaussian elimination with partial pivoting. */
function eliminate(A: Float64Array, b: Float64Array, n: number): Float64Array {
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r * n + c]) > Math.abs(A[p * n + c])) p = r;
    if (p !== c) {
      for (let j = c; j < n; j++) {
        const t = A[c * n + j];
        A[c * n + j] = A[p * n + j];
        A[p * n + j] = t;
      }
      const t = b[c];
      b[c] = b[p];
      b[p] = t;
    }
    const d = A[c * n + c];
    check(d !== 0 && Number.isFinite(d), 'This circuit has no unique solution.', 'netlist');
    for (let r = c + 1; r < n; r++) {
      const m = A[r * n + c] / d;
      if (m === 0) continue;
      for (let j = c + 1; j < n; j++) A[r * n + j] -= m * A[c * n + j];
      b[r] -= m * b[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let j = r + 1; j < n; j++) s -= A[r * n + j] * b[j];
    b[r] = s / A[r * n + r];
  }
  return b;
}

/**
 * Modified nodal analysis. With `inject`, every source is zeroed and 1 A is pushed into that
 * node, so its voltage equals the resistance seen there.
 */
export function solveCircuit(c: Circuit, inject?: number): Float64Array {
  const n = c.size;
  const A = new Float64Array(n * n);
  const b = new Float64Array(n);
  const add = (r: number, col: number, v: number) => {
    if (r >= 0 && col >= 0) A[r * n + col] += v;
  };
  const push = (r: number, v: number) => {
    if (r >= 0) b[r] += v;
  };
  for (const e of c.elements) {
    const v = inject === undefined ? e.value : 0;
    if (e.kind === 'R') {
      const g = 1 / e.value;
      add(e.a, e.a, g);
      add(e.b, e.b, g);
      add(e.a, e.b, -g);
      add(e.b, e.a, -g);
    } else if (e.kind === 'I') {
      push(e.a, -v);
      push(e.b, v);
    } else {
      add(e.a, e.k, 1);
      add(e.k, e.a, 1);
      add(e.b, e.k, -1);
      add(e.k, e.b, -1);
      b[e.k] = v;
    }
  }
  if (inject !== undefined) push(inject, 1);
  return eliminate(A, b, n);
}
