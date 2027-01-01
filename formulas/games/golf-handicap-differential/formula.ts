import { check, defineFormula, f, sum } from 'formulast';

/** Rounds to a step with halves going up, also below zero. */
const nearest = (x: number, k = 10) => {
  const r = Math.floor(x * k + 0.5 + 1e-7) / k;
  return r === 0 ? 0 : r;
};

// [differentials used, adjustment] for 3 to 20 rounds.
const TABLE: [number, number][] = [
  [1, -2],
  [1, -1],
  [1, 0],
  [2, -1],
  [2, 0],
  [2, 0],
  [3, 0],
  [3, 0],
  [3, 0],
  [4, 0],
  [4, 0],
  [4, 0],
  [5, 0],
  [5, 0],
  [6, 0],
  [6, 0],
  [7, 0],
  [8, 0],
];

const show = (x: number, d = 1) => (x < 0 ? `+${(-x).toFixed(d)}` : x.toFixed(d));

export default defineFormula({
  title: 'Golf handicap differential',
  summary:
    'Calculates World Handicap System score differentials, a handicap index, and a course handicap.',
  about:
    'A score differential measures one round against the difficulty of the tees played. The handicap index averages the best differentials in your last 20 rounds, using fewer when you have a shorter record. Enter adjusted gross scores, where each hole is capped at net double bogey. Give a course to turn the index into the strokes you receive there. This covers 18-hole rounds and leaves out the soft and hard caps and exceptional score reductions, so an official index can differ.',
  tags: [
    'golf handicap',
    'handicap index',
    'score differential',
    'course handicap',
    'whs',
    'slope rating',
    'golf',
    'what is my golf handicap',
  ],
  equation:
    'differential = (113 ÷ slope) × (score − course rating − PCC)\nindex = average of the lowest differentials + adjustment, at most 54.0\ncourse handicap = index × slope ÷ 113 + (course rating − par)\nplaying handicap = course handicap × allowance',
  sources: [
    {
      title: 'USGA and R&A, Rules of Handicapping, Rule 5: Handicap Index Calculation',
      url: 'https://www.randa.org/roh/the-rules-of-handicapping/rule-5',
    },
    { title: 'USGA and R&A, Rules of Handicapping (2024), Rules 6.1 and 6.2' },
  ],
  inputs: {
    rounds: f.table({
      label: 'Rounds (most recent 20)',
      min: 1,
      max: 20,
      columns: {
        score: f.integer({ label: 'Score', min: 40, max: 200 }),
        rating: f.number({ label: 'Course rating', min: 50, max: 90 }),
        slope: f.integer({ label: 'Slope', min: 55, max: 155 }),
        pcc: f.optional(f.integer({ label: 'PCC', min: -1, max: 3 })),
      },
    }),
    playRating: f.optional(
      f.number({ label: 'Course rating where you will play', min: 50, max: 90, advanced: true }),
    ),
    playSlope: f.optional(
      f.integer({ label: 'Slope where you will play', min: 55, max: 155, advanced: true }),
    ),
    playPar: f.integer({
      label: 'Par where you will play',
      min: 54,
      max: 80,
      default: 72,
      advanced: true,
    }),
    allowance: f.percent({
      label: 'Handicap allowance',
      min: 1,
      max: 100,
      default: 95,
      advanced: true,
    }),
  },
  outputs: {
    headline: f.text({ label: 'Result' }),
    index: f.optional(
      f.number({
        label: 'Handicap index',
        decimals: 1,
        help: 'Negative values are plus handicaps.',
      }),
    ),
    used: f.optional(f.text({ label: 'Based on' })),
    courseHandicap: f.optional(f.integer({ label: 'Course handicap' })),
    playingHandicap: f.optional(f.integer({ label: 'Playing handicap' })),
    differentials: f.table({
      label: 'Score differentials',
      columns: {
        score: f.integer({ label: 'Score' }),
        tees: f.text({ label: 'Rating / slope' }),
        differential: f.number({ label: 'Differential', decimals: 1 }),
        counts: f.boolean({ label: 'Counts' }),
      },
    }),
  },
  compute: ({ rounds, playRating, playSlope, playPar, allowance }) => {
    check(
      (playRating === null) === (playSlope === null),
      'Enter both the course rating and slope where you will play.',
      playRating === null ? 'playRating' : 'playSlope',
    );
    const diffs = rounds.map((r) => nearest((113 / r.slope) * (r.score - r.rating - (r.pcc ?? 0))));
    const n = diffs.length;
    const [k, adj] = n >= 3 ? TABLE[n - 3] : [0, 0];
    const best = diffs
      .map((_, i) => i)
      .sort((a, b) => diffs[a] - diffs[b] || a - b)
      .slice(0, k);
    const index = k ? Math.min(54, nearest(sum(best.map((i) => diffs[i])) / k + adj)) : null;
    const ch =
      index !== null && playRating !== null && playSlope !== null
        ? (index * playSlope) / 113 + (playRating - playPar)
        : null;
    return {
      headline: index !== null ? show(index) : show(diffs[n - 1]),
      index,
      used: k ? `Lowest ${k} of ${n}${adj ? `, minus ${-adj}` : ''}` : null,
      courseHandicap: ch === null ? null : nearest(ch, 1),
      playingHandicap: ch === null ? null : nearest((ch * allowance) / 100, 1),
      differentials: rounds.map((r, i) => ({
        score: r.score,
        tees: `${r.rating.toFixed(1)} / ${r.slope}`,
        differential: diffs[i],
        counts: best.includes(i),
      })),
    };
  },
  examples: [
    {
      title: 'Eight recent rounds',
      inputs: {
        rounds: [
          [88, 72.2, 135],
          [83, 71.7, 130],
          [82, 71.7, 130],
          [90, 71.3, 133],
          [88, 71.5, 133],
          [95, 71.5, 125],
          [97, 73.8, 140],
          [85, 68.7, 117],
        ].map(([score, rating, slope]) => ({ score, rating, slope, pcc: 0 })),
      },
      outputs: { index: 9.4, used: 'Lowest 2 of 8' },
    },
    {
      title: 'Full record of 20 rounds',
      inputs: {
        rounds: [
          [88, 72.2, 135, 0],
          [83, 71.7, 130, 0],
          [82, 71.7, 130, 0],
          [90, 71.3, 133, -1],
          [88, 71.5, 133, 0],
          [88, 72.2, 135, 0],
          [83, 71.7, 130, 0],
          [90, 72.2, 135, 0],
          [82, 71.7, 130, 0],
          [82, 71.7, 130, 0],
          [87, 71.7, 130, 0],
          [90, 71.7, 130, 0],
          [91, 70.6, 131, 1],
          [91, 71.5, 134, 0],
          [83, 71.7, 130, 0],
          [88, 72.2, 135, 0],
          [85, 71.5, 129, 0],
          [90, 70.0, 128, 0],
          [93, 69.0, 125, 0],
          [85, 71.4, 129, 0],
        ].map(([score, rating, slope, pcc]) => ({ score, rating, slope, pcc })),
      },
      outputs: { index: 10, used: 'Lowest 8 of 20' },
    },
    {
      title: 'Three rounds',
      inputs: {
        rounds: [
          { score: 95, rating: 71.5, slope: 125, pcc: null },
          { score: 97, rating: 73.8, slope: 140, pcc: null },
          { score: 90, rating: 66.1, slope: 105, pcc: null },
        ],
      },
      outputs: {
        index: 16.7,
        differentials: [
          { differential: 21.2 },
          { differential: 18.7, counts: true },
          { differential: 25.7 },
        ],
      },
    },
    {
      title: 'One round',
      inputs: { rounds: [{ score: 85, rating: 68.7, slope: 117, pcc: null }] },
      outputs: { headline: '15.7', index: null },
    },
    {
      title: 'Course and playing handicap',
      inputs: {
        rounds: [80, 80, 80, 80, 80].map((score) => ({
          score,
          rating: 71.4,
          slope: 113,
          pcc: null,
        })),
        playRating: 71,
        playSlope: 125,
        playPar: 71,
        allowance: 85,
      },
      outputs: { index: 8.6, courseHandicap: 10, playingHandicap: 8 },
    },
    {
      title: 'Plus handicap',
      inputs: {
        rounds: [68, 68, 68, 68, 68].map((score) => ({ score, rating: 70, slope: 113, pcc: null })),
      },
      outputs: { headline: '+2.0', index: -2 },
    },
  ],
});
