import { check, f, refuse } from 'formulast';
import { ELEMENTS, OMITTED } from './elements';

export const R = 8.314462618;
export const NA = 6.02214076e23;
export const CODATA = {
  title: 'NIST, CODATA values of the fundamental physical constants',
  url: 'https://physics.nist.gov/cuu/Constants/',
};
export const CIAAW = {
  title: 'IUPAC CIAAW, Abridged Standard Atomic Weights (2024)',
  url: 'https://www.ciaaw.org/abridged-atomic-weights.htm',
};

let table: Map<string, { name: string; mass: number }> | undefined;
export function element(symbol: string, field?: string) {
  table ??= new Map(
    ELEMENTS.split(' ').map((e) => {
      const [s, name, m] = e.split(':');
      return [s, { name, mass: Number(m) }];
    }),
  );
  const hit = table.get(symbol);
  if (hit) return hit;
  if (OMITTED.split(' ').includes(symbol))
    refuse(
      `${symbol} isn’t covered. This table holds the elements up to bismuth that have a standard atomic weight.`,
      field,
    );
  return refuse(
    `"${symbol}" is not an element symbol. Symbols start with a capital, as in Na.`,
    field,
  );
}

export const formulaInput = (help = 'For example H2O, C12H22O11, Ca(OH)2, or MgSO4·7H2O.') =>
  f.text({ label: 'Chemical formula', maxLength: 120, help });

const SUB = '₀₁₂₃₄₅₆₇₈₉';
const CLOSE: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

/** Counts the atoms of each element in a formula, in order of appearance. */
export function parseFormula(text: string, field = 'formula'): Map<string, number> {
  const src = text
    .trim()
    .replace(/[₀-₉]/g, (c) => String(SUB.indexOf(c)))
    .replace(/\s+/g, '');
  check(src, 'Enter a chemical formula such as H2O.', field);
  const total = new Map<string, number>();
  const add = (into: Map<string, number>, from: Map<string, number>, k: number) => {
    for (const [s, n] of from) into.set(s, (into.get(s) ?? 0) + n * k);
  };

  src.split(/[·.*•∙⋅]/).forEach((part, index) => {
    check(part, 'Each side of a hydrate dot needs a formula.', field);
    let i = 0;
    const count = () => {
      const m = /^\d+/.exec(part.slice(i));
      if (!m) return 1;
      i += m[0].length;
      const n = Number(m[0]);
      check(n >= 1 && n <= 100000, 'Atom counts must be whole numbers from 1 to 100,000.', field);
      return n;
    };
    const lead = index > 0 ? count() : 1;
    const stack: { open: string; atoms: Map<string, number> }[] = [{ open: '', atoms: new Map() }];
    while (i < part.length) {
      const c = part[i];
      const top = stack[stack.length - 1];
      if (CLOSE[c]) {
        check(stack.length < 10, 'Too many nested brackets.', field);
        stack.push({ open: c, atoms: new Map() });
        i++;
      } else if (c === ')' || c === ']' || c === '}') {
        check(CLOSE[top.open] === c, `The "${c}" has no matching opening bracket.`, field);
        check(top.atoms.size, 'A pair of brackets is empty.', field);
        stack.pop();
        i++;
        add(stack[stack.length - 1].atoms, top.atoms, count());
      } else {
        const m = /^[A-Z][a-z]?/.exec(part.slice(i));
        if (!m && i === 0 && /\d/.test(c))
          refuse('Start with an element symbol and leave out any leading coefficient.', field);
        if (!m)
          refuse(
            /[a-z]/.test(c)
              ? 'Start each element symbol with a capital letter, as in H2O or NaCl.'
              : `Unexpected "${c}". Use element symbols, numbers, and brackets, as in Ca(OH)2.`,
            field,
          );
        i += m[0].length;
        element(m[0], field);
        top.atoms.set(m[0], (top.atoms.get(m[0]) ?? 0) + count());
      }
    }
    check(stack.length === 1, `A "${stack[stack.length - 1].open}" is never closed.`, field);
    check(stack[0].atoms.size, 'Each part of the formula needs at least one element.', field);
    add(total, stack[0].atoms, lead);
  });
  return total;
}

export function molarMass(atoms: Map<string, number>) {
  let m = 0;
  for (const [s, n] of atoms) m += element(s).mass * n;
  return m;
}

export const subscript = (n: number) => (n === 1 ? '' : String(n).replace(/\d/g, (d) => SUB[+d]));

export const molarMassInput = (help = 'Water 18.015, table salt 58.44, table sugar 342.30.') =>
  f.number({ label: 'Molar mass', unit: 'g/mol', min: 1, max: 1e7, help });

export const celsius = (label = 'Temperature') =>
  f.number({ label, unit: '°C', min: -272, max: 5000, default: 25 });

export const PRESSURE = {
  atm: 101325,
  kpa: 1000,
  bar: 1e5,
  mmhg: 133.322387415,
  psi: 6894.757293168,
};
export const pressureUnit = () =>
  f.choice({
    label: 'Pressure unit',
    default: 'atm',
    options: { atm: 'atm', kpa: 'kPa', bar: 'bar', mmhg: 'mmHg', psi: 'psi' },
  });
export const byPressureUnit = {
  unit: {
    kpa: { unit: 'kPa' },
    bar: { unit: 'bar' },
    mmhg: { unit: 'mmHg' },
    psi: { unit: 'psi' },
  },
};
