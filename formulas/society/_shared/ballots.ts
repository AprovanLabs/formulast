import { check, f } from 'formulast';

export const ballotsInput = f.text({
  label: 'Ballots',
  help: 'One ranking per line, favorite first, such as "12: Ana > Ben > Cy". The number before the colon counts identical ballots.',
  multiline: true,
  maxLength: 10000,
});

const MAX_ROWS = 400;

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
export function readBallots(src: string, maxNames: number): Election {
  const rows = src
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l, r) => {
      const m = /^(\d[\d,]*)\s*[:\t]\s*(.*)$/.exec(l);
      check(
        m || !l.includes(':'),
        `Line ${r + 1}: start with a whole number of voters and a colon.`,
        'ballots',
      );
      const count = m ? Number(m[1].replace(/,/g, '')) : 1;
      check(
        count >= 1 && count <= 1e9,
        `Line ${r + 1}: voters must be between 1 and 1,000,000,000.`,
        'ballots',
      );
      return { count, ranking: m ? m[2] : l };
    });
  check(rows.length <= MAX_ROWS, `Use at most ${MAX_ROWS} lines of ballots.`, 'ballots');
  const names: string[] = [];
  const index = new Map<string, number>();
  let total = 0;
  const ballots = rows.map((row, r) => {
    const parts = row.ranking
      .split(/\s*(?:->|>|,|;|→)\s*/)
      .map((p) => p.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    check(parts.length > 0, `Line ${r + 1} names no candidates.`, 'ballots');
    const order: number[] = [];
    for (const p of parts) {
      check(p.length <= 40, `Keep candidate names to 40 characters (line ${r + 1}).`, 'ballots');
      const k = p.toLowerCase();
      let i = index.get(k);
      if (i === undefined) {
        i = names.length;
        check(i < maxNames, `Use at most ${maxNames} candidates.`, 'ballots');
        names.push(p);
        index.set(k, i);
      }
      check(!order.includes(i), `${names[i]} appears twice on line ${r + 1}.`, 'ballots');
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
  '42: Memphis > Nashville > Chattanooga > Knoxville',
  '26: Nashville > Chattanooga > Knoxville > Memphis',
  '17: Knoxville > Chattanooga > Nashville > Memphis',
  '15: Chattanooga > Knoxville > Nashville > Memphis',
].join('\n');
