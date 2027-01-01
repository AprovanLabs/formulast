import { check, defineFormula, f } from 'formulast';
import { parseFormula, subscript } from '../_shared/chem';

const GROUPS: Record<string, number> = {
  C: 4,
  Si: 4,
  N: 3,
  P: 3,
  O: 2,
  S: 2,
  Se: 2,
  H: 1,
  F: 1,
  Cl: 1,
  Br: 1,
  I: 1,
  B: 3,
};

export default defineFormula({
  title: 'Degree of unsaturation',
  summary: 'Counts the rings and pi bonds that a molecular formula implies.',
  about:
    'Also called the index of hydrogen deficiency or double bond equivalents, this compares a formula with its fully saturated form. Each ring or double bond counts once and each triple bond twice. A value of 4 or more often hints at a benzene ring. The count assumes nitrogen and phosphorus form three bonds, oxygen and sulfur two, and boron three, so sulfones, sulfoxides, and phosphates give a lower number than their drawn double bonds. A half value suggests a radical or an ion.',
  tags: [
    'degree of unsaturation',
    'double bond equivalents',
    'dbe',
    'index of hydrogen deficiency',
    'ihd',
    'rings plus double bonds',
    'unsaturation number',
    'how many rings or pi bonds',
  ],
  equation: 'DoU = (2C + 2 + N − H − X) ÷ 2\nSi counts as C, P and B as N, and O and S are ignored',
  sources: [
    {
      title: 'OpenStax Organic Chemistry, 7.2 Calculating the Degree of Unsaturation',
      url: 'https://openstax.org/books/organic-chemistry/pages/7-2-calculating-the-degree-of-unsaturation',
    },
  ],
  inputs: {
    formula: f.text({
      label: 'Molecular formula',
      maxLength: 120,
      help: 'For example C6H6, C8H9NO2, or CH3(CH2)4COOH.',
    }),
  },
  outputs: {
    degree: f.number({ label: 'Degree of unsaturation' }),
    meaning: f.text({ label: 'What it suggests' }),
    hill: f.text({ label: 'Formula in Hill order' }),
    saturated: f.number({
      label: 'Hydrogens when fully saturated',
      help: 'Hydrogen plus halogen atoms in the saturated form.',
    }),
    atoms: f.table({
      label: 'How each element counts',
      columns: {
        element: f.text({ label: 'Element' }),
        count: f.integer({ label: 'Atoms' }),
        effect: f.number({ label: 'Contribution' }),
      },
    }),
  },
  compute: ({ formula }) => {
    const map = parseFormula(formula);
    let twice = 2;
    let skeleton = 0;
    const atoms = [...map].map(([element, count]) => {
      const v = GROUPS[element];
      check(
        v,
        `${element} isn’t covered. Use C, H, N, O, S, P, Si, Se, B, and the halogens.`,
        'formula',
      );
      if (v > 1) skeleton += count;
      twice += (v - 2) * count;
      return { element, count, effect: ((v - 2) * count) / 2 };
    });
    check(
      skeleton > 0,
      'The formula needs at least one atom that can form a skeleton, such as carbon.',
      'formula',
    );
    check(
      twice >= 0,
      'This formula has more hydrogen or halogen than a neutral molecule can hold.',
      'formula',
    );
    const d = twice / 2;
    const mono = atoms.reduce((s, a) => s + (GROUPS[a.element] === 1 ? a.count : 0), 0);
    const keys = [...map.keys()].sort();
    const order = map.has('C')
      ? ['C', ...(map.has('H') ? ['H'] : []), ...keys.filter((k) => k !== 'C' && k !== 'H')]
      : keys;
    return {
      degree: d,
      meaning:
        d === 0
          ? 'Fully saturated: no rings or multiple bonds'
          : d % 1
            ? 'Half value: likely a radical, an ion, or a mistyped formula'
            : d === 1
              ? 'One ring or one double bond'
              : d < 4
                ? `${d} in total from rings and pi bonds`
                : `${d} in total from rings and pi bonds; an aromatic ring is possible`,
      hill: order.map((k) => k + subscript(map.get(k)!)).join(''),
      saturated: mono + twice,
      atoms,
    };
  },
  examples: [
    {
      title: 'Acetaminophen',
      inputs: { formula: 'C8H9NO2' },
      outputs: { degree: 5, hill: 'C₈H₉NO₂' },
    },
    { title: 'Benzene', inputs: { formula: 'C6H6' }, outputs: { degree: 4, saturated: 14 } },
    { title: 'Caffeine', inputs: { formula: 'C8H10N4O2' }, outputs: { degree: 6 } },
    { title: 'Chloroform', inputs: { formula: 'CHCl3' }, outputs: { degree: 0, hill: 'CHCl₃' } },
    { title: 'Acrylonitrile', inputs: { formula: 'CH2CHCN' }, outputs: { degree: 3 } },
    { title: 'Methyl radical', inputs: { formula: 'CH3' }, outputs: { degree: 0.5 } },
  ],
  refusals: [
    { inputs: { formula: 'C2H8' }, message: 'more hydrogen' },
    { inputs: { formula: 'NaCl' }, message: 'isn’t covered' },
  ],
});
