import { check, defineFormula, f, refuse } from 'formulast';
import { textbook } from '../_shared/reactions';

const TABLE =
  'H:Hydrogen He:Helium Li:Lithium Be:Beryllium B:Boron C:Carbon N:Nitrogen O:Oxygen F:Fluorine Ne:Neon Na:Sodium Mg:Magnesium Al:Aluminium Si:Silicon P:Phosphorus S:Sulfur Cl:Chlorine Ar:Argon K:Potassium Ca:Calcium Sc:Scandium Ti:Titanium V:Vanadium Cr:Chromium Mn:Manganese Fe:Iron Co:Cobalt Ni:Nickel Cu:Copper Zn:Zinc Ga:Gallium Ge:Germanium As:Arsenic Se:Selenium Br:Bromine Kr:Krypton Rb:Rubidium Sr:Strontium Y:Yttrium Zr:Zirconium Nb:Niobium Mo:Molybdenum Tc:Technetium Ru:Ruthenium Rh:Rhodium Pd:Palladium Ag:Silver Cd:Cadmium In:Indium Sn:Tin Sb:Antimony Te:Tellurium I:Iodine Xe:Xenon Cs:Cesium Ba:Barium La:Lanthanum Ce:Cerium Pr:Praseodymium Nd:Neodymium Pm:Promethium Sm:Samarium Eu:Europium Gd:Gadolinium Tb:Terbium Dy:Dysprosium Ho:Holmium Er:Erbium Tm:Thulium Yb:Ytterbium Lu:Lutetium Hf:Hafnium Ta:Tantalum W:Tungsten Re:Rhenium Os:Osmium Ir:Iridium Pt:Platinum Au:Gold Hg:Mercury Tl:Thallium Pb:Lead Bi:Bismuth Po:Polonium At:Astatine Rn:Radon Fr:Francium Ra:Radium Ac:Actinium Th:Thorium Pa:Protactinium U:Uranium Np:Neptunium Pu:Plutonium Am:Americium Cm:Curium Bk:Berkelium Cf:Californium Es:Einsteinium Fm:Fermium Md:Mendelevium No:Nobelium Lr:Lawrencium'
    .split(' ')
    .map((e) => e.split(':'));
const ALIAS: Record<string, string> = { aluminum: 'Al', caesium: 'Cs', sulphur: 'S' };
const NOBLE = [2, 10, 18, 36, 54, 86];
const L = 'spdf';
const CAP = [2, 6, 10, 14];
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';

// Subshells in Madelung filling order.
const ORDER = '1s 2s 2p 3s 3p 4s 3d 4p 5s 4d 5p 6s 4f 5d 6p 7s 5f 6d 7p'.split(' ');
// Measured ground states that depart from that order.
const EXCEPTIONS: Record<number, string> = {
  24: '3d5 4s1',
  29: '3d10 4s1',
  41: '4d4 5s1',
  42: '4d5 5s1',
  44: '4d7 5s1',
  45: '4d8 5s1',
  46: '4d10 5s0',
  47: '4d10 5s1',
  57: '4f0 5d1',
  58: '4f1 5d1',
  64: '4f7 5d1',
  78: '5d9 6s1',
  79: '5d10 6s1',
  89: '5f0 6d1',
  90: '5f0 6d2',
  91: '5f2 6d1',
  92: '5f3 6d1',
  93: '5f4 6d1',
  96: '5f7 6d1',
  103: '6d0 7p1',
};

const nOf = (s: string) => Number(s[0]);
const lOf = (s: string) => L.indexOf(s[1]);
const sup = (n: number) => String(n).replace(/\d/g, (d) => SUP[Number(d)]);
type Shell = Map<string, number>;

function fill(count: number, into: Shell = new Map()): Shell {
  let left = count;
  for (const s of ORDER) {
    const have = into.get(s) ?? 0;
    const add = Math.min(left, CAP[lOf(s)] - have);
    if (add > 0) into.set(s, have + add);
    left -= add;
  }
  return into;
}
function neutral(z: number): Shell {
  const m = fill(z);
  for (const t of (EXCEPTIONS[z] ?? '').split(' ').filter(Boolean))
    m.set(t.slice(0, 2), Number(t.slice(2)));
  return m;
}
const byShell = (m: Shell) =>
  [...m].filter(([, c]) => c > 0).sort(([a], [b]) => nOf(a) - nOf(b) || lOf(a) - lOf(b));
const write = (list: [string, number][]) => list.map(([s, c]) => s + sup(c)).join(' ');

function lookup(text: string): number {
  const t = text.trim();
  if (/^\d+$/.test(t)) {
    const z = Number(t);
    check(z >= 1 && z <= 103, 'Enter an atomic number from 1 to 103.', 'element');
    return z;
  }
  const low = t.toLowerCase();
  const sym = ALIAS[low] ?? low.charAt(0).toUpperCase() + low.slice(1);
  const k = TABLE.findIndex(([s, name]) => s === sym || name.toLowerCase() === low);
  if (k < 0)
    refuse(`"${t}" isn’t an element from hydrogen to lawrencium. Try Fe, iron, or 26.`, 'element');
  return k + 1;
}

