import { check, Refused, refuse } from 'formulast';

const FIELD = 'equation';
const fail = (message: string): never => refuse(message, FIELD);
const need = (ok: unknown, message: string) => check(ok, message, FIELD);

const SYMBOLS = new Set(
  (
    'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr ' +
    'Rb Sr Y Zr Nb Mo Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu ' +
    'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db ' +
    'Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'
  ).split(' '),
);

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const OPEN = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);
const MAX_COUNT = 1000;
const MAX_ATOMS = 1000000;
const MAX_CHARGE = 20;

/** Homonuclear ions whose bare digit is an atom count. */
const CLUSTERS = new Set(['I3-', 'Br3-', 'N3-', 'O3-', 'H2+', 'H3+', 'O2+', 'I2-']);
/** Ions whose bare digit is commonly either a charge or an atom count. */
const EITHER = new Set(['N3-', 'O2-']);
/** Most ways of reading one equation that are tried. */
const MAX_READINGS = 12;

export interface Species {
  /** Formula without charge or state, as written. */
  body: string;
  atoms: Map<string, number>;
  charge: number;
  state: string;
}

export interface Parsed {
  left: Species[];
  right: Species[];
  notes: string[];
}

/** One way to read a term. */
interface Reading {
  sp: Species;
  note?: string;
}

const short = (s: string) => (s.length > 30 ? `${s.slice(0, 30)}…` : s);

const plain = (s: string) => s.replace(/[₀-₉]/g, (c) => String(SUB.indexOf(c)));

/** Unifies symbols. Subscripts stay until each term is read, since they are never charges. */
function normalize(text: string) {
  return (
    text
      .replace(/\uFE0F/g, '')
      .replace(
        /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g,
        (m) =>
          `^{${[...m].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '-' : String(SUP.indexOf(c)))).join('')}}`,
      )
      .replace(/＋/g, '+')
      .replace(/＝/g, '=')
      .replace(/＞/g, '>')
      .replace(/＜/g, '<')
      .replace(/－/g, '-')
      // A true minus sign before an arrow is a charge.
      .replace(/\^(\d*)−(?=[-=>→⟶⇒⟹⇔⇌⇋⇄⇆↔➔➝➡])/g, '^{$1-}')
      .replace(/([^\s−^])−(?=[-=>→⟶⇒⟹⇔⇌⇋⇄⇆↔➔➝➡])/g, '$1{-}')
      .replace(/[−–—]/g, '-')
      .replace(/[•∙⋅・●‧]/g, '·')
      .replace(/\*/g, '·')
      .replace(/\s*·\s*/g, '·')
      .trim()
  );
}

const ARROW = /<?[-=]*>+|→|⟶|⇒|⟹|⇔|⇌|⇋|⇄|⇆|↔|➔|➝|➡|=+/g;

