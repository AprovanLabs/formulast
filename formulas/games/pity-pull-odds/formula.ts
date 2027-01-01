import { check, defineFormula, f } from 'formulast';
import { targetsAfter } from './pity';

export default defineFormula({
  title: 'Gacha pull odds',
  summary:
    'Calculates the exact chance of getting a target item within a number of gacha pulls under pity rules.',
  about:
    'Many gacha games guarantee a rare item after a run of misses (hard pity) and raise the odds on the pulls before that (soft pity). Enter the rules your game publishes. The odds here come from the full probability distribution, so they need no simulation. The pity counter resets after every rare item. If only some rare items are the featured target, a non-featured one makes the next rare item guaranteed to be the target, and that guarantee clears once you get it. Soft pity rates are often community estimates, since games seldom publish them. Other systems, such as fate points or a target chance that never becomes guaranteed, are outside this model.',
  tags: [
    'gacha',
    'pity',
    'soft pity',
    'hard pity',
    'wish odds',
    '50/50',
    'banner pulls',
    'loot box',
    'probability',
    'how many pulls do i need',
  ],
  equation:
    'rate on pull n = base + soft pity increase × (n − soft pity start + 1), capped at 100%; 100% at hard pity\nchance of the rare item on pull n = rate(n) × chance of missing every earlier pull\nexpected pulls per target = expected pulls per rare item × (2 − featured chance)\nchance within N pulls = sum of the chances of finishing on pulls 1 to N',
  sources: [
    {
      title:
        'Hou, Zhu, and Zhang, State-Dependent Asymmetry in Soft-Pity Gacha Waiting-Time Models, Symmetry 18(6), 2026',
      url: 'https://www.mdpi.com/2073-8994/18/6/1051',
    },
  ],
  inputs: {
    pulls: f.integer({ label: 'Pulls available', min: 1, max: 10000 }),
    baseRate: f.percent({ label: 'Base chance per pull', min: 0, max: 100 }),
    hardPity: f.integer({
      label: 'Hard pity',
      min: 1,
      max: 200,
      help: 'The pull on which a rare item is guaranteed, such as 90.',
    }),
    currentPity: f.integer({
      label: 'Pulls since last rare item',
      min: 0,
      max: 199,
      default: 0,
    }),
    copies: f.integer({ label: 'Copies wanted', min: 1, max: 10, default: 1 }),
    featured: f.percent({
      label: 'Chance a rare item is the target',
      min: 0,
      max: 100,
      default: 100,
      help: 'Use 50 for a 50/50 banner. After a miss, the next rare item is always the target.',
    }),
    guaranteed: f.boolean({
      label: 'Next rare item is guaranteed to be the target',
      default: false,
      help: 'Turn on if your last rare item was not the target. It matters only when the chance above is below 100%.',
    }),
    softPity: f.boolean({ label: 'Include soft pity', default: false }),
    softStart: f.optional(
      f.integer({
        label: 'Soft pity starts on pull',
        min: 1,
        max: 199,
        when: { softPity: true },
        help: 'The first pull with a raised chance.',
      }),
    ),
    softStep: f.optional(
      f.percent({
        label: 'Increase per soft pity pull',
        min: 0.01,
        max: 100,
        when: { softPity: true },
        help: 'Percentage points added to the chance on each pull from the start of soft pity.',
      }),
    ),
    costPerPull: f.optional(
      f.number({
        label: 'Currency per pull',
        min: 0,
        max: 1e6,
        advanced: true,
        help: 'In the game’s own currency, such as 160.',
      }),
    ),
  },
  outputs: {
    chance: f.percent({ label: 'Chance of getting every copy wanted' }),
    expected: f.number({ label: 'Average pulls needed', decimals: 1 }),
    median: f.integer({ label: 'Pulls for a 50% chance' }),
    likely: f.integer({ label: 'Pulls for a 90% chance' }),
    nearCertain: f.integer({ label: 'Pulls for a 99% chance' }),
    worst: f.integer({ label: 'Pulls that guarantee success' }),
    expectedCost: f.optional(f.number({ label: 'Average currency needed', decimals: 0 })),
    worstCost: f.optional(f.number({ label: 'Currency that guarantees success', decimals: 0 })),
    longRun: f.percent({
      label: 'Long-run rare item rate',
      decimals: 2,
      help: 'Share of all pulls that give a rare item, featured or not, over many cycles from zero pity.',
    }),
    curve: f.table({
      label: 'Chance by number of pulls',
      columns: {
        at: f.integer({ label: 'Pulls' }),
        odds: f.percent({ label: 'Chance of success', decimals: 2 }),
      },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 'at', y: ['odds'], title: 'Chance of success' },
  compute: (i) => {
    check(
      i.currentPity < i.hardPity,
      `Pulls since the last rare item must be below the hard pity of ${i.hardPity}.`,
      'currentPity',
    );
    let softStart = 0;
    let softStep = 0;
    if (i.softPity) {
      check(i.softStart !== null, 'Enter the pull on which soft pity starts.', 'softStart');
      check(
        i.softStep !== null,
        'Enter how much the chance rises on each soft pity pull.',
        'softStep',
      );
      check(
        i.softStart < i.hardPity,
        `Soft pity must start before the hard pity of ${i.hardPity}.`,
        'softStart',
      );
      softStart = i.softStart;
      softStep = i.softStep / 100;
    }
    const { dist, mean, worst, freshMean } = targetsAfter(
      { base: i.baseRate / 100, hard: i.hardPity, softStart, softStep },
      i.currentPity,
      i.featured / 100,
      i.guaranteed,
      i.copies,
    );
    const cdf = new Array<number>(worst + 1).fill(0);
    let total = 0;
    for (let n = 1; n < worst; n++) {
      total += dist[n];
      cdf[n] = Math.min(1, total);
    }
    cdf[worst] = 1;
    const reach = (q: number) => {
      for (let n = 1; n < worst; n++) if (cdf[n] >= q - 1e-10) return n;
      return worst;
    };
    const at = (n: number) => (n >= worst ? 100 : cdf[n] * 100);

    const stride = Math.ceil(worst / 100);
    const curve = [];
    for (let n = 0; n < worst; n += stride) {
      curve.push({ at: n, odds: at(n) });
      if (i.pulls > n && i.pulls < Math.min(worst, n + stride))
        curve.push({ at: i.pulls, odds: at(i.pulls) });
    }
    curve.push({ at: worst, odds: 100 });

    return {
      chance: at(i.pulls),
      expected: mean,
      median: reach(0.5),
      likely: reach(0.9),
      nearCertain: reach(0.99),
      worst,
      expectedCost: i.costPerPull === null ? null : mean * i.costPerPull,
      worstCost: i.costPerPull === null ? null : worst * i.costPerPull,
      longRun: 100 / freshMean,
      curve,
    };
  },
  examples: [
    {
      title: 'One featured target with a 50/50',
      inputs: {
        pulls: 100,
        baseRate: 0.6,
        hardPity: 90,
        featured: 50,
        softPity: true,
        softStart: 74,
        softStep: 5.85,
      },
      outputs: {
        chance: 63.39745,
        expected: 93.5065,
        median: 80,
        likely: 156,
        nearCertain: 161,
        worst: 180,
        longRun: 1.604167,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Hard pity only',
      inputs: { pulls: 60, baseRate: 0.6, hardPity: 90, costPerPull: 160 },
      outputs: {
        chance: 30.307978,
        expected: 69.6998,
        median: 90,
        worst: 90,
        expectedCost: 11151.9686,
        worstCost: 14400,
      },
      tolerance: 0.01,
    },
    {
      title: 'Ten rare items',
      inputs: {
        pulls: 650,
        baseRate: 0.6,
        hardPity: 90,
        copies: 10,
        softPity: true,
        softStart: 74,
        softStep: 5.85,
      },
      outputs: { chance: 61.25, expected: 623.38, median: 629, likely: 719, nearCertain: 775 },
      tolerance: 0.01,
    },
    {
      title: 'Two copies, starting with a guarantee',
      inputs: {
        pulls: 150,
        baseRate: 0.6,
        hardPity: 90,
        currentPity: 40,
        copies: 2,
        featured: 50,
        guaranteed: true,
        softPity: true,
        softStart: 74,
        softStep: 5.85,
      },
      outputs: {
        chance: 69.05935,
        expected: 127.4491,
        median: 118,
        likely: 192,
        nearCertain: 200,
        worst: 230,
      },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    { inputs: { pulls: 10, baseRate: 1, hardPity: 50, currentPity: 50 }, message: 'below' },
    { inputs: { pulls: 10, baseRate: 1, hardPity: 50, softPity: true }, message: 'soft pity' },
  ],
});
