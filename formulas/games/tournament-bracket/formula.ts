import { check, defineFormula, f } from 'formulast';

const roundName = (left: number, r: number) =>
  left === 1 ? 'Final' : left === 2 ? 'Semifinals' : left === 3 ? 'Quarterfinals' : `Round ${r}`;

export default defineFormula({
  title: 'Tournament bracket',
  summary:
    'Counts rounds, matches, and byes for a knockout bracket and lays out seeded first-round pairings.',
  about:
    'A knockout bracket is filled up to the next power of two, and the empty places become first-round byes for the top seeds. Standard seeding keeps the top two apart until the final. Single elimination needs one match fewer than the number of entrants. Double elimination needs about twice that, with one extra match if the grand final is reset. Optionally list entrants in seed order to see names in the draw.',
  tags: [
    'bracket',
    'single elimination',
    'double elimination',
    'knockout',
    'seeding',
    'byes',
    'playoffs',
    'tournament',
    'how many games in a bracket',
  ],
  equation:
    'bracket size = next power of two ≥ n\nrounds = log₂(bracket size)\nbyes = bracket size − n\nsingle elimination matches = n − 1\ndouble elimination matches = 2n − 2, or 2n − 1 with a reset',
  inputs: {
    entrants: f.integer({ label: 'Number of entrants', min: 2, max: 256 }),
    format: f.choice({
      label: 'Format',
      default: 'single',
      options: { single: 'Single elimination', double: 'Double elimination' },
    }),
    thirdPlace: f.boolean({
      label: 'Play a third-place match',
      default: false,
      when: { format: 'single' },
    }),
    names: f.list({
      label: 'Entrant names in seed order',
      max: 256,
      default: [],
      advanced: true,
      of: f.text({ label: 'Name', maxLength: 40 }),
    }),
  },
  outputs: {
    matches: f.integer({ label: 'Total matches' }),
    rounds: f.integer({
      label: 'Rounds',
      follows: { format: { double: { label: 'Rounds on the longest path' } } },
    }),
    size: f.integer({ label: 'Bracket size' }),
    byes: f.integer({ label: 'First-round byes' }),
    resetMatches: f.optional(f.integer({ label: 'Matches if the grand final resets' })),
    stages: f.table({
      label: 'Matches per round',
      columns: {
        stage: f.text({ label: 'Round' }),
        games: f.integer({ label: 'Matches' }),
      },
    }),
    draw: f.table({
      label: 'First-round draw',
      columns: {
        match: f.integer({ label: 'Match' }),
        top: f.text({ label: 'Higher seed' }),
        bottom: f.text({ label: 'Opponent' }),
      },
    }),
  },
  compute: ({ entrants: n, format, thirdPlace, names }) => {
    check(
      !names.length || names.length === n,
      `List ${n} names, or leave the names empty.`,
      'names',
    );
    let size = 2;
    let rounds = 1;
    while (size < n) {
      size *= 2;
      rounds++;
    }
    let order = [1];
    while (order.length < size) {
      const m = order.length * 2 + 1;
      order = order.flatMap((s) => [s, m - s]);
    }
    const label = (s: number) =>
      s > n ? 'Bye' : names[s - 1]?.trim() ? `${s}. ${names[s - 1].trim()}` : `Seed ${s}`;
    const byes = size - n;
    const draw = [];
    for (let i = 0; i < size; i += 2)
      draw.push({ match: i / 2 + 1, top: label(order[i]), bottom: label(order[i + 1]) });
    if (format === 'double')
      return {
        matches: 2 * n - 2,
        rounds: 2 * rounds,
        size,
        byes,
        resetMatches: 2 * n - 1,
        draw,
        stages: [],
      };
    const third = thirdPlace && n >= 4;
    const stages = Array.from({ length: rounds }, (_, i) => ({
      stage: roundName(rounds - i, i + 1),
      games: size / 2 ** (i + 1) - (i === 0 ? byes : 0),
    }));
    if (third) stages.splice(rounds - 1, 0, { stage: 'Third place', games: 1 });
    return {
      matches: n - 1 + (third ? 1 : 0),
      rounds,
      size,
      byes,
      resetMatches: null,
      draw,
      stages,
    };
  },
  examples: [
    {
      title: '12-team knockout',
      inputs: { entrants: 12 },
      outputs: {
        matches: 11,
        rounds: 4,
        size: 16,
        byes: 4,
        draw: [
          { top: 'Seed 1', bottom: 'Bye' },
          { top: 'Seed 8', bottom: 'Seed 9' },
          { top: 'Seed 4' },
          { top: 'Seed 5', bottom: 'Seed 12' },
          { top: 'Seed 2' },
          { top: 'Seed 7' },
          { top: 'Seed 3' },
          { top: 'Seed 6', bottom: 'Seed 11' },
        ],
        stages: [
          { games: 4 },
          { stage: 'Quarterfinals', games: 4 },
          { games: 2 },
          { stage: 'Final', games: 1 },
        ],
      },
    },
    {
      title: '64-team bracket',
      inputs: { entrants: 64 },
      outputs: { matches: 63, rounds: 6, byes: 0 },
    },
    {
      title: 'Double elimination for 8',
      inputs: { entrants: 8, format: 'double' },
      outputs: { matches: 14, resetMatches: 15 },
    },
    {
      title: 'Named semifinals',
      inputs: { entrants: 4, thirdPlace: true, names: ['Ana', 'Ben', 'Chloe', 'Dev'] },
      outputs: {
        matches: 4,
        draw: [
          { top: '1. Ana', bottom: '4. Dev' },
          { top: '2. Ben', bottom: '3. Chloe' },
        ],
      },
    },
  ],
  refusals: [{ inputs: { entrants: 8, names: ['Ana'] }, message: 'List 8 names' }],
});