/** Splits one side into terms, keeping plus signs that mark a charge. */
function terms(side: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  for (let i = 0; i < side.length; i++) {
    const c = side[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    if (c === ')' || c === ']' || c === '}') depth = Math.max(0, depth - 1);
    if (c !== '+' || depth > 0) {
      cur += c;
      continue;
    }
    const rest = side.slice(i + 1);
    const next = rest.trimStart();
    const spacedBefore = /\s$/.test(cur) || cur.trim() === '';
    // Fe+3 or Fe +3 followed by the end of the term.
    const numbered = /^\d\s*($|\+|\((s|l|g|aq)\))/.test(rest);
    const isCharge = spacedBefore
      ? numbered && cur.trim() !== ''
      : next === '' ||
        next[0] === '+' ||
        /^\((s|l|g|aq)\)/.test(next) ||
        numbered ||
        /\^\{?\d*$/.test(cur);
    if (isCharge) {
      cur += c;
      continue;
    }
    need(cur.trim(), 'There is a “+” with nothing before it.');
    out.push(cur.trim());
    cur = '';
  }
  need(
    cur.trim(),
    side.trim()
      ? 'There is a “+” with nothing after it.'
      : 'Write formulas on both sides of the arrow.',
  );
  out.push(cur.trim());
  return out;
}

function countAtoms(body: string, whole: string): Map<string, number> {
  const total = new Map<string, number>();
  const add = (into: Map<string, number>, s: string, n: number) => {
    const v = (into.get(s) ?? 0) + n;
    need(v <= MAX_ATOMS, `“${short(whole)}” has too many atoms.`);
    into.set(s, v);
  };
  for (const [index, part] of body.split(/[·.]/).entries()) {
    need(part, `“${short(whole)}” needs a formula on each side of the dot.`);
    let i = 0;
    const count = () => {
      const m = /^\d+/.exec(part.slice(i));
      if (!m) return 1;
      i += m[0].length;
      const n = Number(m[0]);
      need(n >= 1 && n <= MAX_COUNT, `Counts in “${short(whole)}” must be from 1 to ${MAX_COUNT}.`);
      return n;
    };
    const lead = index > 0 ? count() : 1;
    const stack: { close: string; atoms: Map<string, number> }[] = [
      { close: '', atoms: new Map() },
    ];
    while (i < part.length) {
      const c = part[i];
      const top = stack[stack.length - 1];
      const close = OPEN.get(c);
      if (close) {
        need(stack.length < 8, `“${short(whole)}” nests brackets too deeply.`);
        stack.push({ close, atoms: new Map() });
        i++;
      } else if (c === ')' || c === ']' || c === '}') {
        need(top.close === c, `The brackets in “${short(whole)}” don’t match.`);
        need(top.atoms.size, `“${short(whole)}” has empty brackets.`);
        stack.pop();
        i++;
        const k = count();
        for (const [s, n] of top.atoms) add(stack[stack.length - 1].atoms, s, n * k);
      } else {
        const m = /^[A-Z][a-z]?/.exec(part.slice(i));
        if (!m)
          return fail(
            /[a-z]/.test(c)
              ? `Can’t read “${short(whole)}”. Start each element symbol with a capital letter, as in H2O.`
              : `Can’t read “${c}” in “${short(whole)}”. Write formulas like Ca(OH)2 or SO4^2-.`,
          );
        if (!SYMBOLS.has(m[0])) fail(`“${m[0]}” in “${short(whole)}” isn’t an element symbol.`);
        i += m[0].length;
        add(top.atoms, m[0], count());
      }
    }
    need(stack.length === 1, `A bracket in “${short(whole)}” is never closed.`);
    need(stack[0].atoms.size, `“${short(whole)}” needs at least one element in each part.`);
    for (const [s, n] of stack[0].atoms) add(total, s, n * lead);
  }
  return total;
}

/** Unambiguous ways to write a charge, and whether the sign comes first. */
const EXPLICIT: [RegExp, boolean][] = [
  [/\s*\^\{?(\d{0,2})([+-])\}?$/, false],
  [/\s*\^\{?([+-])(\d{1,2})\}?$/, true],
  [/\s*\^?[([{](\d{0,2})([+-])[)\]}]$/, false],
  [/\s*\^?[([{]([+-])(\d{1,2})[)\]}]$/, true],
  [/\s+(\d{1,2})([+-])$/, false],
  [/([+-])(\d)$/, true],
];

const sign = (c: string) => (c === '+' ? 1 : -1);

/** Whether the brackets around `body` enclose all of it. */
function enclosed(body: string) {
  const close = OPEN.get(body[0]);
  if (!close || !body.endsWith(close)) return false;
  let depth = 0;
  for (let i = 0; i < body.length - 1; i++) {
    if (OPEN.has(body[i])) depth++;
    else if (')]}'.includes(body[i]) && --depth === 0) return false;
  }
  return depth === 1;
}

/** Every plausible reading of a term, the likeliest first. */
function species(term: string, notes: Set<string>): Reading[] {
  const said = short(plain(term).replace(/\^\{([^}]*)\}/g, '^$1'));
  let s = term;
  const lead = /^(\d+)\s*(?=[A-Za-z([{])/.exec(s);
  if (lead) {
    s = s.slice(lead[0].length);
    notes.add('Coefficients you typed were ignored.');
  }
  let state = '';
  const st = /\s*\((s|l|g|aq)\)$/.exec(s);
  if (st) {
    state = `(${st[1]})`;
    s = s.slice(0, st.index);
  }
  const wrapped = enclosed(s) ? s.slice(1, -1).trim() : '';
  if (/^e\s*(\^?\{?(1?-|-1)\}?|\^?[([{](1?-|-1)[)\]}])?$/.test(wrapped || s))
    return [{ sp: { body: 'e', atoms: new Map(), charge: -1, state } }];
  // A charge written inside enclosing brackets, as in [SO4^2-].
  if (/[+-]\d*\}?$/.test(wrapped)) s = wrapped;

  let charge = 0;
  let marked = false;
  for (const [re, signFirst] of EXPLICIT) {
    const m = re.exec(s);
    if (!m) continue;
    charge = signFirst ? sign(m[1]) * Number(m[2]) : sign(m[2]) * Number(m[1] || 1);
    s = s.slice(0, m.index);
    marked = true;
    break;
  }
  const make = (body: string, q: number): Species => {
    const b = plain(body.trim());
    need(Math.abs(q) <= MAX_CHARGE, `The charge on “${said}” is too large.`);
    need(b, `“${said}” has a charge but no formula.`);
    if (/\s/.test(b)) fail(`Can’t read “${said}”. Separate formulas with “ + ”.`);
    return { body: b.replace(/\./g, '·'), atoms: countAtoms(b, said), charge: q, state };
  };
  const bare = (sp: Species) => show({ ...sp, state: '' });
  const typed = (sp: Species) =>
    `${sp.body}^${Math.abs(sp.charge) > 1 ? Math.abs(sp.charge) : ''}${sp.charge > 0 ? '+' : '-'}`;
  const either = (first: Species, second: Species, always = true): Reading[] => {
    const tell = (a: Species, b: Species) =>
      `Read ${said} as ${bare(a)}. Write ${typed(b)} for ${bare(b)}.`;
    return [
      { sp: first, note: always ? tell(first, second) : undefined },
      { sp: second, note: tell(second, first) },
    ];
  };
  if (marked) return [{ sp: make(s, charge) }];

  const many = /\s*\^\{?(\+{2,}|-{2,})\}?$/.exec(s);
  if (many) return [{ sp: make(s.slice(0, many.index), sign(many[1][0]) * many[1].length) }];
  const sq = /\](\d)([+-])$/.exec(s);
  if (sq) return [{ sp: make(s.slice(0, sq.index + 1), sign(sq[2]) * Number(sq[1])) }];
  const m = /(\++|-+)$/.exec(s);
  if (!m) return [{ sp: make(s, 0) }];
  const sg = m[1][0];
  const q = sign(sg);
  s = s.slice(0, m.index);
  if (m[1].length > 1) return [{ sp: make(s, q * m[1].length) }];

  // A plain digit after a subscript can only be the charge.
  const after = /^(.*[₀-₉])(\d{1,2})$/.exec(s);
  if (after) return [{ sp: make(after[1], q * Number(after[2])) }];
  const one = /^([A-Z][a-z]?)(\d)$/.exec(s);
  if (one) {
    const id = s + sg;
    if (EITHER.has(id)) {
      const atom = make(one[1], q * Number(one[2]));
      const cluster = make(s, q);
      return CLUSTERS.has(id) ? either(cluster, atom) : either(atom, cluster);
    }
    return [{ sp: CLUSTERS.has(id) ? make(s, q) : make(one[1], q * Number(one[2])) }];
  }
  const group = /^(.*\))(\d)$/.exec(s);
  if (group && enclosed(group[1]) && Number(group[2]) > 1)
    return either(make(group[1], q * Number(group[2])), make(s, q));
  const two = /^(.*[A-Za-z)])(\d)([2-6])$/.exec(s);
  if (two && two[2] !== '0') {
    const split = make(two[1] + two[2], q * Number(two[3]));
    const whole = make(s, q);
    // Nobody writes a count of 1, so C6H12+ keeps twelve hydrogens.
    if (two[2] === '1') return either(whole, split, false);
    return [
      { sp: split, note: `Read ${said} as ${bare(split)}.` },
      {
        sp: whole,
        note: `Read ${said} as ${bare(whole)}. Write ${typed(split)} for ${bare(split)}.`,
      },
    ];
  }
  return [{ sp: make(s, q) }];
}

