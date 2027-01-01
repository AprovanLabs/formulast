import { defineFormula, f, sum } from 'formulast';
import { ballotsInput, joinNames, readBallots, TENNESSEE } from '../_shared/ballots';
import { int, num, pct, text } from '../_shared/fields';

const PARTIAL = [
  { count: 8, ranking: 'A > B > C' },
  { count: 6, ranking: 'B' },
  { count: 5, ranking: 'C > A' },
  { count: 4, ranking: 'D > A > B > C' },
];

export default defineFormula({
  title: 'Borda count',
  summary:
    'Scores ranked ballots by awarding points for each position and ranks the candidates by total points.',
  about:
    'The Borda count gives each candidate points according to where voters place them, which tends to favor broadly acceptable choices. With n candidates, first place earns n − 1 points and last place none. The variants differ mainly when ballots are incomplete. The traditional rule gives unranked candidates nothing. The tournament rule splits points among them as if tied. The modified rule starts the lowest ranked candidate at 1. Dowdall scoring, used in Nauru, awards 1, ½, ⅓, and so on. The top-places rule scores only a fixed number of positions, as in 3-2-1 contest judging. Borda counts are easy to sway with strategic rankings.',
  tags: [
    'borda',
    'positional voting',
    'points voting',
    'dowdall',
    'modified borda count',
    'how to score ranked votes',
    'rank points',
    '3 2 1 scoring',
    'election',
    'voting methods',
  ],
  equation:
    'traditional: n − r\ntournament: candidates below + ½ × candidates tied\nmodified: k − r + 1\nDowdall: 1 ÷ r\n(n candidates, k ranked, r position)',
  sources: [
    {
      title:
        'Emerson, The original Borda count and partial voting, Social Choice and Welfare 40 (2013)',
      url: 'https://doi.org/10.1007/s00355-011-0603-9',
    },
    {
      title:
        'Reilly, Social choice in the South Seas: electoral innovation and the Borda count in the Pacific island countries (2002)',
      url: 'https://doi.org/10.1177/0192512102023004002',
    },
  ],
  inputs: {
    ballots: ballotsInput(300),
    method: f.choice({
      label: 'Scoring',
      default: 'traditional',
      options: {
        traditional: 'Traditional (n − 1 down to 0)',
        one: 'Starting at 1 (n down to 1)',
        tournament: 'Tournament',
        modified: 'Modified (k down to 1)',
        dowdall: 'Dowdall (1, ½, ⅓…)',
        top: 'Top places only',
      },
    }),
    places: f.integer({
      label: 'Places scored',
      help: '3 gives 3, 2, and 1 points.',
      min: 1,
      max: 30,
      default: 3,
      when: { method: 'top' },
    }),
  },
  outputs: {
    winner: text('Winner'),
    best: num('Top score'),
    lead: num('Lead over second place'),
    voters: int('Voters'),
    ranking: f.table({
      label: 'Standings',
      columns: {
        rank: int('Rank'),
        name: text('Candidate'),
        points: num('Points'),
        share: pct('Share of points'),
        firsts: int('First places'),
      },
    }),
  },
  chart: { type: 'bar', table: 'ranking', x: 'name', y: ['points'], title: 'Points by candidate' },
  compute: ({ ballots, method, places }) => {
    const e = readBallots(ballots, 30);
    const n = e.names.length;
    const s = new Array<number>(n).fill(0);
    const firsts = new Array<number>(n).fill(0);
    for (const { count, order } of e.ballots) {
      const k = order.length;
      firsts[order[0]] += count;
      order.forEach((c, r) => {
        const v =
          method === 'one'
            ? n - r
            : method === 'modified'
              ? k - r
              : method === 'dowdall'
                ? 1 / (r + 1)
                : method === 'top'
                  ? Math.max(0, places - r)
                  : n - 1 - r;
        s[c] += count * v;
      });
      if (method === 'tournament' && n - k > 1) {
        const on = new Set(order);
        for (let c = 0; c < n; c++) if (!on.has(c)) s[c] += (count * (n - k - 1)) / 2;
      }
    }
    const total = sum(s);
    const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
    const ids = e.names.map((_, i) => i).sort((a, b) => (same(s[a], s[b]) ? a - b : s[b] - s[a]));
    const top = ids.filter((i) => same(s[i], s[ids[0]]));
    let rank = 1;
    return {
      winner: top.length > 1 ? `Tie: ${joinNames(top.map((i) => e.names[i]))}` : e.names[top[0]],
      best: s[ids[0]],
      lead: top.length > 1 ? 0 : s[ids[0]] - s[ids[1]],
      voters: e.total,
      ranking: ids.map((i, x) => {
        if (x > 0 && !same(s[i], s[ids[x - 1]])) rank = x + 1;
        return {
          rank,
          name: e.names[i],
          points: s[i],
          share: total > 0 ? (s[i] / total) * 100 : 0,
          firsts: firsts[i],
        };
      }),
    };
  },
  examples: [
    {
      title: 'Tennessee capital',
      inputs: { ballots: TENNESSEE },
      outputs: {
        winner: 'Nashville',
        best: 194,
        lead: 21,
        ranking: [
          { name: 'Nashville', points: 194 },
          { name: 'Chattanooga', points: 173 },
          { name: 'Memphis', points: 126 },
          { name: 'Knoxville', points: 107 },
        ],
      },
    },
    {
      title: 'Dowdall scoring',
      inputs: { ballots: TENNESSEE, method: 'dowdall' },
      outputs: {
        winner: 'Nashville',
        ranking: [
          { points: 57.6667 },
          { name: 'Memphis', points: 56.5 },
          { points: 50.5 },
          { points: 43.6667 },
        ],
      },
      tolerance: 0.0001,
    },
    {
      title: 'Points starting at 1',
      inputs: { ballots: TENNESSEE, method: 'one' },
      outputs: { best: 294, lead: 21 },
    },
    {
      title: 'Incomplete ballots, traditional',
      inputs: { ballots: PARTIAL },
      outputs: {
        ranking: [
          { name: 'A', points: 42 },
          { name: 'B', points: 38 },
          { name: 'C', points: 23 },
          { name: 'D', points: 12 },
        ],
      },
    },
    {
      title: 'Incomplete ballots, tournament',
      inputs: { ballots: PARTIAL, method: 'tournament' },
      outputs: { ranking: [{ points: 48 }, { points: 40.5 }, { points: 29 }, { points: 20.5 }] },
    },
    {
      title: 'Incomplete ballots, modified',
      inputs: { ballots: PARTIAL, method: 'modified' },
      outputs: { ranking: [{ points: 41 }, { points: 30 }, { points: 22 }, { points: 16 }] },
    },
    {
      title: 'Top two places only',
      inputs: { ballots: PARTIAL, method: 'top', places: 2 },
      outputs: { ranking: [{ points: 25 }, { points: 20 }, { points: 10 }, { points: 8 }] },
    },
    {
      title: 'Tied leaders',
      inputs: {
        ballots: [
          { count: 2, ranking: 'A > B > C' },
          { count: 2, ranking: 'B > A > C' },
        ],
      },
      outputs: {
        winner: 'Tie: A and B',
        lead: 0,
        ranking: [{ rank: 1 }, { rank: 1 }, { rank: 3 }],
      },
    },
  ],
});
