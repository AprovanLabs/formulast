import { check, defineFormula, f, plural } from 'formulast';

const games = (label: string) => f.integer({ label, min: 0, max: 1000 });

export default defineFormula({
  title: 'Magic number',
  summary: 'Counts the wins and rival losses that clinch a title or eliminate a team.',
  about:
    'A magic number is the combination of your wins and a rival’s losses after which that rival can no longer finish ahead of you. Each one lowers it by one, and beating the rival head to head lowers it by two. The same count seen from behind is the elimination number. With several rivals, use the one with the fewest losses. By default you need to finish one win clear; if you already hold the tiebreaker, a tie is enough. The formula assumes both teams play the same number of games, every game has a winner, and the two schedules are independent, so remaining head-to-head games can settle a race sooner.',
  tags: [
    'magic number',
    'elimination number',
    'clinching number',
    'tragic number',
    'games back',
    'pennant race',
    'baseball',
    'mlb',
    'playoff race',
    'what is our magic number',
  ],
  equation:
    'magic number = games in season + 1 − your wins − rival’s losses\nelimination number = games in season + 1 − rival’s wins − your losses\nsubtract 1 from the number of the team that holds the tiebreaker\ngames ahead = ((your wins − rival’s wins) + (rival’s losses − your losses)) ÷ 2',
  sources: [
    {
      title: 'MLB.com Glossary, Magic Number (MN)',
      url: 'https://www.mlb.com/glossary/advanced-stats/magic-number',
    },
    {
      title: 'Baseball Reference, Magic Number',
      url: 'https://www.baseball-reference.com/glossary/magic-number/',
    },
    {
      title: 'Wikipedia, Magic number (sports): tiebreakers and worked examples',
      url: 'https://en.wikipedia.org/wiki/Magic_number_(sports)',
    },
  ],
  inputs: {
    season: f.integer({
      label: 'Games in the season',
      min: 1,
      max: 1000,
      default: 162,
      help: '162 in MLB, 82 in the NBA, 17 in the NFL.',
    }),
    wins: games('Your wins'),
    losses: games('Your losses'),
    rivalWins: games('Rival’s wins'),
    rivalLosses: games('Rival’s losses'),
    tiebreak: f.choice({
      label: 'Who holds the tiebreaker',
      default: 'open',
      options: { open: 'Undecided or none', mine: 'My team', rival: 'The rival' },
    }),
  },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Lead' }),
    magic: f.optional(
      f.integer({
        label: 'Magic number',
        help: 'Your wins plus the rival’s losses needed to clinch.',
      }),
    ),
    elimination: f.optional(
      f.integer({
        label: 'Elimination number',
        help: 'Your losses plus the rival’s wins that eliminate you.',
      }),
    ),
    status: f.text({ label: 'Outlook' }),
    ahead: f.number({
      label: 'Games ahead',
      decimals: 1,
      help: 'Negative when you trail.',
    }),
    left: f.integer({ label: 'Your games left' }),
    rivalLeft: f.integer({ label: 'Rival’s games left' }),
    best: f.integer({ label: 'Most wins you can finish with' }),
    rivalBest: f.integer({ label: 'Most wins the rival can finish with' }),
  },
  compute: ({ season, wins, losses, rivalWins, rivalLosses, tiebreak }) => {
    const left = season - wins - losses;
    const rivalLeft = season - rivalWins - rivalLosses;
    check(left >= 0, 'Your wins and losses exceed the games in the season.', 'wins');
    check(
      rivalLeft >= 0,
      'The rival’s wins and losses exceed the games in the season.',
      'rivalWins',
    );
    const best = season - losses;
    const rivalBest = season - rivalLosses;
    const magic = Math.max(0, rivalBest - wins + (tiebreak === 'mine' ? 0 : 1));
    const elimination = Math.max(0, best - rivalWins + (tiebreak === 'rival' ? 0 : 1));
    const ahead = (wins - rivalWins + (rivalLosses - losses)) / 2;
    const tied = magic > 0 && elimination > 0 && left === 0 && rivalLeft === 0;
    let status: string;
    if (magic === 0) status = 'Clinched against this rival.';
    else if (elimination === 0) status = 'Eliminated by this rival.';
    else if (tied) status = 'The season is over with the teams tied.';
    else if (magic <= left)
      status = `You control your fate: ${plural(magic, 'more win')} ${magic === 1 ? 'clinches' : 'clinch'} it.`;
    else {
      const need = magic - left;
      const own = left === 0 ? 'With no games left' : 'Even if you win out';
      status = `${own}, you need the rival to lose ${plural(need, 'game')}.`;
      if (tiebreak === 'open' && need === 1)
        status += ' You can secure at least a tie on your own.';
    }
    return {
      lead: tied ? 'status' : ahead >= 0 ? 'magic' : 'elimination',
      magic: elimination === 0 || tied ? null : magic,
      elimination: magic === 0 || tied ? null : elimination,
      status,
      ahead,
      left,
      rivalLeft,
      best,
      rivalBest,
    };
  },
  examples: [
    {
      title: 'Late-season division lead',
      inputs: { wins: 96, losses: 58, rivalWins: 93, rivalLosses: 62 },
      outputs: { magic: 5, elimination: 12, ahead: 3.5, left: 8, rivalLeft: 7, rivalBest: 100 },
    },
    {
      title: 'Chasing the leader',
      inputs: { wins: 75, losses: 71, rivalWins: 88, rivalLosses: 56 },
      outputs: { magic: 32, elimination: 4, ahead: -14, lead: 'elimination' },
    },
    {
      title: 'NBA race holding the tiebreaker',
      inputs: {
        season: 82,
        wins: 60,
        losses: 15,
        rivalWins: 55,
        rivalLosses: 20,
        tiebreak: 'mine',
      },
      outputs: { magic: 2, elimination: 13 },
    },
    {
      title: 'Title clinched',
      inputs: { wins: 100, losses: 55, rivalWins: 90, rivalLosses: 65 },
      outputs: { magic: 0, elimination: null, status: 'Clinched against this rival.' },
    },
    {
      title: 'Eliminated',
      inputs: { wins: 90, losses: 65, rivalWins: 100, rivalLosses: 55 },
      outputs: { magic: null, elimination: 0 },
    },
  ],
  refusals: [
    {
      inputs: { season: 82, wins: 60, losses: 30, rivalWins: 50, rivalLosses: 30 },
      message: 'exceed the games',
    },
  ],
});
