import { check, defineFormula, f, plural } from 'formulast';
import { random } from 'formulast/lib/random';
import { keyOf, nameField, roster, someOf, tidy, unions } from '../_shared/w2-groups-roster';
import { anySplit, balancedSplit, imbalance, type Problem, uniformSplit } from './teams';

const MAX = 120;
const LIMIT = 90000;

const crowd = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `P${i}`, skill: ((i * 37) % 101) / 3 }));

const count = (n: number, by: string, teams: number, perTeam: number) =>
  by === 'count' ? teams : Math.ceil(n / perTeam);

export default defineFormula({
  title: 'Team generator',
  summary:
    'Splits a list of people into random or skill-balanced teams, keeping pairs together or apart.',
  about:
    'Makes teams for pickup games, classrooms, quizzes, and workshops. Choose how many teams you want or the most people per team; team sizes never differ by more than one. Rules keep two people together or apart, and chained “together” rules form a larger group. Balanced teams use any skill rating where higher is stronger. The search minimizes how far team averages stray from the overall average, measured as the root mean square of those differences. For small groups it checks every possibility and marks the result proven optimal; for larger ones it stops after a fixed amount of work with the best split found. Reroll for a different split.',
  tags: [
    'random team generator',
    'split into teams',
    'balanced teams',
    'how to make fair teams',
    'random groups',
    'group generator',
    'pick teams',
    'divide class into groups',
    'team picker',
  ],
  equation:
    'teams = ⌈people ÷ most per team⌉\nimbalance = √( Σ (team average − overall average)² ÷ teams )',
  sources: [
    {
      title: 'R. E. Korf, Multi-way number partitioning, IJCAI 2009',
      url: 'https://www.ijcai.org/proceedings/2009/96',
    },
  ],
  inputs: {
    people: f.table({
      label: 'People',
      min: 2,
      max: MAX,
      help: 'Skill is needed only for balanced teams. Use any scale where higher is stronger.',
      columns: {
        name: nameField('Name'),
        skill: f.optional(f.number({ label: 'Skill', min: 0, max: 100000 })),
      },
    }),
    method: f.choice({
      label: 'Method',
      default: 'random',
      options: { random: 'Random', balanced: 'Balanced by skill' },
    }),
    splitBy: f.choice({
      label: 'Split by',
      default: 'count',
      options: { count: 'Number of teams', size: 'People per team' },
    }),
    teamCount: f.integer({
      label: 'Number of teams',
      min: 2,
      max: 60,
      default: 2,
      when: { splitBy: 'count' },
    }),
    perTeam: f.integer({
      label: 'Most people per team',
      min: 1,
      max: MAX,
      default: 4,
      when: { splitBy: 'size' },
    }),
    rules: f.table({
      label: 'Keep together or apart',
      max: 100,
      default: [],
      columns: {
        first: nameField('Person'),
        rule: f.choice({
          label: 'Rule',
          default: 'apart',
          options: { apart: 'Apart from', together: 'With' },
        }),
        second: nameField('Other person'),
      },
    }),
    seed: f.seed(),
    teamNames: f.list({
      label: 'Team names',
      of: nameField('Team name'),
      max: MAX,
      default: [],
      advanced: true,
      help: 'One per line. Unnamed teams are numbered.',
    }),
  },
  outputs: {
    split: f.text({ label: 'Split' }),
    made: f.hidden(f.integer({ label: 'Teams' })),
    gap: f.optional(
      f.number({
        label: 'Gap between team averages',
        decimals: 2,
        help: 'Highest team average minus lowest.',
      }),
    ),
    spread: f.optional(
      f.number({
        label: 'Imbalance',
        decimals: 2,
        help: 'Root mean square distance of team averages from the overall average. 0 is perfect.',
      }),
    ),
    optimal: f.optional(f.boolean({ label: 'Proven optimal' })),
    teams: f.hidden(
      f.table({
        label: 'Lineups',
        columns: {
          team: f.text({ label: 'Team' }),
          members: f.text({ label: 'Members', maxLength: 6000 }),
          size: f.integer({ label: 'Size' }),
          average: f.optional(f.number({ label: 'Avg skill', decimals: 2 })),
        },
      }),
    ),
    roster: f.table({
      label: 'Team of each person',
      columns: {
        name: f.text({ label: 'Name' }),
        team: f.text({ label: 'Team' }),
        teamNumber: f.integer({ label: 'Team number' }),
        skill: f.optional(f.number({ label: 'Skill' })),
      },
    }),
  },
  compute: ({ people, method, splitBy, teamCount, perTeam, rules, seed, teamNames }) => {
    const { names, find } = roster(
      people.map((p) => p.name),
      'people',
    );
    const n = names.length;
    const k = count(n, splitBy, teamCount, perTeam);
    check(k <= n, `There are only ${plural(n, 'person', 'people')} for ${k} teams.`, 'teamCount');
    check(k >= 2, 'Everyone fits on one team. Lower the number of people per team.', 'perTeam');
    const rated = people.every((p) => p.skill !== null);
    if (method === 'balanced' && !rated) {
      const miss = names.filter((_, i) => people[i].skill === null);
      check(false, `Give everyone a skill to balance teams. Missing: ${someOf(miss)}.`, 'people');
    }
    const skill = people.map((p) => p.skill ?? 0);

    const u = unions(n);
    const pairs = rules.map((r, i) => {
      const a = find(r.first, 'rules', i + 1);
      const b = find(r.second, 'rules', i + 1);
      check(a !== b, `Row ${i + 1} names ${names[a]} twice.`, 'rules');
      if (r.rule === 'together') u.join(a, b);
      return { a, b, apart: r.rule === 'apart' };
    });
    const blockOf = new Map<number, number>();
    const members: number[][] = [];
    const block = names.map((_, i) => {
      const r = u.root(i);
      if (!blockOf.has(r)) {
        blockOf.set(r, members.length);
        members.push([]);
      }
      const b = blockOf.get(r)!;
      members[b].push(i);
      return b;
    });
    const base = Math.floor(n / k);
    const extra = n % k;
    const most = base + (extra ? 1 : 0);
    const label = (b: number) => someOf(members[b].map((i) => names[i]));
    members.forEach((g, b) => {
      check(
        g.length <= most,
        `${label(b)} are kept together, but teams hold at most ${most}.`,
        'rules',
      );
    });
    const avoid = members.map(() => new Set<number>());
    for (const { a, b, apart } of pairs) {
      if (!apart) continue;
      check(
        block[a] !== block[b],
        `${names[a]} and ${names[b]} are kept both together and apart.`,
        'rules',
      );
      avoid[block[a]].add(block[b]);
      avoid[block[b]].add(block[a]);
    }
    const p: Problem = {
      size: members.map((g) => g.length),
      skill: members.map((g) => g.reduce((t, i) => t + skill[i], 0)),
      avoid: avoid.map((s) => [...s]),
      teams: k,
      base,
      extra,
    };

    const rnd = random(seed);
    let at: number[] | null;
    let done = true;
    if (method === 'balanced') ({ at, done } = balancedSplit(p, rnd, LIMIT));
    else {
      at = uniformSplit(p, rnd, LIMIT / 3);
      if (!at) ({ at, done } = anySplit(p, rnd, LIMIT));
    }
    check(
      at,
      done
        ? 'No split into equal-sized teams satisfies all of these rules. Remove a rule or change the number of teams.'
        : 'No split satisfying these rules turned up within the search limit. Remove a rule or reroll.',
      'rules',
    );
    const where = at;

    // Number teams by their earliest-listed member.
    const groups: number[][] = Array.from({ length: k }, () => []);
    for (let i = 0; i < n; i++) groups[where[block[i]]].push(i);
    groups.sort((a, b) => a[0] - b[0]);
    const given = teamNames.map(tidy);
    const title = groups.map((_, t) => given[t] || `Team ${t + 1}`);
    check(new Set(title.map(keyOf)).size === k, 'Give each team a different name.', 'teamNames');

    const teams = groups.map((g, t) => ({
      team: title[t],
      members: g.map((i) => names[i]).join(', '),
      size: g.length,
      average: rated ? g.reduce((s, i) => s + skill[i], 0) / g.length : null,
    }));
    const avgs = teams.map((t) => t.average ?? 0);
    const teamOf = new Array<number>(n);
    groups.forEach((g, t) => {
      for (const i of g) teamOf[i] = t;
    });
    return {
      made: k,
      split: `${k} teams of ${extra ? `${base}–${base + 1}` : base}`,
      gap: rated ? Math.max(...avgs) - Math.min(...avgs) : null,
      spread: rated ? Math.sqrt(imbalance(p, where) / k) : null,
      optimal: method === 'balanced' ? done : null,
      teams,
      roster: names.map((name, i) => ({
        name,
        team: title[teamOf[i]],
        teamNumber: teamOf[i] + 1,
        skill: people[i].skill,
      })),
    };
  },
  checks: {
    'Everyone is on exactly one team': (o, i) =>
      o.roster.length === i.people.length &&
      o.teams.reduce((s, t) => s + t.size, 0) === i.people.length,
    'Team sizes differ by at most one': (o, i) => {
      const s = o.teams.map((t) => t.size);
      return (
        s.length === count(i.people.length, i.splitBy, i.teamCount, i.perTeam) &&
        Math.max(...s) - Math.min(...s) <= 1 &&
        Math.min(...s) >= 1
      );
    },
    'Rules hold': (o, i) => {
      const at = new Map(o.roster.map((r) => [keyOf(r.name), r.teamNumber]));
      return i.rules.every(
        (r) => (at.get(keyOf(r.first)) === at.get(keyOf(r.second))) === (r.rule === 'together'),
      );
    },
  },
  probes: [
    { people: crowd(120), teamCount: 7, rules: [], method: 'balanced' },
    { people: crowd(120), teamCount: 2, rules: [], method: 'balanced' },
    { people: crowd(120), teamCount: 60, rules: [], method: 'balanced' },
    {
      people: crowd(120),
      teamCount: 9,
      method: 'balanced',
      rules: Array.from({ length: 60 }, (_, i) => ({
        first: `P${i}`,
        second: `P${(i * 7 + 61) % 120}`,
        rule: i % 3 ? ('apart' as const) : ('together' as const),
      })),
    },
    {
      people: crowd(120),
      teamCount: 3,
      method: 'random',
      rules: Array.from({ length: 90 }, (_, i) => ({ first: `P${i}`, second: `P${i + 30}` })),
    },
    {
      // Pigeonhole: five people all apart across four teams.
      people: crowd(40),
      teamCount: 4,
      method: 'random',
      rules: [0, 1, 2, 3, 4].flatMap((a) =>
        [0, 1, 2, 3, 4].filter((b) => b > a).map((b) => ({ first: `P${a}`, second: `P${b}` })),
      ),
    },
  ],
  examples: [
    {
      title: 'Balanced five-a-side soccer',
      inputs: {
        people: [
          { name: 'Marcus', skill: 9 },
          { name: 'Priya', skill: 8 },
          { name: 'Diego', skill: 8 },
          { name: 'Sofia', skill: 7 },
          { name: 'Kenji', skill: 6 },
          { name: 'Amara', skill: 6 },
          { name: 'Liam', skill: 5 },
          { name: 'Zoe', skill: 5 },
          { name: 'Omar', skill: 4 },
          { name: 'Nina', skill: 3 },
        ],
        method: 'balanced',
        teamCount: 2,
        rules: [
          { first: 'Marcus', rule: 'apart', second: 'Priya' },
          { first: 'Liam', rule: 'together', second: 'Nina' },
        ],
      },
      // Total 61 over two fives: the closest split is 31 and 30.
      outputs: { made: 2, split: '2 teams of 5', gap: 0.2, spread: 0.1, optimal: true },
    },
    {
      title: 'Random quiz teams of up to four',
      inputs: {
        people: 'Ada Bea Cal Dev Esme Finn Gus Hana Ivo Jade Kit'
          .split(' ')
          .map((name) => ({ name })),
        splitBy: 'size',
        perTeam: 4,
        rules: [{ first: 'Ada', rule: 'together', second: 'Bea' }],
      },
      outputs: { made: 3, split: '3 teams of 3–4', gap: null },
    },
    {
      title: 'Only one split obeys the rules',
      inputs: {
        people: ['Ada', 'Bea', 'Cal', 'Dev'].map((name) => ({ name })),
        rules: [
          { first: 'Ada', rule: 'apart', second: 'Bea' },
          { first: 'Ada', rule: 'apart', second: 'Cal' },
        ],
        teamNames: ['Red', 'Blue'],
      },
      outputs: {
        teams: [
          { team: 'Red', members: 'Ada, Dev' },
          { team: 'Blue', members: 'Bea, Cal' },
        ],
      },
    },
    {
      title: 'Three perfectly even teams',
      inputs: {
        people: [6, 5, 4, 3, 2, 1].map((skill, i) => ({ name: `Player ${i + 1}`, skill })),
        method: 'balanced',
        teamCount: 3,
      },
      outputs: {
        gap: 0,
        optimal: true,
        teams: [
          { members: 'Player 1, Player 6', average: 3.5 },
          { members: 'Player 2, Player 5', average: 3.5 },
          { members: 'Player 3, Player 4', average: 3.5 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { people: [{ name: 'Ada' }, { name: 'ada' }] },
      message: 'listed twice',
    },
    {
      inputs: { people: [{ name: 'Ada', skill: 3 }, { name: 'Bea' }], method: 'balanced' },
      message: 'Missing: Bea',
    },
    {
      inputs: {
        people: ['Ada', 'Bea', 'Cal', 'Dev'].map((name) => ({ name })),
        rules: [
          { first: 'Ada', second: 'Bea' },
          { first: 'Ada', second: 'Cal' },
          { first: 'Bea', second: 'Cal' },
        ],
      },
      message: 'No split',
    },
  ],
});
