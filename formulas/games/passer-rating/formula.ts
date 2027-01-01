import { check, clamp, defineFormula, f, sum } from 'formulast';

const count = (label: string) => f.integer({ label, min: 0, max: 20000 });

export default defineFormula({
  title: 'Passer rating',
  summary: 'Works out the NFL passer rating and NCAA passing efficiency from a passing line.',
  about:
    'Both ratings combine completion rate, yards per attempt, touchdowns, and interceptions. The NFL formula, also used in the CFL, scores each of the four between 0 and 2.375, so the total runs from 0 to 158.3. The NCAA formula has no caps and was scaled so that 100 meant an average passer when it was introduced; the same numbers usually give a much higher figure there. Sacks are left out of both. This is the traditional passer rating and differs from ESPN’s QBR.',
  tags: [
    'passer rating',
    'quarterback rating',
    'qb rating',
    'passing efficiency',
    'nfl',
    'ncaa',
    'football',
    'how is passer rating calculated',
  ],
  equation:
    'a = (completions ÷ attempts − 0.3) × 5\nb = (yards ÷ attempts − 3) × 0.25\nc = touchdowns ÷ attempts × 20\nd = 2.375 − interceptions ÷ attempts × 25\neach of a, b, c, d limited to 0–2.375\nNFL = (a + b + c + d) ÷ 6 × 100\nNCAA = (8.4 × yards + 330 × touchdowns + 100 × completions − 200 × interceptions) ÷ attempts',
  sources: [
    {
      title: 'NFL.com, NFL Quarterback Rating Formula (archived)',
      url: 'https://web.archive.org/web/20110814052052/http://www.nfl.com/help/quarterbackratingformula',
    },
    {
      title: 'NCAA 2022 Football Statisticians’ Manual, B.I. 16 Pass Efficiency (archived)',
      url: 'https://web.archive.org/web/20250624122615/http://fs.ncaa.org/Docs/stats/Stats_Manuals/Football/2022.pdf',
    },
  ],
  inputs: {
    league: f.choice({
      label: 'Rating',
      default: 'nfl',
      options: { nfl: 'NFL passer rating', ncaa: 'NCAA passing efficiency' },
    }),
    attempts: f.integer({ label: 'Pass attempts', min: 1, max: 20000 }),
    completions: count('Completions'),
    yards: f.integer({ label: 'Passing yards', unit: 'yd', min: -100000, max: 200000 }),
    touchdowns: count('Touchdown passes'),
    interceptions: count('Interceptions'),
  },
  headline: { league: { nfl: 'nfl', ncaa: 'ncaa' } },
  outputs: {
    nfl: f.number({
      label: 'NFL passer rating',
      decimals: 1,
    }),
    ncaa: f.number({
      label: 'NCAA passing efficiency',
      decimals: 2,
    }),
    completionRate: f.percent({ label: 'Completion rate', decimals: 1 }),
    yardsPerAttempt: f.number({ label: 'Yards per attempt', decimals: 1 }),
    parts: f.table({
      label: 'Components',
      columns: {
        part: f.text({ label: 'Component' }),
        points: f.number({ label: 'Points', decimals: 2 }),
      },
    }),
  },
  compute: ({ league, attempts, completions, yards, touchdowns, interceptions }) => {
    check(completions <= attempts, 'Completions can’t exceed attempts.', 'completions');
    check(touchdowns <= completions, 'Touchdown passes can’t exceed completions.', 'touchdowns');
    check(
      completions + interceptions <= attempts,
      'Completions and interceptions together can’t exceed attempts.',
      'interceptions',
    );
    check(
      Math.abs(yards) <= 99 * completions,
      'Passing yards must be within 99 yards per completion.',
      'yards',
    );
    const c = completions / attempts;
    const y = yards / attempts;
    const t = touchdowns / attempts;
    const i = interceptions / attempts;
    const pro = [(c - 0.3) * 5, (y - 3) * 0.25, t * 20, 2.375 - i * 25].map((v) =>
      clamp(v, 0, 2.375),
    );
    const college = [c * 100, y * 8.4, t * 330, i === 0 ? 0 : -i * 200];
    const shown = league === 'ncaa' ? college : pro;
    return {
      nfl: (sum(pro) / 6) * 100,
      ncaa: sum(college),
      completionRate: c * 100,
      yardsPerAttempt: y,
      parts: ['Completions', 'Yards', 'Touchdowns', 'Interceptions'].map((part, k) => ({
        part,
        points: shown[k],
      })),
    };
  },
  examples: [
    {
      title: 'Steve Young’s 1994 season',
      inputs: { attempts: 461, completions: 324, yards: 3969, touchdowns: 35, interceptions: 10 },
      outputs: { nfl: 112.8, ncaa: 163.318 },
      tolerance: 0.01,
    },
    {
      title: 'NCAA manual sample',
      inputs: {
        league: 'ncaa',
        attempts: 166,
        completions: 98,
        yards: 1567,
        touchdowns: 16,
        interceptions: 7,
      },
      outputs: {
        ncaa: 161.71,
        parts: [{ points: 59.04 }, { points: 79.29 }, { points: 31.81 }, { points: -8.43 }],
      },
      tolerance: 0.01,
    },
    {
      title: 'Perfect NFL game',
      inputs: { attempts: 10, completions: 10, yards: 125, touchdowns: 2, interceptions: 0 },
      outputs: { nfl: 158.3333, ncaa: 271 },
      tolerance: 0.001,
    },
    {
      title: 'Every NFL component at zero',
      inputs: { attempts: 20, completions: 5, yards: 40, touchdowns: 0, interceptions: 3 },
      outputs: { nfl: 0, ncaa: 11.8 },
    },
  ],
  refusals: [
    {
      inputs: { attempts: 10, completions: 11, yards: 100, touchdowns: 1, interceptions: 0 },
      message: 'exceed attempts',
    },
  ],
});
