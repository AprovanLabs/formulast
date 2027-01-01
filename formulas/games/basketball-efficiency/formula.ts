import { check, defineFormula, f } from 'formulast';

const count = (label: string, help?: string) =>
  f.integer({ label, min: 0, max: 100000, default: 0, ...(help ? { help } : {}) });

export default defineFormula({
  title: 'Basketball efficiency',
  summary:
    'Works out true shooting, effective field goal percentage, and game score from a box score.',
  about:
    'Plain field goal percentage treats every made basket alike and ignores free throws. Effective field goal percentage gives a three-pointer half again as much credit, and true shooting percentage measures points per shooting possession, free throws included. John Hollinger’s game score folds the rest of the box score into one number on roughly the scale of points: about 10 is an average game and 40 an outstanding one. Leave the other stats at zero if you only want shooting figures. The free throw weight of 0.44 is the NBA convention; 0.475 is common for college basketball.',
  tags: [
    'true shooting percentage',
    'ts%',
    'efg%',
    'effective field goal',
    'game score',
    'basketball',
    'nba',
    'box score',
    'how to calculate true shooting',
  ],
  equation:
    'points = 2 × FGM + 3PM + FTM\nTSA = FGA + 0.44 × FTA\nTS% = points ÷ (2 × TSA)\neFG% = (FGM + 0.5 × 3PM) ÷ FGA\ngame score = points + 0.4 FGM − 0.7 FGA − 0.4 (FTA − FTM) + 0.7 OREB + 0.3 DREB + STL + 0.7 AST + 0.7 BLK − 0.4 PF − TOV',
  sources: [
    {
      title: 'Basketball Reference, Glossary (TS%, TSA, eFG%, GmSc)',
      url: 'https://www.basketball-reference.com/about/glossary.html',
    },
    {
      title: 'Ken Pomeroy, Stats Explained (0.475 for college)',
      url: 'https://kenpom.com/blog/stats-explained/',
    },
  ],
  inputs: {
    fgm: f.integer({
      label: 'Field goals made',
      min: 0,
      max: 100000,
      help: 'Including three-pointers, as in a box score.',
    }),
    fga: f.integer({ label: 'Field goals attempted', min: 0, max: 100000 }),
    tpm: count('Three-pointers made'),
    ftm: count('Free throws made'),
    fta: count('Free throws attempted'),
    oreb: count('Offensive rebounds'),
    dreb: count('Defensive rebounds'),
    ast: count('Assists'),
    stl: count('Steals'),
    blk: count('Blocks'),
    tov: count('Turnovers'),
    pf: count('Personal fouls'),
    weight: f.number({
      label: 'Free throw weight',
      min: 0.3,
      max: 0.6,
      step: 0.005,
      default: 0.44,
      advanced: true,
      help: 'Share of a possession charged for each free throw attempt.',
    }),
  },
  outputs: {
    ts: f.optional(f.percent({ label: 'True shooting', decimals: 1 })),
    efg: f.optional(f.percent({ label: 'Effective field goal percentage', decimals: 1 })),
    fg: f.optional(f.percent({ label: 'Field goal percentage', decimals: 1 })),
    ft: f.optional(f.percent({ label: 'Free throw percentage', decimals: 1 })),
    gameScore: f.number({ label: 'Game score', decimals: 1 }),
    points: f.integer({ label: 'Points' }),
    tsa: f.number({ label: 'True shooting attempts', decimals: 2 }),
  },
  compute: (i) => {
    check(i.fgm <= i.fga, 'Field goals made can’t exceed attempts.', 'fgm');
    check(i.tpm <= i.fgm, 'Three-pointers made are part of field goals made.', 'tpm');
    check(i.ftm <= i.fta, 'Free throws made can’t exceed attempts.', 'ftm');
    const points = 2 * i.fgm + i.tpm + i.ftm;
    const tsa = i.fga + i.weight * i.fta;
    const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
    return {
      ts: pct(points, 2 * tsa),
      efg: pct(i.fgm + 0.5 * i.tpm, i.fga),
      fg: pct(i.fgm, i.fga),
      ft: pct(i.ftm, i.fta),
      gameScore:
        points +
        0.4 * i.fgm -
        0.7 * i.fga -
        0.4 * (i.fta - i.ftm) +
        0.7 * i.oreb +
        0.3 * i.dreb +
        i.stl +
        0.7 * i.ast +
        0.7 * i.blk -
        0.4 * i.pf -
        i.tov,
      points,
      tsa,
    };
  },
  examples: [
    {
      title: 'A guard’s 28-point night',
      inputs: {
        fgm: 10,
        fga: 20,
        tpm: 3,
        ftm: 5,
        fta: 6,
        oreb: 1,
        dreb: 6,
        ast: 7,
        stl: 2,
        blk: 1,
        pf: 2,
        tov: 3,
      },
      outputs: { points: 28, tsa: 22.64, ts: 61.8375, efg: 57.5, fg: 50, gameScore: 23.9 },
      tolerance: 0.0001,
    },
    {
      title: 'Four of ten with two threes',
      inputs: { fgm: 4, fga: 10, tpm: 2 },
      outputs: { points: 10, ts: 50, efg: 50, fg: 40, ft: null, gameScore: 4.6 },
    },
    {
      title: 'College center with 0.475 weight',
      inputs: {
        fgm: 8,
        fga: 15,
        tpm: 1,
        ftm: 6,
        fta: 8,
        oreb: 3,
        dreb: 9,
        ast: 2,
        blk: 3,
        pf: 4,
        tov: 1,
        weight: 0.475,
      },
      outputs: { points: 23, tsa: 18.8, ts: 61.1702, efg: 56.6667, ft: 75, gameScore: 20.6 },
      tolerance: 0.0001,
    },
    {
      title: 'Scoreless game',
      inputs: { fgm: 0, fga: 6, tov: 2 },
      outputs: { ts: 0, gameScore: -6.2 },
    },
    {
      title: 'No shots taken',
      inputs: { fgm: 0, fga: 0, stl: 2 },
      outputs: { ts: null, efg: null, gameScore: 2 },
    },
  ],
  refusals: [{ inputs: { fgm: 3, fga: 5, tpm: 4 }, message: 'Three-pointers' }],
});
