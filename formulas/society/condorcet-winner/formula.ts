import { defineFormula, f } from 'formulast';
import { ballotsInput, joinNames, readBallots, TENNESSEE } from '../_shared/ballots';
import { int, text } from '../_shared/fields';

const SCHULZE = [
  [5, 'A>C>B>E>D'],
  [5, 'A>D>E>C>B'],
  [8, 'B>E>D>A>C'],
  [3, 'C>A>B>E>D'],
  [7, 'C>A>E>B>D'],
  [2, 'C>B>A>D>E'],
  [7, 'D>C>E>B>A'],
  [8, 'E>B>A>D>C'],
].map(([count, ranking]) => ({ count: count as number, ranking: ranking as string }));

export default defineFormula({
  title: 'Condorcet winner',
  summary:
    'Finds the candidate who beats every other head to head and ranks all candidates by the Schulze method.',
  about:
    'A Condorcet winner is preferred by a majority to each rival in a one-on-one comparison. Preferences can form a cycle in which no such candidate exists, so the Schulze method resolves them: it compares the strongest chains of victories between candidates, where each chain is as strong as its weakest link. The Schulze winner is always the Condorcet winner when there is one. Candidates left off a ballot rank below everyone on it. With incomplete ballots, measuring a victory by winning votes or by margin can change the result. The Copeland score counts pairwise wins less losses.',
  tags: [
    'condorcet method',
    'schulze method',
    'beatpath',
    'pairwise comparison',
    'condorcet cycle',
    'who beats everyone head to head',
    'copeland score',
    'ranked voting',
    'election',
    'voting methods',
  ],
  equation:
    'd[i][j] = voters preferring i to j\np[i][j] = max(p[i][j], min(p[i][k], p[k][j]))\ni ranks above j when p[i][j] > p[j][i]',
  sources: [
    {
      title:
        'Schulze, A new monotonic, clone-independent, reversal symmetric, and Condorcet-consistent single-winner election method, Social Choice and Welfare 36 (2011)',
      url: 'https://doi.org/10.1007/s00355-010-0475-4',
    },
  ],
  inputs: {
    ballots: ballotsInput(300),
    strength: f.choice({
      label: 'Strength of a victory',
      default: 'votes',
      advanced: true,
      options: { votes: 'Winning votes', margin: 'Margin' },
    }),
  },
  outputs: {
    winner: text('Schulze winner'),
    condorcet: text('Condorcet winner'),
    loser: f.optional(text('Condorcet loser', 'Loses head to head against every other candidate.')),
    voters: int('Voters'),
    ranking: f.table({
      label: 'Schulze ranking',
      columns: {
        rank: int('Rank'),
        name: text('Candidate'),
        wins: int('Wins'),
        losses: int('Losses'),
        ties: int('Ties'),
        copeland: int('Copeland'),
      },
    }),
    pairs: f.table({
      label: 'Head-to-head results',
      max: 200,
      columns: {
        a: text('Candidate'),
        b: text('Opponent'),
        forA: int('Prefer first'),
        forB: int('Prefer second'),
        result: text('Result'),
      },
    }),
  },
  compute: ({ ballots, strength }) => {
    const e = readBallots(ballots, 20);
    const n = e.names.length;
    const ids = e.names.map((_, i) => i);
    const grid = () => ids.map(() => new Array<number>(n).fill(0));
    const d = grid();
    for (const b of e.ballots) {
      const pos = new Array<number>(n).fill(n);
      b.order.forEach((c, k) => {
        pos[c] = k;
      });
      for (const c of b.order) for (let j = 0; j < n; j++) if (pos[c] < pos[j]) d[c][j] += b.count;
    }
    const p = grid();
    for (const i of ids)
      for (const j of ids)
        if (d[i][j] > d[j][i]) p[i][j] = strength === 'votes' ? d[i][j] : d[i][j] - d[j][i];
    for (const k of ids)
      for (const i of ids)
        if (i !== k && p[i][k] > 0)
          for (const j of ids)
            if (j !== i && j !== k) {
              const s = Math.min(p[i][k], p[k][j]);
              if (s > p[i][j]) p[i][j] = s;
            }
    const stat = ids.map((i) => {
      let wins = 0;
      let losses = 0;
      let above = 0;
      for (const j of ids) {
        if (i === j) continue;
        if (d[i][j] > d[j][i]) wins++;
        if (d[i][j] < d[j][i]) losses++;
        if (p[j][i] > p[i][j]) above++;
      }
      return { i, wins, losses, ties: n - 1 - wins - losses, above };
    });
    const sorted = [...stat].sort(
      (a, b) => a.above - b.above || b.wins - b.losses - (a.wins - a.losses) || a.i - b.i,
    );
    const top = sorted.filter((s) => s.above === 0).map((s) => e.names[s.i]);
    const cw = stat.find((s) => s.wins === n - 1);
    const cl = stat.find((s) => s.losses === n - 1);
    const pairs = [];
    for (let x = 0; x < n; x++)
      for (let y = x + 1; y < n; y++) {
        const a = sorted[x].i;
        const b = sorted[y].i;
        pairs.push({
          a: e.names[a],
          b: e.names[b],
          forA: d[a][b],
          forB: d[b][a],
          result: d[a][b] === d[b][a] ? 'Tie' : `${e.names[d[a][b] > d[b][a] ? a : b]} wins`,
        });
      }
    return {
      winner: top.length > 1 ? `Tie: ${joinNames(top)}` : top[0],
      condorcet: cw ? e.names[cw.i] : 'None',
      loser: cl ? e.names[cl.i] : null,
      voters: e.total,
      ranking: sorted.map((s) => ({
        rank: s.above + 1,
        name: e.names[s.i],
        wins: s.wins,
        losses: s.losses,
        ties: s.ties,
        copeland: s.wins - s.losses,
      })),
      pairs,
    };
  },
  examples: [
    {
      title: 'Tennessee capital',
      inputs: { ballots: TENNESSEE },
      outputs: {
        winner: 'Nashville',
        condorcet: 'Nashville',
        loser: 'Memphis',
        ranking: [
          { name: 'Nashville', copeland: 3 },
          { name: 'Chattanooga' },
          { name: 'Knoxville' },
          { name: 'Memphis', copeland: -3 },
        ],
      },
    },
    {
      title: 'Schulze’s cycle of 45 voters',
      inputs: { ballots: SCHULZE },
      outputs: {
        winner: 'E',
        condorcet: 'None',
        loser: null,
        ranking: [{ name: 'E' }, { name: 'A' }, { name: 'C' }, { name: 'B' }, { name: 'D' }],
      },
    },
    {
      title: 'Same cycle measured by margin',
      inputs: { ballots: SCHULZE, strength: 'margin' },
      outputs: {
        winner: 'E',
        ranking: [{ name: 'E' }, { name: 'A' }, { name: 'C' }, { name: 'B' }, { name: 'D' }],
      },
    },
    {
      title: 'Perfectly balanced cycle',
      inputs: {
        ballots: [
          { count: 3, ranking: 'A > B > C' },
          { count: 3, ranking: 'B > C > A' },
          { count: 3, ranking: 'C > A > B' },
        ],
      },
      outputs: { winner: 'Tie: A, B and C', condorcet: 'None' },
    },
    {
      title: 'Incomplete ballots',
      inputs: {
        ballots: [
          { count: 6, ranking: 'Red' },
          { count: 5, ranking: 'Blue > Green' },
          { count: 4, ranking: 'Green > Blue' },
        ],
      },
      outputs: { winner: 'Blue', condorcet: 'Blue', loser: 'Red' },
    },
  ],
});
