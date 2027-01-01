import { check, defineFormula, f } from 'formulast';

type Team = {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
};

export default defineFormula({
  title: 'League standings',
  summary:
    'Builds a league table from match results, with points, goal difference, and tie-breakers.',
  about:
    'Enter each match and its score to get the table. The default awards 3 points for a win and 1 for a draw, as in soccer; change the values for other sports or house rules. Teams level on points are separated by score difference and then scores made, or by the results between the tied teams first. Team names match regardless of capitalization. Any remaining tie is listed alphabetically.',
  tags: [
    'league table',
    'standings',
    'points table',
    'goal difference',
    'soccer',
    'football',
    'tournament',
    'tie breaker',
    'who is top of the league',
  ],
  equation:
    'points = wins × win points + draws × draw points + losses × loss points\ndifference = scored − conceded',
  inputs: {
    matches: f.table({
      label: 'Results',
      min: 1,
      max: 300,
      columns: {
        home: f.text({ label: 'Home', maxLength: 40 }),
        homeScore: f.integer({ label: 'Home score', min: 0, max: 10000 }),
        awayScore: f.integer({ label: 'Away score', min: 0, max: 10000 }),
        away: f.text({ label: 'Away', maxLength: 40 }),
      },
    }),
    tiebreak: f.choice({
      label: 'First tie-breaker',
      default: 'difference',
      options: {
        difference: 'Score difference',
        headToHead: 'Head-to-head points',
        scored: 'Scores made',
      },
    }),
    winPoints: f.number({
      label: 'Points for a win',
      min: 0,
      max: 100,
      default: 3,
      advanced: true,
    }),
    drawPoints: f.number({
      label: 'Points for a draw',
      min: 0,
      max: 100,
      default: 1,
      advanced: true,
    }),
    lossPoints: f.number({
      label: 'Points for a loss',
      min: -100,
      max: 100,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    leader: f.text({ label: 'Leader' }),
    played: f.integer({ label: 'Matches played' }),
    table: f.table({
      label: 'Standings',
      max: 600,
      columns: {
        pos: f.integer({ label: '#' }),
        team: f.text({ label: 'Team' }),
        played: f.integer({ label: 'P' }),
        won: f.integer({ label: 'W' }),
        drawn: f.integer({ label: 'D' }),
        lost: f.integer({ label: 'L' }),
        scored: f.integer({ label: 'F' }),
        conceded: f.integer({ label: 'A' }),
        diff: f.integer({ label: '+/−' }),
        points: f.number({ label: 'Pts' }),
      },
    }),
  },
  compute: ({ matches, tiebreak, winPoints, drawPoints, lossPoints }) => {
    const teams = new Map<string, Team>();
    const get = (name: string) => {
      const k = name.trim().toLowerCase();
      let t = teams.get(k);
      if (!t) {
        t = {
          team: name.trim(),
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          scored: 0,
          conceded: 0,
          diff: 0,
          points: 0,
        };
        teams.set(k, t);
      }
      return t;
    };
    const pts = (a: number, b: number) => (a > b ? winPoints : a === b ? drawPoints : lossPoints);
    const add = (t: Team, a: number, b: number) => {
      t.played++;
      if (a > b) t.won++;
      else if (a === b) t.drawn++;
      else t.lost++;
      t.scored += a;
      t.conceded += b;
      t.diff += a - b;
      t.points += pts(a, b);
    };
    const games = matches.map((m, i) => {
      check(m.home.trim() && m.away.trim(), `Match ${i + 1} needs two team names.`, 'matches');
      const h = get(m.home);
      const a = get(m.away);
      check(h !== a, `Match ${i + 1} has the same team on both sides.`, 'matches');
      add(h, m.homeScore, m.awayScore);
      add(a, m.awayScore, m.homeScore);
      return { h, a, hs: m.homeScore, as: m.awayScore };
    });
    const h2h = new Map<Team, number>();
    if (tiebreak === 'headToHead')
      for (const g of games)
        if (g.h.points === g.a.points) {
          h2h.set(g.h, (h2h.get(g.h) ?? 0) + pts(g.hs, g.as));
          h2h.set(g.a, (h2h.get(g.a) ?? 0) + pts(g.as, g.hs));
        }
    const list = [...teams.values()].sort((x, y) => {
      const first =
        tiebreak === 'headToHead'
          ? (h2h.get(y) ?? 0) - (h2h.get(x) ?? 0)
          : tiebreak === 'scored'
            ? y.scored - x.scored
            : 0;
      const nx = x.team.toLowerCase();
      const ny = y.team.toLowerCase();
      return (
        y.points - x.points || first || y.diff - x.diff || y.scored - x.scored || (nx < ny ? -1 : 1)
      );
    });
    return {
      leader: `${list[0].team} (${list[0].points} pts)`,
      played: games.length,
      table: list.map((t, i) => ({ pos: i + 1, ...t })),
    };
  },
  examples: [
    {
      title: 'Four-team group',
      inputs: {
        matches: [
          { home: 'Rovers', homeScore: 2, awayScore: 1, away: 'United' },
          { home: 'City', homeScore: 3, awayScore: 0, away: 'Athletic' },
          { home: 'Rovers', homeScore: 1, awayScore: 1, away: 'City' },
          { home: 'United', homeScore: 2, awayScore: 0, away: 'Athletic' },
          { home: 'Athletic', homeScore: 0, awayScore: 1, away: 'Rovers' },
          { home: 'City', homeScore: 2, awayScore: 2, away: 'United' },
        ],
      },
      outputs: {
        leader: 'Rovers (7 pts)',
        table: [
          { team: 'Rovers', points: 7, diff: 2, scored: 4 },
          { team: 'City', points: 5, diff: 3 },
          { team: 'United', points: 4, diff: 1 },
          { team: 'Athletic', points: 0, diff: -6, conceded: 6 },
        ],
      },
    },
    {
      title: 'Head-to-head tie-breaker',
      inputs: {
        tiebreak: 'headToHead',
        matches: [
          { home: 'Lions', homeScore: 1, awayScore: 0, away: 'Tigers' },
          { home: 'Tigers', homeScore: 5, awayScore: 0, away: 'Bears' },
          { home: 'Bears', homeScore: 1, awayScore: 0, away: 'Lions' },
          { home: 'Tigers', homeScore: 1, awayScore: 0, away: 'Wolves' },
          { home: 'Lions', homeScore: 1, awayScore: 0, away: 'Wolves' },
        ],
      },
      outputs: {
        table: [
          { team: 'Lions', diff: 1 },
          { team: 'Tigers', diff: 5 },
          { team: 'Bears' },
          { team: 'Wolves' },
        ],
      },
    },
    {
      title: 'Two points for a win',
      inputs: {
        winPoints: 2,
        lossPoints: 1,
        matches: [
          { home: 'North', homeScore: 80, awayScore: 75, away: 'South' },
          { home: 'south', homeScore: 70, awayScore: 72, away: 'north' },
        ],
      },
      outputs: {
        table: [
          { team: 'North', points: 4, won: 2 },
          { team: 'South', points: 2, diff: -7 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { matches: [{ home: 'A', homeScore: 1, awayScore: 0, away: 'a' }] },
      message: 'same team',
    },
  ],
});
