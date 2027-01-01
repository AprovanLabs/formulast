import { check, f } from 'formulast';

export const ballotsInput = (max: number) =>
  f.table({
    label: 'Ballots',
    help: 'One row per distinct ranking. Put the favorite first and separate names with > or commas.',
    min: 1,
    max,
    columns: {
      count: f.integer({ label: 'Voters', min: 1, max: 1e9, default: 1 }),
      ranking: f.text({ label: 'Ranking', maxLength: 600 }),
    },
  });

export interface Ballot {
  count: number;
  order: number[];
}

export interface Election {
  names: string[];
  ballots: Ballot[];
  total: number;
}

/** Reads grouped rankings. Candidates appear in order of first mention. */
export function readBallots(
  rows: { count: number; ranking: string }[],
  maxNames: number,
): Election {
  const names: string[] = [];
  const index = new Map<string, number>();
  let total = 0;
  const ballots = rows.map((row, r) => {
    const parts = row.ranking
      .split(/\s*(?:->|>|,|;|→)\s*/)
      .map((p) => p.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    check(parts.length > 0, `Ballot row ${r + 1} names no candidates.`, 'ballots');
    const order: number[] = [];
    for (const p of parts) {
      check(p.length <= 40, `Keep candidate names to 40 characters (row ${r + 1}).`, 'ballots');
      const k = p.toLowerCase();
      let i = index.get(k);
      if (i === undefined) {
        i = names.length;
        check(i < maxNames, `Use at most ${maxNames} candidates.`, 'ballots');
        names.push(p);
        index.set(k, i);
      }
      check(!order.includes(i), `${names[i]} appears twice on ballot row ${r + 1}.`, 'ballots');
      order.push(i);
    }
    total += row.count;
    return { count: row.count, order };
  });
  check(names.length >= 2, 'Rank at least two different candidates.', 'ballots');
  return { names, ballots, total };
}

export const joinNames = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The textbook Tennessee capital election. */
export const TENNESSEE = [
  { count: 42, ranking: 'Memphis > Nashville > Chattanooga > Knoxville' },
  { count: 26, ranking: 'Nashville > Chattanooga > Knoxville > Memphis' },
  { count: 17, ranking: 'Knoxville > Chattanooga > Nashville > Memphis' },
  { count: 15, ranking: 'Chattanooga > Knoxville > Nashville > Memphis' },
];
