import { check, defineFormula, f, gcd } from 'formulast';
import { openstax } from '../_shared/common';

const isDom = (c: string) => c !== c.toLowerCase();
const pair = (a: string, b: string) => (isDom(b) && !isDom(a) ? b + a : a + b);

function parse(text: string, field: string): string[] {
  const t = text.replace(/[\s,/-]/g, '');
  check(
    /^(?:[A-Za-z]{2}){1,2}$/.test(t),
    'Write two letters per gene for one or two genes, such as Aa or AaBb.',
    field,
  );
  const genes = t.length === 2 ? [t] : [t.slice(0, 2), t.slice(2)];
  for (const g of genes)
    check(
      g[0].toLowerCase() === g[1].toLowerCase(),
      `Use the same letter for both alleles of a gene, such as ${g[0].toUpperCase()}${g[0].toLowerCase()}.`,
      field,
    );
  check(
    genes.length === 1 || genes[0][0].toLowerCase() !== genes[1][0].toLowerCase(),
    'Use a different letter for each gene.',
    field,
  );
  return genes.map((g) => pair(g[0], g[1]));
}

const gametes = (g: string[]) =>
  g.length === 1 ? [...g[0]] : [...g[0]].flatMap((a) => [...g[1]].map((b) => a + b));

function fraction(n: number, d: number) {
  const k = gcd(n, d);
  return `${n / k}/${d / k}`;
}
function ratio(ns: number[]) {
  const k = ns.reduce(gcd);
  return ns.map((n) => n / k).join(':');
}