/** Splits forms such as Fe3+, Fe+3, Cl-, and O2−. */
function parse(text: string): [number, number | null] {
  const t = text
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/g, (c) => (c === '⁺' ? '+' : c === '⁻' ? '-' : String(SUP.indexOf(c))))
    .replace(/[\s^]/g, '');
  const m = /^(.*?)(?:(\d)([+-])|([+-])(\d)|([+-]+))$/.exec(t);
  if (!m) return [lookup(t), null];
  const sign = (m[3] ?? m[4] ?? m[6])[0] === '+' ? 1 : -1;
  const size = m[6] ? m[6].length : Number(m[2] ?? m[5]);
  return [lookup(m[1]), sign * size];
}

function groupOf(z: number): number | null {
  if (z === 1) return 1;
  if (z === 2) return 18;
  const period = NOBLE.findIndex((n) => z <= n);
  const start = NOBLE[(period < 0 ? 6 : period) - 1] + 1;
  const k = z - start + 1;
  if (z <= 18) return k <= 2 ? k : k + 10;
  if (z <= 54) return k;
  if (k <= 2) return k;
  return k >= 17 ? k - 14 : null;
}

export default defineFormula({
  title: 'Electron configuration',
  summary:
    'Writes the electron configuration of an element or ion and counts its valence and unpaired electrons.',
  about:
    'Gives the ground-state configuration for elements 1 to 103, including the measured exceptions such as chromium and copper. Positive ions lose electrons outside the noble-gas core first, starting with the outermost shell, and negative ions gain them in the usual filling order. In lanthanide and actinide ions of charge 3+ or more, leftover d electrons move into the f subshell. That rule fits most common ions, though some, such as V⁺, rearrange. Valence electrons are counted in the neutral atom’s outer s and p subshells, plus the d subshell just inside for transition metals and the f subshell for lanthanides and actinides unless it is full. On that basis Na⁺ has none.',
  tags: [
    'electron configuration',
    'valence electrons',
    'orbital diagram',
    'aufbau principle',
    'noble gas configuration',
    'unpaired electrons',
    'electron configuration of an ion',
    'how many valence electrons',
  ],
  equation:
    'Filling order: 1s 2s 2p 3s 3p 4s 3d 4p 5s 4d 5p 6s 4f 5d 6p 7s 5f 6d 7p\nRemoval for cations: outside the noble-gas core first, then highest shell, then p before s',
  sources: [
    {
      title: 'NIST Atomic Spectra Database, ground shells',
      url: 'https://physics.nist.gov/PhysRefData/ASD/ionEnergy.html',
    },
    textbook(
      '6-4-electronic-structure-of-atoms-electron-configurations',
      'Electronic Structure of Atoms',
    ),
  ],
  inputs: {
    element: f.text({
      label: 'Element or ion',
      maxLength: 40,
      help: 'A symbol, name, or atomic number, such as Fe, iron, 26, Fe3+, or O2-.',
    }),
    charge: f.integer({
      label: 'Charge',
      min: -4,
      max: 8,
      default: 0,
      help: 'Used when the element above has no charge written on it.',
    }),
  },
  outputs: {
    short: f.text({ label: 'Electron configuration' }),
    species: f.text({ label: 'Species' }),
    valence: f.integer({ label: 'Valence electrons' }),
    unpaired: f.integer({ label: 'Unpaired electrons' }),
    magnetism: f.text({ label: 'Magnetic behavior' }),
    electrons: f.integer({ label: 'Total electrons' }),
    number: f.integer({ label: 'Atomic number' }),
    place: f.text({ label: 'Place in the periodic table' }),
    full: f.text({ label: 'Full configuration' }),
    shells: f.text({ label: 'Electrons per shell' }),
    orbitals: f.table({
      label: 'Outer subshells',
      columns: {
        subshell: f.text({ label: 'Subshell' }),
        count: f.integer({ label: 'Electrons' }),
        diagram: f.text({ label: 'Orbitals' }),
      },
    }),
  },
  compute: ({ element, charge }) => {
    const [z, written] = parse(element);
    const q = written === null ? charge : written;
    check(q >= -4 && q <= 8, 'Use a charge from −4 to +8.', 'element');
    check(
      q < z,
      'That charge would remove every electron.',
      written === null ? 'charge' : 'element',
    );
    const [sym, name] = TABLE[z - 1];
    const m = neutral(z);
    if (q < 0) fill(-q, m);
    for (let k = 0; k < q; k++) {
      // Empty the shells outside the noble-gas core before touching the core.
      const core = fill(Math.max(0, ...NOBLE.filter((n) => n < z - k)));
      const list = byShell(m).filter(([s]) => !core.has(s));
      const [s, c] = list[list.length - 1];
      m.set(s, c - 1);
    }
    const total = z - q;
    if (q >= 3 && ((z > 57 && z < 71) || (z > 89 && z < 103))) {
      const n = z < 80 ? 4 : 5;
      const [fs, ds] = [`${n}f`, `${n + 1}d`];
      const moved = Math.min(m.get(ds) ?? 0, 14 - (m.get(fs) ?? 0));
      m.set(fs, (m.get(fs) ?? 0) + moved);
      m.set(ds, (m.get(ds) ?? 0) - moved);
    }
    const list = byShell(m);
    let core = 0;
    for (const n of NOBLE)
      if (n < total && byShell(fill(n)).every(([s, c]) => m.get(s) === c)) core = n;
    const inner = fill(core);
    const outer = list.filter(([s]) => !inner.has(s));

    const period = NOBLE.filter((n) => n < z).length + 1;
    const g = groupOf(z);
    const get = (s: string) => m.get(s) ?? 0;
    let valence = get(`${period}s`) + get(`${period}p`);
    const fBlock = g === null || z === 71 || z === 103;
    const dBlock = g !== null && g >= 3 && g <= 12 && !fBlock;
    if (dBlock || fBlock) {
      valence += get(`${period - 1}d`);
      const fc = get(`${period - 2}f`);
      if (fBlock && fc < 14) valence += fc;
    }
    const open = (s: string, c: number) => Math.min(c, CAP[lOf(s)] - c);
    const unpaired = list.reduce((a, [s, c]) => a + open(s, c), 0);
    const perShell: number[] = [];
    for (const [s, c] of list) perShell[nOf(s) - 1] = (perShell[nOf(s) - 1] ?? 0) + c;
    const block =
      fBlock && z !== 71 && z !== 103
        ? 'f'
        : z === 2 || (g !== null && g <= 2)
          ? 's'
          : g !== null && g <= 12
            ? 'd'
            : 'p';
    const where = g === null ? (z < 80 ? 'lanthanide' : 'actinide') : `group ${g}`;
    const ion =
      q === 0 ? sym : `${sym}${Math.abs(q) === 1 ? '' : sup(Math.abs(q))}${q > 0 ? '⁺' : '⁻'}`;
    return {
      short: (core ? `[${TABLE[core - 1][0]}] ` : '') + write(outer),
      species: `${name} (${ion})`,
      valence,
      unpaired,
      magnetism: unpaired ? 'Paramagnetic' : 'Diamagnetic',
      electrons: total,
      number: z,
      place: `Period ${period}, ${where}, ${block}-block`,
      full: write(list),
      shells: perShell.join(', '),
      orbitals: outer.map(([s, c]) => {
        const o = CAP[lOf(s)] / 2;
        const boxes = Array.from({ length: o }, (_, i) =>
          c - o > i ? '[↑↓]' : c > i ? '[↑ ]' : '[  ]',
        );
        return { subshell: s, count: c, diagram: boxes.join(' ') };
      }),
    };
  },
  examples: [
    {
      title: 'Iron',
      inputs: { element: 'Fe' },
      outputs: { short: '[Ar] 3d⁶ 4s²', valence: 8, unpaired: 4, shells: '2, 8, 14, 2' },
    },
    {
      title: 'Iron(III) ion',
      inputs: { element: 'Fe3+' },
      outputs: { short: '[Ar] 3d⁵', unpaired: 5, electrons: 23 },
    },
    {
      title: 'Neodymium(III) ion',
      inputs: { element: 'Nd3+' },
      outputs: { short: '[Xe] 4f³', valence: 3, unpaired: 3 },
    },
    {
      title: 'Copper',
      inputs: { element: 'copper' },
      outputs: { short: '[Ar] 3d¹⁰ 4s¹', unpaired: 1 },
    },
    {
      title: 'Oxide ion',
      inputs: { element: 'O', charge: -2 },
      outputs: { short: '[He] 2s² 2p⁶', valence: 8, unpaired: 0 },
    },
    {
      title: 'Chlorine',
      inputs: { element: '17' },
      outputs: { full: '1s² 2s² 2p⁶ 3s² 3p⁵', valence: 7, place: 'Period 3, group 17, p-block' },
    },
    {
      title: 'Uranium',
      inputs: { element: 'U' },
      outputs: { short: '[Rn] 5f³ 6d¹ 7s²', unpaired: 4 },
    },
    {
      title: 'Sodium ion',
      inputs: { element: 'Na+' },
      outputs: { short: '[He] 2s² 2p⁶', magnetism: 'Diamagnetic' },
    },
  ],
  refusals: [
    { inputs: { element: 'Xx' }, message: 'isn’t an element' },
    { inputs: { element: 'H+' }, message: 'every electron' },
  ],
});
