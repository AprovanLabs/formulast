import { check, defineFormula, f, plural } from 'formulast';

/** Reads overs in cricket notation, where 17.3 is 17 overs and 3 balls. */
function balls(overs: number, field: string): number {
  const whole = Math.floor(overs + 1e-9);
  const part = Math.round((overs - whole) * 10);
  check(
    Math.abs(overs - whole - part / 10) < 1e-6 && part <= 5,
    `${overs} isn’t valid overs notation. The digit after the point counts balls, 0 to 5, as in 17.3.`,
    field,
  );
  return whole * 6 + part;
}
const oversText = (n: number) => (n % 6 ? `${Math.floor(n / 6)}.${n % 6}` : String(n / 6));
const rate = (runs: number, n: number) => (runs * 6) / n;
const meets = (x: number, goal: number) => x >= goal - 1e-9;

const overs = (label: string) =>
  f.number({
    label,
    min: 0.1,
    max: 100,
    step: 0.1,
    help: 'Cricket notation: 17.3 is 17 overs and 3 balls.',
  });

export default defineFormula({
  title: 'Cricket net run rate',
  summary:
    'Calculates a team’s net run rate across matches and the chase or defense needed to reach a target.',
  about:
    'Net run rate (NRR) separates teams level on points in limited-overs cricket. It pools every match: total runs scored per over faced, minus total runs conceded per over bowled. A side that is all out is charged its full quota of overs. Leave out no-result matches and Super Overs. For a match decided by DLS, enter the adjusted figures: the side batting first gets one run fewer than the revised target off the overs allotted to the chasing side, or the par score off the overs actually faced if play was abandoned. Planning assumes the first innings counts for the full quota. A chase is planned as a win by exactly one run, and a defense as the opponent using its full quota or being bowled out.',
  tags: [
    'nrr',
    'net run rate',
    'cricket',
    'run rate',
    't20',
    'odi',
    'points table',
    'tiebreaker',
    'how is net run rate calculated',
  ],
  equation:
    'NRR = runs scored ÷ overs faced − runs conceded ÷ overs bowled\novers = balls ÷ 6, using the full quota when a side is all out',
  sources: [
    {
      title: 'ICC Men’s One-Day International Playing Conditions (July 2025), clause 16.10.2',
      url: 'https://images.icc-cricket.com/image/upload/prd/d25dbgishkx0kijb4jeu.pdf',
    },
    {
      title: 'ICC Men’s T20 World Cup 2026 Playing Conditions, clause 16.10.7',
      url: 'https://images.icc-cricket.com/image/upload/prd/igqt8cceiusrtat0ru5u.pdf',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'What to work out',
      options: {
        current: 'Current net run rate',
        chase: 'How fast to chase',
        defend: 'How many runs to concede',
      },
      default: 'current',
    }),
    quota: f.integer({ label: 'Overs per innings', min: 1, max: 100, default: 20 }),
    matches: f.table({
      label: 'Completed matches',
      max: 50,
      default: [],
      columns: {
        scored: f.integer({ label: 'Runs scored', min: 0, max: 2000 }),
        faced: overs('Overs faced'),
        allOut: f.boolean({ label: 'All out', default: false }),
        conceded: f.integer({ label: 'Runs conceded', min: 0, max: 2000 }),
        bowled: overs('Overs bowled'),
        opponentAllOut: f.boolean({ label: 'Opponent all out', default: false }),
        matchQuota: f.optional(
          f.integer({
            label: 'Quota if different',
            min: 1,
            max: 100,
            help: 'Overs per innings for this match, if it differs from the usual quota.',
          }),
        ),
      },
    }),
    firstInnings: f.optional(
      f.integer({
        label: 'Opponent’s first-innings score',
        min: 0,
        max: 2000,
        when: { mode: ['chase', 'defend'] },
        follows: { mode: { defend: { label: 'Your first-innings score' } } },
      }),
    ),
    goal: f.optional(
      f.number({
        label: 'Target net run rate',
        min: -20,
        max: 20,
        step: 0.01,
        when: { mode: ['chase', 'defend'] },
        help: 'The overall net run rate you want to reach or beat after this match.',
      }),
    ),
  },
  outputs: {
    plan: f.optional(f.text({ label: 'What’s needed' })),
    current: f.optional(f.number({ label: 'Current net run rate', decimals: 3 })),
    chaseBalls: f.optional(f.integer({ label: 'Most balls to take for the chase' })),
    chaseRate: f.optional(f.number({ label: 'Required run rate for that chase', decimals: 2 })),
    maxConceded: f.optional(f.integer({ label: 'Most runs you can concede' })),
    margin: f.optional(f.integer({ label: 'Smallest winning margin', unit: 'runs' })),
    after: f.optional(
      f.number({
        label: 'Net run rate with that result',
        decimals: 3,
      }),
    ),
    forRate: f.optional(f.number({ label: 'Run rate scored', decimals: 3 })),
    againstRate: f.optional(f.number({ label: 'Run rate conceded', decimals: 3 })),
    totals: f.optional(f.text({ label: 'Totals counted' })),
    history: f.table({
      label: 'Match by match',
      columns: {
        match: f.integer({ label: 'Match' }),
        matchRate: f.number({ label: 'Match NRR', decimals: 3 }),
        running: f.number({ label: 'Overall NRR', decimals: 3 }),
      },
    }),
  },
  compute: ({ mode, quota, matches, firstInnings, goal }) => {
    let rf = 0;
    let bf = 0;
    let ra = 0;
    let ba = 0;
    const history = matches.map((m, i) => {
      const full = (m.matchQuota ?? quota) * 6;
      let x = balls(m.faced, 'matches');
      let y = balls(m.bowled, 'matches');
      check(
        x <= full && y <= full,
        `Match ${i + 1} has more overs than its quota of ${full / 6}.`,
        'matches',
      );
      if (m.allOut) x = full;
      if (m.opponentAllOut) y = full;
      rf += m.scored;
      bf += x;
      ra += m.conceded;
      ba += y;
      return {
        match: i + 1,
        matchRate: rate(m.scored, x) - rate(m.conceded, y),
        running: rate(rf, bf) - rate(ra, ba),
      };
    });
    const played = matches.length > 0;
    const out = {
      plan: null as string | null,
      current: played ? rate(rf, bf) - rate(ra, ba) : null,
      chaseBalls: null as number | null,
      chaseRate: null as number | null,
      maxConceded: null as number | null,
      margin: null as number | null,
      after: null as number | null,
      forRate: played ? rate(rf, bf) : null,
      againstRate: played ? rate(ra, ba) : null,
      totals: played
        ? `${rf} runs off ${oversText(bf)} overs; ${ra} conceded off ${oversText(ba)} overs`
        : null,
      history,
    };
    if (mode === 'current') {
      check(played, 'Add at least one completed match.', 'matches');
      return out;
    }
    check(firstInnings !== null, 'Enter the first-innings score.', 'firstInnings');
    check(goal !== null, 'Enter the net run rate you want to reach.', 'goal');
    const full = quota * 6;
    if (mode === 'chase') {
      const need = firstInnings + 1;
      const against = rate(ra + firstInnings, ba + full);
      const nrr = (n: number) => rate(rf + need, bf + n) - against;
      let n = full;
      while (n > 0 && !meets(nrr(n), goal)) n--;
      if (n === 0) {
        out.plan = `Out of reach: even chasing ${need} in one ball falls short`;
        return out;
      }
      out.plan =
        n === full
          ? `Any win chasing ${need} is enough`
          : n < 6
            ? `Chase ${need} within ${plural(n, 'ball')}`
            : `Chase ${need} within ${oversText(n)} ${n === 6 ? 'over' : 'overs'}`;
      out.chaseBalls = n;
      out.chaseRate = rate(need, n);
      out.after = nrr(n);
      return out;
    }
    check(firstInnings > 0, 'A side that scored 0 can’t win by runs.', 'firstInnings');
    const mine = rate(rf + firstInnings, bf + full);
    const nrr = (r: number) => mine - rate(ra + r, ba + full);
    let r = firstInnings - 1;
    while (r >= 0 && !meets(nrr(r), goal)) r--;
    if (r < 0) {
      out.plan = 'Out of reach: even conceding no runs falls short';
      return out;
    }
    out.plan =
      r === firstInnings - 1
        ? 'Any win is enough'
        : `Hold the opponent to ${plural(r, 'run')} or fewer`;
    out.maxConceded = r;
    out.margin = firstInnings - r;
    out.after = nrr(r);
    return out;
  },
  examples: [
    {
      title: 'South Africa, 1999 World Cup group',
      inputs: {
        quota: 50,
        matches: [
          { scored: 254, faced: 47.2, conceded: 253, bowled: 50 },
          { scored: 199, faced: 50, conceded: 110, bowled: 35.2, opponentAllOut: true },
          { scored: 225, faced: 50, conceded: 103, bowled: 41, opponentAllOut: true },
          { scored: 153, faced: 41, conceded: 152, bowled: 44.3, opponentAllOut: true },
          { scored: 185, faced: 47.2, allOut: true, conceded: 233, bowled: 50 },
        ],
      },
      outputs: {
        current: 0.85894,
        forRate: 4.26294,
        againstRate: 3.404,
        totals: '1016 runs off 238.2 overs; 851 conceded off 250 overs',
      },
      tolerance: 0.00001,
    },
    {
      title: 'Chasing 171 to reach +0.5',
      inputs: {
        mode: 'chase',
        matches: [
          { scored: 180, faced: 20, conceded: 165, bowled: 20 },
          { scored: 142, faced: 20, allOut: true, conceded: 143, bowled: 17.3 },
        ],
        firstInnings: 170,
        goal: 0.5,
      },
      outputs: {
        plan: 'Chase 171 within 15.5 overs',
        current: -0.16333,
        chaseBalls: 95,
        chaseRate: 10.8,
        after: 0.51681,
      },
      tolerance: 0.00001,
    },
    {
      title: 'Defending 190 to reach +0.5',
      inputs: {
        mode: 'defend',
        matches: [
          { scored: 180, faced: 20, conceded: 165, bowled: 20 },
          { scored: 142, faced: 20, allOut: true, conceded: 143, bowled: 17.3 },
        ],
        firstInnings: 190,
        goal: 0.5,
      },
      outputs: { maxConceded: 153, margin: 37, after: 0.51594 },
      tolerance: 0.00001,
    },
    {
      title: 'All out for 127 in a one-day match',
      inputs: {
        quota: 50,
        matches: [{ scored: 127, faced: 25.4, allOut: true, conceded: 128, bowled: 30.5 }],
      },
      outputs: { current: -1.61135 },
      tolerance: 0.00001,
    },
  ],
  refusals: [
    { inputs: {}, message: 'at least one' },
    {
      inputs: { matches: [{ scored: 100, faced: 17.6, conceded: 90, bowled: 20 }] },
      message: 'notation',
    },
  ],
});
