import { check, defineFormula, f } from 'formulast';

const count = (label: string, advanced = false) =>
  f.integer({ label, min: 0, max: 100000, default: 0, advanced: advanced || undefined });
const slash = (x: number) => x.toFixed(3).replace(/^0/, '');

export default defineFormula({
  title: 'Baseball batting and pitching stats',
  summary: 'Calculates batting average, OBP, slugging, OPS, ERA, and WHIP from a stat line.',
  about:
    'Fill in the batting numbers, the pitching numbers, or both. On-base plus slugging (OPS) sums up a hitter’s ability to reach base and hit for power. Earned run average scales runs allowed to a full game, and WHIP counts walks and hits per inning. Innings use baseball notation, where 6.1 means six and one third innings and 6.2 means six and two thirds. For softball or youth leagues, set the innings per game to 7 or 6.',
  tags: [
    'batting average',
    'era',
    'obp',
    'slugging',
    'ops',
    'whip',
    'baseball',
    'softball',
    'sabermetrics',
    'how to calculate era',
  ],
  equation:
    'AVG = H ÷ AB\nOBP = (H + BB + HBP) ÷ (AB + BB + HBP + SF)\nSLG = total bases ÷ AB\nOPS = OBP + SLG\nISO = SLG − AVG\nERA = earned runs × innings per game ÷ IP\nWHIP = (BB + H) ÷ IP\nK/9 = strikeouts × 9 ÷ IP',
  sources: [
    { title: 'MLB Glossary, Standard Stats', url: 'https://www.mlb.com/glossary/standard-stats' },
  ],
  inputs: {
    atBats: count('At bats'),
    hits: count('Hits'),
    doubles: count('Doubles'),
    triples: count('Triples'),
    homeRuns: count('Home runs'),
    walks: count('Walks'),
    hitByPitch: count('Hit by pitch', true),
    sacFlies: count('Sacrifice flies', true),
    innings: f.number({
      label: 'Innings pitched',
      min: 0,
      max: 100000,
      step: 0.1,
      default: 0,
      help: 'Baseball notation: 6.1 is 6⅓ innings.',
    }),
    earnedRuns: count('Earned runs'),
    hitsAllowed: count('Hits allowed'),
    walksAllowed: count('Walks allowed'),
    strikeouts: count('Strikeouts (pitching)'),
    gameLength: f.integer({
      label: 'Innings per game for ERA',
      min: 1,
      max: 9,
      default: 9,
      advanced: true,
    }),
  },
  outputs: {
    line: f.text({ label: 'Stat line' }),
    avg: f.optional(f.number({ label: 'Batting average', decimals: 3 })),
    obp: f.optional(f.number({ label: 'On-base percentage', decimals: 3 })),
    slg: f.optional(f.number({ label: 'Slugging percentage', decimals: 3 })),
    ops: f.optional(f.number({ label: 'OPS', decimals: 3 })),
    iso: f.optional(f.number({ label: 'Isolated power', decimals: 3 })),
    totalBases: f.optional(f.integer({ label: 'Total bases' })),
    era: f.optional(f.number({ label: 'Earned run average', decimals: 2 })),
    whip: f.optional(f.number({ label: 'WHIP', decimals: 2 })),
    k9: f.optional(f.number({ label: 'Strikeouts per 9 innings', decimals: 1 })),
  },
  compute: (i) => {
    const { atBats: ab, hits: h, doubles, triples, homeRuns, walks, hitByPitch: hbp, sacFlies } = i;
    check(h <= ab, 'Hits can’t exceed at bats.', 'hits');
    check(
      doubles + triples + homeRuns <= h,
      'Doubles, triples, and home runs can’t add up to more than total hits.',
      'hits',
    );
    const whole = Math.floor(i.innings + 1e-9);
    const thirds = Math.round((i.innings - whole) * 10);
    check(
      Math.abs(i.innings - whole - thirds / 10) < 1e-6 && thirds <= 2,
      'Write innings in baseball notation, such as 6.1 or 6.2.',
      'innings',
    );
    const ip = whole + thirds / 3;
    check(ab > 0 || ip > 0, 'Enter at bats or innings pitched.', 'atBats');
    const tb = h + doubles + 2 * triples + 3 * homeRuns;
    const avg = ab ? h / ab : null;
    const obp = ab ? (h + walks + hbp) / (ab + walks + hbp + sacFlies) : null;
    const slg = ab ? tb / ab : null;
    const era = ip ? (i.earnedRuns * i.gameLength) / ip : null;
    const parts = [];
    if (ab) parts.push(`${slash(avg!)}/${slash(obp!)}/${slash(slg!)}`);
    if (ip) parts.push(`${era!.toFixed(2)} ERA`);
    return {
      line: parts.join(', '),
      avg,
      obp,
      slg,
      ops: ab ? obp! + slg! : null,
      iso: ab ? slg! - avg! : null,
      totalBases: ab ? tb : null,
      era,
      whip: ip ? (i.hitsAllowed + i.walksAllowed) / ip : null,
      k9: ip ? (i.strikeouts * 9) / ip : null,
    };
  },
  examples: [
    {
      title: 'A full season at the plate',
      inputs: {
        atBats: 550,
        hits: 165,
        doubles: 30,
        triples: 3,
        homeRuns: 25,
        walks: 70,
        hitByPitch: 5,
        sacFlies: 5,
      },
      outputs: {
        line: '.300/.381/.502',
        obp: 0.38095,
        slg: 0.50182,
        ops: 0.88277,
        iso: 0.20182,
        totalBases: 276,
      },
      tolerance: 0.00001,
    },
    {
      title: 'Starting pitcher’s season',
      inputs: {
        innings: 180.2,
        earnedRuns: 54,
        hitsAllowed: 150,
        walksAllowed: 45,
        strikeouts: 200,
      },
      outputs: { line: '2.69 ERA', era: 2.69, whip: 1.0793, k9: 9.9631 },
      tolerance: 0.0001,
    },
    {
      title: 'Softball start, 7-inning ERA',
      inputs: { innings: 6.1, earnedRuns: 2, hitsAllowed: 5, walksAllowed: 2, gameLength: 7 },
      outputs: { era: 2.2105, whip: 1.1053 },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    { inputs: { atBats: 10, hits: 11 }, message: 'exceed' },
    { inputs: { innings: 6.5 }, message: 'notation' },
  ],
});
