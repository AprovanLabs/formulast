import { defineFormula, f, formatNumber } from 'formulast';
import { ballotsInput, joinNames, readBallots, TENNESSEE } from '../_shared/ballots';
import { int, pct, text } from '../_shared/fields';

export default defineFormula({
  title: 'Ranked choice count',
  summary:
    'Counts ranked ballots by instant runoff, showing each round’s tallies and eliminations.',
  about:
    'Instant runoff voting, also called the alternative vote, elects one winner from ranked ballots. Each ballot counts for its highest-ranked candidate still in the race. If no one holds more than half of the active ballots, the candidate with the fewest votes is eliminated and those ballots move to their next choice. Ballots with no remaining choice are exhausted and leave the total. A tie for last place eliminates whoever had fewer votes in the earliest round where the tied candidates differed, or failing that the candidate mentioned last in the input. Official rules vary on ties and on batch elimination.',
  tags: [
    'ranked choice voting',
    'instant runoff',
    'irv',
    'alternative vote',
    'preferential voting',
    'who wins ranked choice',
    'election',
    'voting methods',
    'transferable vote',
  ],
  equation: 'winner: votes > active ballots ÷ 2\notherwise eliminate the fewest votes and transfer',
  sources: [{ title: 'Tideman, Collective Decisions and Voting (2006)' }],
  inputs: {
    ballots: ballotsInput(300),
    full: f.boolean({
      label: 'Continue to the final two',
      help: 'Keep counting after a candidate passes half.',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    winner: text('Winner'),
    votes: f.optional(int('Winner’s votes')),
    share: f.optional(pct('Share of active ballots')),
    rounds: int('Rounds'),
    exhausted: int('Exhausted ballots'),
    note: f.optional(text('Ties')),
    tally: f.table({
      label: 'Round by round',
      columns: {
        round: int('Round'),
        counts: text('Tallies'),
        out: text('Eliminated'),
        exhausted: int('Exhausted'),
      },
    }),
  },
  compute: ({ ballots, full }) => {
    const e = readBallots(ballots, 25);
    const n = e.names.length;
    const alive = e.names.map(() => true);
    const history: number[][] = [];
    const tally: { round: number; counts: string; out: string; exhausted: number }[] = [];
    const notes: string[] = [];
    let left = n;
    for (;;) {
      const t = new Array<number>(n).fill(0);
      let active = 0;
      for (const b of e.ballots) {
        for (const c of b.order)
          if (alive[c]) {
            t[c] += b.count;
            active += b.count;
            break;
          }
      }
      history.push(t);
      const order = e.names
        .map((_, i) => i)
        .filter((i) => alive[i])
        .sort((a, b) => t[b] - t[a] || a - b);
      const row = {
        round: history.length,
        counts: order.map((i) => `${e.names[i]} ${formatNumber(t[i], { decimals: 0 })}`).join(', '),
        out: 'None',
        exhausted: e.total - active,
      };
      tally.push(row);
      const top = order[0];
      const low = t[order[left - 1]];
      const allTied = left > 1 && t[top] === low;
      if (left === 1 || allTied || (t[top] * 2 > active && (!full || left <= 2))) {
        return {
          winner: allTied ? `Tie: ${joinNames(order.map((i) => e.names[i]))}` : e.names[top],
          votes: allTied ? null : t[top],
          share: allTied ? null : (t[top] / active) * 100,
          rounds: history.length,
          exhausted: e.total - active,
          note: notes.length ? notes.join(' ') : null,
          tally,
        };
      }
      let tied = order.filter((i) => t[i] === low);
      if (tied.length > 1) {
        const names = joinNames(tied.map((i) => e.names[i]));
        let how = 'the one mentioned last';
        for (const h of history) {
          const m = Math.min(...tied.map((i) => h[i]));
          const fewer = tied.filter((i) => h[i] === m);
          if (fewer.length < tied.length) {
            tied = fewer;
            how = 'the one with fewer votes earlier';
            if (tied.length === 1) break;
            how = 'the one mentioned last among those with fewer votes earlier';
          }
        }
        const drop = Math.max(...tied);
        notes.push(
          `Round ${history.length}: ${names} tied; ${e.names[drop]} (${how}) was eliminated.`,
        );
        tied = [drop];
      }
      const drop = tied[0];
      alive[drop] = false;
      left--;
      row.out = e.names[drop];
    }
  },
  examples: [
    {
      title: 'Tennessee capital',
      inputs: { ballots: TENNESSEE },
      outputs: {
        winner: 'Knoxville',
        votes: 58,
        share: 58,
        rounds: 3,
        tally: [
          { out: 'Chattanooga' },
          { out: 'Nashville' },
          { counts: 'Knoxville 58, Memphis 42' },
        ],
      },
    },
    {
      title: 'First-round majority',
      inputs: {
        ballots: [
          { count: 12, ranking: 'Park, Pool' },
          { count: 5, ranking: 'Pool, Library' },
          { count: 3, ranking: 'Library' },
        ],
      },
      outputs: { winner: 'Park', votes: 12, share: 60, rounds: 1 },
    },
    {
      title: 'Exhausted ballots',
      inputs: {
        ballots: [
          { count: 40, ranking: 'Ana' },
          { count: 35, ranking: 'Ben' },
          { count: 10, ranking: 'Cy > Ben' },
          { count: 15, ranking: 'Cy' },
        ],
      },
      outputs: { winner: 'Ben', votes: 45, share: 52.941, rounds: 2, exhausted: 15 },
      tolerance: 0.001,
    },
    {
      title: 'Tie for last place',
      inputs: {
        ballots: [
          { count: 5, ranking: 'A' },
          { count: 3, ranking: 'B > A' },
          { count: 3, ranking: 'C > B' },
        ],
      },
      outputs: { winner: 'B', votes: 6, rounds: 2, tally: [{ out: 'C' }, {}] },
    },
    {
      title: 'Dead heat',
      inputs: {
        ballots: [
          { count: 4, ranking: 'A > B' },
          { count: 4, ranking: 'B > A' },
        ],
      },
      outputs: { winner: 'Tie: A and B', votes: null, rounds: 1 },
    },
  ],
  refusals: [
    { inputs: { ballots: [{ count: 2, ranking: 'A > B > a' }] }, message: 'appears twice' },
  ],
});
