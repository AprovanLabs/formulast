import { defineFormula, degrees, f, formatNumber } from 'formulast';
import { lengthText, M, must, unitsInput, up } from '../_shared/measures';

export default defineFormula({
  title: 'Ramp dimensions',
  summary: 'Works out the length, landings, and slope of a wheelchair ramp for a given rise.',
  about:
    'Choose a slope to find the length, or enter the space you have to find the slope. The checks follow the 2010 ADA Standards: a running slope no steeper than 1:12, at most 30 in (760 mm) of rise in one run, a level landing at least 60 in (1,525 mm) long at the top and bottom of every run, and handrails on both sides when a run rises more than 6 in (150 mm). Runs are split evenly. Total length assumes a straight ramp with landings at both ends. A gentler slope, such as 1:16 or 1:20, is easier to use.',
  tags: [
    'ramp',
    'wheelchair ramp',
    'ada ramp',
    'ramp slope',
    'accessibility',
    '1:12 slope',
    'handicap ramp',
    'how long should a ramp be',
  ],
  equation:
    'run = rise × slope ratio\nruns = ceil(rise ÷ 30 in)\nlandings = runs + 1\ntotal length = run + landings × landing length\nsurface length = √(run² + rise²)',
  sources: [
    {
      title: 'US Access Board, 2010 ADA Standards, section 405 Ramps',
      url: 'https://www.access-board.gov/ada/chapter/ch04/',
    },
    {
      title: 'US Access Board, Guide to the ADA Standards: Ramps and Curb Ramps',
      url: 'https://www.access-board.gov/ada/guides/chapter-4-ramps-and-curb-ramps/',
    },
  ],
  caution:
    'Checks only slope, rise per run, landing length, and handrails against the US ADA Standards. Confirm width, edge protection, and local rules before building.',
  headline: { mode: { space: 'ratio' } },
  inputs: {
    units: unitsInput('mm, m', 'in, ft'),
    rise: M.mm.need('Total rise', 10, 10000, { us: [0.5, 400] }),
    mode: f.choice({
      label: 'Start from',
      default: 'slope',
      options: { slope: 'A chosen slope', space: 'The length available' },
    }),
    slope: f.number({
      label: 'Slope, run per unit of rise',
      min: 2,
      max: 100,
      default: 12,
      when: { mode: 'slope' },
      help: '12 means 1:12.',
    }),
    space: M.m.opt('Horizontal length for the sloped runs', 0.1, 1000, {
      when: { mode: 'space' },
      help: 'Leave out landings.',
    }),
    landing: M.m.def('Landing length', 1.525, 5, 0.5, 20, { advanced: true }),
  },
  outputs: {
    run: M.m.out('Horizontal run of sloped sections', 2),
    ratio: f.text({ label: 'Slope' }),
    verdict: f.text({ label: 'ADA slope and landing check' }),
    grade: f.percent({ label: 'Grade', decimals: 2 }),
    angle: f.number({ label: 'Angle', unit: '°', decimals: 2 }),
    runs: f.integer({ label: 'Runs' }),
    runRise: M.mm.out('Rise of each run', 0, { decimals: 1 }),
    landings: f.integer({ label: 'Landings, including both ends' }),
    total: M.m.out('Total straight length with landings', 2),
    surface: M.m.out('Length along the sloped surface', 2),
    handrails: f.text({ label: 'Handrails' }),
  },
  compute: (i) => {
    const u = i.units;
    const us = u === 'imperial';
    const rise = M.mm.si(i.rise, u) / 1000;
    const run =
      i.mode === 'space' ? M.m.si(must(i.space, 'space', 'available length'), u) : rise * i.slope;
    const n = run / rise;
    const maxRise = us ? 0.762 : 0.76;
    const runs = up(rise / maxRise);
    const each = rise / runs;
    const landing = M.m.si(i.landing, u);
    const surface = Math.hypot(run, rise);
    const issues: string[] = [];
    if (n < 12 - 1e-9) {
      const tight = us
        ? (n >= 10 - 1e-9 && rise <= 0.1524 + 1e-9) || (n >= 8 - 1e-9 && rise <= 0.0762 + 1e-9)
        : (n >= 10 - 1e-9 && rise <= 0.15 + 1e-9) || (n >= 8 - 1e-9 && rise <= 0.075 + 1e-9);
      issues.push(
        tight
          ? 'Steeper than 1:12; allowed only in existing buildings where space is tight'
          : 'Steeper than 1:12',
      );
    }
    if (landing < (us ? 1.524 : 1.525) - 1e-9) issues.push('Landings shorter than the minimum');
    const rails = each > (us ? 0.1524 : 0.15) + 1e-9;
    return {
      run: M.m.show(run, u),
      ratio: `1:${Number(n.toFixed(2))}`,
      verdict: issues.length ? issues.join('. ') : 'Meets the 1:12 slope and landing length limits',
      grade: 100 / n,
      angle: degrees(Math.atan(1 / n)),
      runs,
      runRise: M.mm.show(each * 1000, u),
      landings: runs + 1,
      total: M.m.show(run + (runs + 1) * landing, u),
      surface: M.m.show(surface, u),
      handrails: rails
        ? `Both sides, about ${lengthText(2 * (surface + runs * 0.6096), u)} in all with extensions`
        : 'Not required by ADA 405.8 for a run this low',
    };
  },
  examples: [
    {
      title: '24 in porch at 1:12',
      inputs: { units: 'imperial', rise: 24 },
      outputs: {
        run: 24,
        ratio: '1:12',
        grade: 8.3333,
        angle: 4.7636,
        runs: 1,
        landings: 2,
        total: 34,
        surface: 24.0832,
      },
      tolerance: 0.0001,
    },
    {
      title: '48 in rise needs two runs',
      inputs: { units: 'imperial', rise: 48 },
      outputs: { run: 48, runs: 2, runRise: 24, landings: 3, total: 63 },
    },
    {
      title: 'Gentler 1:16 metric ramp',
      inputs: { rise: 600, slope: 16 },
      outputs: { run: 9.6, grade: 6.25, total: 12.65 },
    },
    {
      title: 'Only 4 m available',
      inputs: { rise: 400, mode: 'space', space: 4 },
      outputs: { ratio: '1:10', grade: 10, verdict: 'Steeper than 1:12' },
    },
    {
      title: 'Single 5 in step',
      inputs: { units: 'imperial', rise: 5 },
      outputs: { run: 5, handrails: 'Not required by ADA 405.8 for a run this low' },
    },
  ],
  refusals: [{ inputs: { rise: 400, mode: 'space' }, message: 'available length' }],
});