export default defineFormula({
  title: 'Punnett square',
  summary:
    'Works out the genotype and phenotype odds of offspring from a one-gene or two-gene cross.',
  about:
    'Write each parent’s genotype with two letters per gene: a capital for the dominant allele and lowercase for the recessive, as in Aa or RrYy. The square pairs every gamete from one parent with every gamete from the other. With complete dominance, one capital is enough to show the dominant trait. With incomplete dominance or codominance, heterozygotes form a class of their own. Two genes are assumed to assort independently. The odds apply to each offspring, so small families often stray from the ratio.',
  tags: [
    'punnett square',
    'mendelian genetics',
    'dihybrid cross',
    'monohybrid cross',
    'genotype',
    'phenotype ratio',
    'genetics',
    'dominant recessive',
  ],
  sources: [openstax('12.2 Characteristics and Traits', '12-2-characteristics-and-traits')],
  inputs: {
    parent1: f.text({
      label: 'First parent',
      maxLength: 20,
      help: 'One or two genes, such as Aa or AaBb.',
    }),
    parent2: f.text({ label: 'Second parent', maxLength: 20 }),
    dominance: f.choice({
      label: 'Dominance',
      default: 'complete',
      options: { complete: 'Complete', incomplete: 'Incomplete or codominant' },
    }),
    dominant1: f.optional(
      f.text({ label: 'First gene, dominant trait', maxLength: 30, advanced: true }),
    ),
    recessive1: f.optional(
      f.text({ label: 'First gene, recessive trait', maxLength: 30, advanced: true }),
    ),
    dominant2: f.optional(
      f.text({ label: 'Second gene, dominant trait', maxLength: 30, advanced: true }),
    ),
    recessive2: f.optional(
      f.text({ label: 'Second gene, recessive trait', maxLength: 30, advanced: true }),
    ),
  },
  outputs: {
    phenotypeRatio: f.text({ label: 'Phenotype ratio' }),
    genotypeRatio: f.text({ label: 'Genotype ratio' }),
    cross: f.text({ label: 'Cross' }),
    phenotypes: f.table({
      label: 'Phenotypes',
      columns: {
        phenotype: f.text({ label: 'Phenotype' }),
        pattern: f.text({ label: 'Genotype' }),
        fraction: f.text({ label: 'Fraction' }),
        chance: f.percent({ label: 'Chance', decimals: 2 }),
      },
    }),
    genotypes: f.table({
      label: 'Genotypes',
      columns: {
        genotype: f.text({ label: 'Genotype' }),
        fraction: f.text({ label: 'Fraction' }),
        chance: f.percent({ label: 'Chance', decimals: 2 }),
      },
    }),
    cells: f.table({
      label: 'Cells of the square',
      columns: {
        row: f.text({ label: 'From first parent' }),
        column: f.text({ label: 'From second parent' }),
        genotype: f.text({ label: 'Genotype' }),
        group: f.integer({ label: 'Phenotype number' }),
      },
    }),
  },
  compute: (i) => {
    const p1 = parse(i.parent1, 'parent1');
    const p2 = parse(i.parent2, 'parent2');
    check(p1.length === p2.length, 'Give both parents the same number of genes.', 'parent2');
    const letters = p1.map((g) => g[0].toUpperCase());
    check(
      p2.every((g, k) => g[0].toUpperCase() === letters[k]),
      'Use the same letters in the same order for both parents.',
      'parent2',
    );
    const complete = i.dominance === 'complete';
    const traits = letters.map((L, k) => {
      const dom =
        (k ? i.dominant2 : i.dominant1)?.trim() ||
        (letters.length > 1 ? `${L} dominant` : 'Dominant');
      const rec =
        (k ? i.recessive2 : i.recessive1)?.trim() ||
        (letters.length > 1 ? `${L.toLowerCase()} recessive` : 'Recessive');
      return [
        dom,
        letters.length > 1 ? `${L}${L.toLowerCase()} intermediate` : 'Intermediate',
        rec,
      ];
    });
    // Rank of one gene: 0 homozygous dominant, 1 heterozygous, 2 homozygous recessive.
    const rank = (g: string) => (isDom(g[0]) ? 0 : 1) + (isDom(g[1]) ? 0 : 1);
    const shown = (g: string) => (complete ? (rank(g) === 2 ? 2 : 0) : rank(g));
    const pattern = (g: string, k: number) => {
      const L = letters[k];
      const s = shown(g);
      return s === 2
        ? L.toLowerCase().repeat(2)
        : s === 1
          ? L + L.toLowerCase()
          : complete
            ? `${L}_`
            : L + L;
    };

    const g1 = gametes(p1);
    const g2 = gametes(p2);
    const total = g1.length * g2.length;
    const raw = g1.flatMap((row) =>
      g2.map((column) => {
        const genes = letters.map((_, k) => pair(row[k], column[k]));
        return {
          row,
          column,
          genes,
          genotype: genes.join(''),
          g: genes.reduce((s, x) => s * 3 + rank(x), 0),
          p: genes.reduce((s, x) => s * 3 + shown(x), 0),
        };
      }),
    );
    const tally = (key: 'g' | 'p') => {
      const m = new Map<number, { cell: (typeof raw)[number]; n: number }>();
      for (const c of raw) {
        const e = m.get(c[key]);
        if (e) e.n++;
        else m.set(c[key], { cell: c, n: 1 });
      }
      return [...m.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    };
    const gs = tally('g');
    const ps = tally('p');
    const odds = (n: number) => ({ fraction: fraction(n, total), chance: (100 * n) / total });
    return {
      phenotypeRatio: ratio(ps.map((e) => e.n)),
      genotypeRatio: ratio(gs.map((e) => e.n)),
      cross: `${p1.join('')} × ${p2.join('')}`,
      phenotypes: ps.map(({ cell, n }) => ({
        phenotype: cell.genes.map((x, k) => traits[k][shown(x)]).join(', '),
        pattern: cell.genes.map(pattern).join(''),
        ...odds(n),
      })),
      genotypes: gs.map(({ cell, n }) => ({ genotype: cell.genotype, ...odds(n) })),
      cells: raw.map(({ row, column, genotype, p }) => ({
        row,
        column,
        genotype,
        group: ps.findIndex((e) => e.cell.p === p) + 1,
      })),
    };
  },
  examples: [
    {
      title: 'Dihybrid cross',
      inputs: { parent1: 'AaBb', parent2: 'AaBb' },
      outputs: { phenotypeRatio: '9:3:3:1', genotypeRatio: '1:2:1:2:4:2:1:2:1' },
    },
    {
      title: 'Mendel’s dihybrid pea cross',
      inputs: {
        parent1: 'RrYy',
        parent2: 'RrYy',
        dominant1: 'Round',
        recessive1: 'Wrinkled',
        dominant2: 'Yellow',
        recessive2: 'Green',
      },
      outputs: {
        phenotypeRatio: '9:3:3:1',
        genotypeRatio: '1:2:1:2:4:2:1:2:1',
        phenotypes: [
          { phenotype: 'Round, Yellow', fraction: '9/16', chance: 56.25 },
          { phenotype: 'Round, Green', fraction: '3/16' },
          { phenotype: 'Wrinkled, Yellow', fraction: '3/16' },
          { phenotype: 'Wrinkled, Green', fraction: '1/16', chance: 6.25 },
        ],
      },
    },
    {
      title: 'Monohybrid cross',
      inputs: { parent1: 'Aa', parent2: 'aA' },
      outputs: {
        phenotypeRatio: '3:1',
        genotypeRatio: '1:2:1',
        cross: 'Aa × Aa',
        genotypes: [
          { genotype: 'AA', fraction: '1/4' },
          { genotype: 'Aa', fraction: '1/2' },
          { genotype: 'aa', chance: 25 },
        ],
      },
    },
    {
      title: 'Test cross',
      inputs: { parent1: 'Aa', parent2: 'aa' },
      outputs: { phenotypeRatio: '1:1', genotypeRatio: '1:1' },
    },
    {
      title: 'Two true-breeding parents',
      inputs: { parent1: 'AA', parent2: 'aa' },
      outputs: {
        phenotypeRatio: '1',
        genotypes: [{ genotype: 'Aa', fraction: '1/1', chance: 100 }],
      },
    },
    {
      title: 'Incomplete dominance',
      inputs: { parent1: 'Rr', parent2: 'Rr', dominance: 'incomplete' },
      outputs: {
        phenotypeRatio: '1:2:1',
        phenotypes: [
          { phenotype: 'Dominant' },
          { phenotype: 'Intermediate' },
          { phenotype: 'Recessive' },
        ],
      },
    },
    {
      title: 'Dihybrid test cross',
      inputs: { parent1: 'AaBb', parent2: 'aabb' },
      outputs: { phenotypeRatio: '1:1:1:1' },
    },
  ],
  refusals: [
    { inputs: { parent1: 'Ab', parent2: 'Aa' }, message: 'same letter' },
    { inputs: { parent1: 'AaBb', parent2: 'Aa' }, message: 'same number' },
  ],
});
