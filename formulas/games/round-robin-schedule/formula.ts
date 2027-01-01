import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Round-robin schedule',
  summary: 'Creates a schedule in which every team plays every other team once, or home and away.',
  about:
    'List the teams or players and get fixtures for each round. The circle method keeps one team fixed and rotates the rest, so nobody plays twice in a round. With an odd number of entrants, one sits out each round. Home and away alternate to keep venues roughly balanced. A double round robin repeats the fixtures with home and away swapped.',
  tags: [
    'round robin',
    'fixture list',
    'schedule generator',
    'tournament',
    'league',
    'fixtures',
    'berger tables',
    'who plays whom',
  ],
  equation:
    'matches = n × (n − 1) ÷ 2\nrounds = n − 1 if n is even, n if odd\ndouble both for home and away',
  inputs: {
    teams: f.list({
      label: 'Teams or players',
      min: 2,
      max: 20,
      of: f.text({ label: 'Team', maxLength: 40 }),
    }),
    double: f.boolean({ label: 'Play each other twice (home and away)', default: false }),
  },
  outputs: {
    rounds: f.integer({ label: 'Rounds' }),
    matches: f.integer({ label: 'Total matches' }),
    perRound: f.integer({ label: 'Matches per round' }),
    schedule: f.table({
      label: 'Schedule',
      max: 800,
      columns: {
        round: f.integer({ label: 'Round' }),
        home: f.text({ label: 'Home' }),
        away: f.text({ label: 'Away' }),
      },
    }),
  },
  compute: ({ teams, double }) => {
    const names = teams.map((t) => t.trim());
    check(names.every(Boolean), 'Give every team a name.', 'teams');
    check(
      new Set(names.map((n) => n.toLowerCase())).size === names.length,
      'Each team needs a different name.',
      'teams',
    );
    const n = names.length;
    const size = n + (n % 2);
    const ring: number[] = Array.from({ length: size }, (_, i) => i);
    const first: { round: number; home: number; away: number }[] = [];
    const byes: number[] = [];
    const homes = new Array(size).fill(0);
    for (let r = 0; r < size - 1; r++) {
      byes.push(-1);
      for (let i = 0; i < size / 2; i++) {
        let a = ring[i];
        let b = ring[size - 1 - i];
        if (a === n || b === n) {
          byes[r] = a === n ? b : a;
          continue;
        }
        const swap =
          homes[a] === homes[b] ? (i === 0 ? r % 2 === 1 : i % 2 === 1) : homes[a] > homes[b];
        if (swap) [a, b] = [b, a];
        homes[a]++;
        homes[b]--;
        first.push({ round: r, home: a, away: b });
      }
      ring.splice(1, 0, ring.pop()!);
    }
    const legs = double ? 2 : 1;
    const schedule = [];
    for (let l = 0; l < legs; l++)
      for (let r = 0; r < size - 1; r++) {
        const round = l * (size - 1) + r + 1;
        for (const g of first)
          if (g.round === r)
            schedule.push({
              round,
              home: names[l ? g.away : g.home],
              away: names[l ? g.home : g.away],
            });
        if (byes[r] >= 0) schedule.push({ round, home: names[byes[r]], away: '(bye)' });
      }
    return {
      rounds: (size - 1) * legs,
      matches: first.length * legs,
      perRound: Math.floor(n / 2),
      schedule,
    };
  },
  examples: [
    {
      title: 'Six-team league',
      inputs: { teams: ['Rovers', 'United', 'City', 'Athletic', 'Wanderers', 'Albion'] },
      outputs: { rounds: 5, matches: 15, perRound: 3 },
    },
    {
      title: 'Five players with byes',
      inputs: { teams: ['Ana', 'Ben', 'Chloe', 'Dev', 'Eli'] },
      outputs: { rounds: 5, matches: 10, perRound: 2 },
    },
    {
      title: 'Home and away for four',
      inputs: { teams: ['A', 'B', 'C', 'D'], double: true },
      outputs: { rounds: 6, matches: 12 },
    },
  ],
  refusals: [{ inputs: { teams: ['A', 'a'] }, message: 'different name' }],
});
