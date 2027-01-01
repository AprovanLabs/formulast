import { check, refuse } from 'formulast';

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
const CLUSTERS = new Set(['I3-', 'Br3-', 'N3-', 'H2+', 'H3+', 'O2+', 'I2-']);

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

const short = (s: string) => (s.length > 30 ? `${s.slice(0, 30)}…` : s);

function normalize(text: string) {
  return text
    .replace(/[₀-₉]/g, (c) => String(SUB.indexOf(c)))
    .replace(
      /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g,
      (m) =>
        `^${[...m].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '-' : String(SUP.indexOf(c)))).join('')}`,
    )
    .replace(/[−–—]/g, '-')
    .replace(/[•∙⋅・●]/g, '·')
    .replace(/\*/g, '·')
    .trim();
}

const ARROW = /<?[-=]*>|→|⟶|⇒|⟹|⇌|⇋|⇄|↔|=/g;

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
    const isCharge =
      !spacedBefore &&
      (next === '' ||
        next[0] === '+' ||
        /^\((s|l|g|aq)\)/.test(rest) ||
        // Fe+3 followed by the end of the term.
        /^\d\s*($|\+)/.test(rest) ||
        (/\^\{?\d*$/.test(cur) && !/\s$/.test(cur)));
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
  [/\s*\((\d{0,2})([+-])\)$/, false],
  [/\s*\(([+-])(\d{1,2})\)$/, true],
  [/\s+(\d{1,2})([+-])$/, false],
  [/([+-])(\d)$/, true],
];

function species(term: string, notes: Set<string>): Species {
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
  if (/^e\s*(\^?\{?1?-\}?|\(-\))?$/.test(s))
    return { body: 'e', atoms: new Map(), charge: -1, state };

  let charge = 0;
  const sign = (c: string) => (c === '+' ? 1 : -1);
  for (const [re, signFirst] of EXPLICIT) {
    const m = re.exec(s);
    if (!m) continue;
    charge = signFirst ? sign(m[1]) * Number(m[2]) : sign(m[2]) * Number(m[1] || 1);
    s = s.slice(0, m.index);
    break;
  }
  const sq = /\](\d)([+-])$/.exec(s);
  if (sq) {
    charge = sign(sq[2]) * Number(sq[1]);
    s = s.slice(0, sq.index + 1);
  }
  const m = /(\++|-+)$/.exec(s);
  if (m) {
    const sg = m[1][0];
    charge = sign(sg) * m[1].length;
    s = s.slice(0, m.index);
    if (m[1].length === 1) {
      const one = /^([A-Z][a-z]?)(\d)$/.exec(s);
      const two = /^(.*[A-Za-z])(\d)([2-6])$/.exec(s);
      if (one && !CLUSTERS.has(s + sg)) {
        charge = sign(sg) * Number(one[2]);
        s = one[1];
      } else if (two) {
        charge = sign(sg) * Number(two[3]);
        s = two[1] + two[2];
        notes.add(`Read ${term} as ${show({ body: s, charge, state: '' })}.`);
      }
    }
  }
  s = s.trim();
  need(Math.abs(charge) <= MAX_CHARGE, `The charge on “${short(term)}” is too large.`);
  need(s, `“${short(term)}” has a charge but no formula.`);
  if (/\s/.test(s)) fail(`Can’t read “${short(term)}”. Separate formulas with “ + ”.`);
  return { body: s.replace(/\./g, '·'), atoms: countAtoms(s, term), charge, state };
}

export function show(sp: Pick<Species, 'body' | 'charge' | 'state'>) {
  const q = Math.abs(sp.charge);
  const c = q
    ? `${q > 1 ? String(q).replace(/\d/g, (d) => SUP[+d]) : ''}${sp.charge > 0 ? '⁺' : '⁻'}`
    : '';
  return sp.body + c + sp.state;
}

export const MAX_SPECIES = 12;

export function parseEquation(text: string): Parsed {
  const src = normalize(text);
  need(src, 'Enter an equation such as H2 + O2 -> H2O.');
  const arrows = src.match(ARROW) ?? [];
  need(arrows.length > 0, 'Separate reactants from products with “->” or “=”.');
  need(arrows.length === 1, 'Use a single arrow between reactants and products.');
  const at = src.search(ARROW);
  const notes = new Set<string>();
  const left = terms(src.slice(0, at)).map((t) => species(t, notes));
  const right = terms(src.slice(at + (arrows[0] ?? '').length)).map((t) => species(t, notes));
  need(
    left.length + right.length <= MAX_SPECIES,
    `Use at most ${MAX_SPECIES} substances in one equation.`,
  );
  return { left, right, notes: [...notes] };
}