export function show(sp: Pick<Species, 'body' | 'charge' | 'state'>) {
  const q = Math.abs(sp.charge);
  const c = q
    ? `${q > 1 ? String(q).replace(/\d/g, (d) => SUP[+d]) : ''}${sp.charge > 0 ? '⁺' : '⁻'}`
    : '';
  return sp.body + c + sp.state;
}

export const MAX_SPECIES = 12;

/** Whether `text` visibly holds a charge. */
const hasCharge = (text: string) =>
  /\^|[^\s+-][+-]\d?(\s|\+|$|\((s|l|g|aq)\))|[([{]\d*[+-]\d*[)\]}]/.test(text);

/**
 * How many of the `dashes` between a reactant and the arrow may be that reactant's charge,
 * likeliest first. `own` is whether the arrow needs one of them.
 */
function dashChoices(before: string, dashes: number, own: boolean, charged: boolean): number[] {
  if (!dashes || !before.trim() || /\s$/.test(before)) return [0];
  if (!own) return [dashes];
  const spare = dashes - 1;
  const upTo = (from: number) => {
    const out: number[] = [];
    for (let n = from; n <= Math.min(spare, from + 3); n++) out.push(n);
    return out;
  };
  if (/\^\d+$/.test(before) || /\s\d{1,2}$/.test(before)) return [1];
  if (/\^$/.test(before)) return spare ? upTo(1) : [1];
  if (!spare || /[}+-]$/.test(before) || /[+-]\d$/.test(before)) return [0];
  if (/[([{](\d{0,2}[+-]|[+-]\d{1,2}|s|l|g|aq)[)\]}]$/.test(before)) return [0];
  const all = upTo(0);
  return charged || /(^|[+\s\d])e$/.test(before) ? [1, 0, ...all.slice(2)] : all;
}

