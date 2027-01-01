import { check, defineFormula, f } from 'formulast';
import { num, PRESTON, pct, text } from '../_shared/fields';

const people = (label: string, help: string) => f.number({ label, help, min: 0, max: 1e11 });

export default defineFormula({
  title: 'Dependency ratio',
  summary: 'Compares the number of children and older people with the working-age population.',
  about:
    'The age dependency ratio counts young and old people for every 100 people of working age. The usual convention treats ages 15 to 64 as working age, though some agencies use 20 to 64 or 15 to 59, so enter whichever groups fit your purpose. Counts, thousands, or percentages all work. The potential support ratio inverts the old-age ratio, and the aging index compares older people with children. These ratios describe age structure only; many people inside the working ages are out of work and many outside them are employed.',
  tags: [
    'age dependency ratio',
    'old age dependency ratio',
    'youth dependency ratio',
    'child dependency ratio',
    'potential support ratio',
    'how many dependents per worker',
    'aging index',
    'working age population',
    'demography',
  ],
  equation:
    'total = (young + old) ÷ working age × 100\nyouth = young ÷ working age × 100\nold-age = old ÷ working age × 100\nsupport = working age ÷ old\naging index = old ÷ young × 100',
  sources: [
    {
      title: 'World Bank, Age dependency ratio (% of working-age population)',
      url: 'https://databank.worldbank.org/metadataglossary/world-development-indicators/series/SP.POP.DPND',
    },
    PRESTON,
  ],
  inputs: {
    young: people('Young dependents', 'Usually ages 0 to 14.'),
    working: f.number({
      label: 'Working-age population',
      help: 'Usually ages 15 to 64.',
      min: 0,
      max: 1e11,
    }),
    old: people('Older dependents', 'Usually ages 65 and over.'),
  },
  outputs: {
    total: num('Total dependency ratio', 1, 'Dependents per 100 working-age people.'),
    youth: num('Youth dependency ratio', 1),
    oldAge: num('Old-age dependency ratio', 1),
    support: f.optional(num('Working-age people per older person', 2)),
    aging: f.optional(num('Aging index', 1, 'Older people per 100 young people.')),
    population: num('Total population', 0),
    groups: f.table({
      label: 'Age structure',
      columns: { group: text('Group'), share: pct('Share') },
    }),
  },
  chart: { type: 'bar', table: 'groups', x: 'group', y: ['share'], title: 'Age structure' },
  compute: ({ young, working, old }) => {
    check(working > 0, 'The working-age population must be above zero.', 'working');
    const population = young + working + old;
    const r = (x: number) => (x / working) * 100;
    return {
      total: r(young + old),
      youth: r(young),
      oldAge: r(old),
      support: old > 0 ? working / old : null,
      aging: young > 0 ? (old / young) * 100 : null,
      population,
      groups: [
        ['Young', young],
        ['Working age', working],
        ['Older', old],
      ].map(([group, v]) => ({
        group: group as string,
        share: ((v as number) / population) * 100,
      })),
    };
  },
  examples: [
    {
      title: 'A mid-sized country',
      inputs: { young: 1800000, working: 6400000, old: 1800000 },
      outputs: { total: 56.25, youth: 28.125, oldAge: 28.125, support: 3.5556, aging: 100 },
      tolerance: 0.0001,
    },
    {
      title: 'Young population, in percentages',
      inputs: { young: 42, working: 55, old: 3 },
      outputs: { total: 81.818, youth: 76.364, oldAge: 5.455, aging: 7.143 },
      tolerance: 0.001,
    },
    {
      title: 'Older population, in percentages',
      inputs: { young: 12, working: 59, old: 29 },
      outputs: { total: 69.492, oldAge: 49.153, support: 2.034, aging: 241.667 },
      tolerance: 0.001,
    },
  ],
});
