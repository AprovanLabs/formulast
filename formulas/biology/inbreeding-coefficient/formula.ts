import { check, defineFormula, f } from 'formulast';

const MAX = 60;

export default defineFormula({
  title: 'Inbreeding coefficient',
  summary:
    'Calculates Wright’s inbreeding coefficient for the offspring of two parents and how related the parents are.',
  about:
    'List the animals in a pedigree with their parents and pick a pair to mate. Wright’s F is the chance that their offspring inherits two copies of the same ancestral allele. It equals the kinship of the parents: 25% for full siblings or parent and offspring, 12.5% for half siblings, and 6.25% for first cousins. Relatedness is Wright’s coefficient of relationship, 50% for full siblings. The tabular method handles any mix of shared ancestors. Leave unknown parents blank. Founders count as unrelated, so a short pedigree understates inbreeding.',
  tags: [
    'inbreeding coefficient',
    'coi',
    'wright',
    'relatedness',
    'kinship',
    'pedigree',
    'animal breeding',
    'genetics',
  ],
  equation:
    'F of offspring = kinship(sire, dam)\nkinship(i, j) = [kinship(i, sire of j) + kinship(i, dam of j)] ÷ 2\nkinship(i, i) = (1 + Fᵢ) ÷ 2\nrelatedness = 2 × kinship ÷ √[(1 + F₁)(1 + F₂)]',
  sources: [
    {
      title:
        'Wright, S. (1922). Coefficients of inbreeding and relationship. The American Naturalist 56:330–338',
    },
    {
      title:
        'Emik, L. O. and Terrill, C. E. (1949). Systematic procedures for calculating inbreeding coefficients. Journal of Heredity 40:51–55',
    },
  ],
  inputs: {
    pedigree: f.table({
      label: 'Pedigree',
      min: 1,
      max: MAX,
      help: 'Parents named here but not listed are treated as unrelated founders.',
      columns: {
        name: f.text({ label: 'Name', maxLength: 40 }),
        sire: f.text({ label: 'Sire', maxLength: 40, default: '' }),
        dam: f.text({ label: 'Dam', maxLength: 40, default: '' }),
      },
    }),
    sire: f.text({ label: 'Proposed sire', maxLength: 40 }),
    dam: f.text({ label: 'Proposed dam', maxLength: 40 }),
  },
  outputs: {
    coefficient: f.percent({ label: 'Inbreeding coefficient of offspring', decimals: 2 }),
    relatedness: f.percent({ label: 'Relatedness of the parents', decimals: 2 }),
    additive: f.number({ label: 'Additive relationship', decimals: 4 }),
    sireF: f.percent({ label: 'Sire’s own inbreeding', decimals: 2 }),
    damF: f.percent({ label: 'Dam’s own inbreeding', decimals: 2 }),
    all: f.table({
      label: 'Everyone in the pedigree',
      max: 3 * MAX,
      columns: {
        name: f.text({ label: 'Name' }),
        inbreeding: f.percent({ label: 'Inbreeding', decimals: 2 }),
      },
    }),
  },
  compute: ({ pedigree, sire, dam }) => {
    const label = new Map<string, string>();
    const parents = new Map<string, [string, string]>();
    const id = (s: string) => {
      const t = s.trim();
      const k = t.toLowerCase();
      if (k && !label.has(k)) label.set(k, t);
      return k;
    };
    for (const r of pedigree) {
      const n = id(r.name);
      check(n, 'Give every row a name.', 'pedigree');
      check(!parents.has(n), `${label.get(n)} is listed twice.`, 'pedigree');
      const s = id(r.sire);
      const d = id(r.dam);
      check(!s || s !== d, `${label.get(n)} has the same sire and dam.`, 'pedigree');
      parents.set(n, [s, d]);
    }
    const a = sire.trim().toLowerCase();
    const b = dam.trim().toLowerCase();
    check(label.has(a), 'Choose a proposed sire named in the pedigree.', 'sire');
    check(label.has(b), 'Choose a proposed dam named in the pedigree.', 'dam');
    check(a !== b, 'Choose two different animals.', 'dam');

    // Order so that parents come before offspring.
    const index = new Map<string, number>();
    const order: string[] = [];
    const par: [number, number][] = [];
    const pending = [...label.keys()];
    const ready = (p: string) => !p || index.has(p);
    while (pending.length) {
      const before = pending.length;
      for (let i = 0; i < pending.length; i++) {
        const n = pending[i];
        const [s, d] = parents.get(n) ?? ['', ''];
        if (!ready(s) || !ready(d)) continue;
        index.set(n, order.length);
        order.push(n);
        par.push([s ? (index.get(s) as number) : -1, d ? (index.get(d) as number) : -1]);
        pending.splice(i--, 1);
      }
      check(
        pending.length < before,
        'The pedigree loops: an animal is its own ancestor.',
        'pedigree',
      );
    }

    const size = order.length;
    const kin = new Float64Array(size * size);
    const at = (i: number, j: number) => (i < 0 || j < 0 ? 0 : kin[i * size + j]);
    for (let i = 0; i < size; i++) {
      const [s, d] = par[i];
      kin[i * size + i] = (1 + at(s, d)) / 2;
      for (let j = 0; j < i; j++) {
        const v = (at(j, s) + at(j, d)) / 2;
        kin[i * size + j] = v;
        kin[j * size + i] = v;
      }
    }
    const F = (i: number) => 100 * at(par[i][0], par[i][1]);
    const i = index.get(a) as number;
    const j = index.get(b) as number;
    const k = at(i, j);
    return {
      coefficient: 100 * k,
      relatedness: (100 * k) / Math.sqrt(at(i, i) * at(j, j)),
      additive: 2 * k,
      sireF: F(i),
      damF: F(j),
      all: order.map((n, m) => ({ name: label.get(n) as string, inbreeding: F(m) })),
    };
  },
  examples: [
    {
      title: 'First cousins',
      inputs: {
        pedigree: [
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'B' },
          { name: 'E', sire: 'C', dam: 'X' },
          { name: 'F', sire: 'Y', dam: 'D' },
        ],
        sire: 'E',
        dam: 'F',
      },
      outputs: { coefficient: 6.25, relatedness: 12.5, additive: 0.125 },
    },
    {
      title: 'Full siblings',
      inputs: {
        pedigree: [
          { name: 'A' },
          { name: 'B' },
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'B' },
        ],
        sire: 'C',
        dam: 'D',
      },
      outputs: { coefficient: 25, relatedness: 50 },
    },
    {
      title: 'Half siblings',
      inputs: {
        pedigree: [
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'E' },
        ],
        sire: 'C',
        dam: 'D',
      },
      outputs: { coefficient: 12.5, relatedness: 25 },
    },
    {
      title: 'Sire and daughter',
      inputs: {
        pedigree: [
          { name: 'A' },
          { name: 'B' },
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'B' },
        ],
        sire: 'A',
        dam: 'D',
      },
      outputs: { coefficient: 25, relatedness: 50 },
    },
    {
      title: 'Double first cousins',
      inputs: {
        pedigree: [
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'B' },
          { name: 'G', sire: 'P', dam: 'Q' },
          { name: 'H', sire: 'P', dam: 'Q' },
          { name: 'E', sire: 'C', dam: 'G' },
          { name: 'F', sire: 'D', dam: 'H' },
        ],
        sire: 'E',
        dam: 'F',
      },
      outputs: { coefficient: 12.5, relatedness: 25 },
    },
    {
      title: 'Second generation of sibling mating',
      inputs: {
        pedigree: [
          { name: 'A' },
          { name: 'B' },
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'B' },
          { name: 'E', sire: 'C', dam: 'D' },
          { name: 'F', sire: 'C', dam: 'D' },
        ],
        sire: 'E',
        dam: 'F',
      },
      outputs: { coefficient: 37.5, relatedness: 60, sireF: 25, damF: 25 },
    },
    {
      title: 'Unrelated pair',
      inputs: {
        pedigree: [
          { name: 'A' },
          { name: 'B' },
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'B' },
        ],
        sire: 'A',
        dam: 'B',
      },
      outputs: { coefficient: 0, relatedness: 0 },
    },
  ],
  refusals: [
    {
      inputs: {
        pedigree: [
          { name: 'A', sire: 'B' },
          { name: 'B', sire: 'A' },
        ],
        sire: 'A',
        dam: 'B',
      },
      message: 'loops',
    },
    {
      inputs: {
        pedigree: [
          { name: 'A' },
          { name: 'B' },
          { name: 'C', sire: 'A', dam: 'B' },
          { name: 'D', sire: 'A', dam: 'B' },
        ],
        sire: 'Z',
        dam: 'B',
      },
      message: 'proposed sire',
    },
  ],
});