/** Splits at the arrow into [reactants, products] pairs, the likeliest first. */
function sides(src: string): [string, string][] {
  const arrows = [...src.matchAll(ARROW)];
  need(arrows.length > 0, 'Separate reactants from products with “->” or “=”.');
  need(arrows.length === 1, 'Use a single arrow between reactants and products.');
  const arrow = arrows[0][0];
  const at = arrows[0].index;
  const right = src.slice(at + arrow.length);
  const left = src.slice(0, at);
  // In `H2O - > H2` the lone dash belongs to the arrow.
  const lone = /(^|\s)-+\s+$/.exec(left);
  if (lone) return [[left.slice(0, lone.index), right]];
  const run = /^-+/.exec(arrow)?.[0].length ?? 0;
  const loose = run ? 0 : (/-+$/.exec(left)?.[0].length ?? 0);
  const before = left.slice(0, left.length - loose);
  const charged = hasCharge(before) || hasCharge(right.trim());
  // In `OH-=>` the arrow stands on its own, so the dash is a charge.
  const own = run > 0 && arrow[run] !== '=';
  return dashChoices(before, run || loose, own, charged).map((n) => [
    before + '-'.repeat(n),
    right,
  ]);
}

function read(left: string, right: string, limit: number): Parsed[] {
  const notes = new Set<string>();
  const L = terms(left);
  const R = terms(right);
  need(
    L.length + R.length <= MAX_SPECIES,
    `Use at most ${MAX_SPECIES} substances in one equation.`,
  );
  // The same term is read the same way throughout.
  const table = new Map<string, Reading[]>();
  for (const t of [...L, ...R]) if (!table.has(t)) table.set(t, species(t, notes));
  const open = [...table.keys()].filter((t) => (table.get(t)?.length ?? 0) > 1);
  const combos: number[][] = [];
  const total = 2 ** Math.min(open.length, 6);
  for (let c = 0; c < total; c++) combos.push(open.map((_, i) => (i < 6 ? (c >> i) & 1 : 0)));
  const flips = (c: number[]) => c.reduce((a, b) => a + b, 0);
  combos.sort((a, b) => flips(a) - flips(b));
  return combos.slice(0, limit).map((combo) => {
    const pick = new Map<string, Reading>();
    for (const [t, r] of table) pick.set(t, r[combo[open.indexOf(t)] ?? 0]);
    const chosen = [...pick.values()];
    const get = (t: string) => (pick.get(t) as Reading).sp;
    return {
      left: L.map(get),
      right: R.map(get),
      notes: [...notes, ...chosen.flatMap((r) => (r.note ? [r.note] : []))],
    };
  });
}

/** Every plausible reading of an equation, the likeliest first. */
export function readings(text: string): Parsed[] {
  const src = normalize(text);
  need(src, 'Enter an equation such as H2 + O2 -> H2O.');
  const splits = sides(src);
  const share = Math.ceil(MAX_READINGS / splits.length) + 2;
  const out: Parsed[] = [];
  let problem: unknown;
  for (const [l, r] of splits) {
    const room = Math.min(share, MAX_READINGS - out.length);
    if (room <= 0) break;
    try {
      out.push(...read(l, r, room));
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      problem ??= e;
    }
  }
  if (!out.length) throw problem;
  return out;
}
