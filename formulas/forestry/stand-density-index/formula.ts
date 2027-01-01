import { defineFormula, f } from 'formulast';
import { measure, OSU, result, section, units } from '../_shared/common';

const sdiOf = (n: number, q: number, ref: number) => n * (q / ref) ** 1.605;

function stage(r: number) {
  if (r < 25) return 'Open grown, little competition';
  if (r < 35) return 'Competition beginning';
  if (r < 60) return 'Full site occupancy';
  return 'Self-thinning likely';
}

export default defineFormula({
  title: 'Stand density index',
  summary: 'Calculates Reineke’s stand density index and how many trees to remove in a thinning.',
  about:
    'Reineke’s index restates a stand’s crowding as the equivalent number of 10-inch trees per acre, or 25 cm trees per hectare. Dividing by the highest index the species can reach gives relative density. As a rough guide, competition starts near 25% of that maximum, trees fill the site by 35%, and crowding kills trees above about 55 to 60%. Managers growing timber often thin from 60% back to 35%. The maximum varies by species and region: about 450 for ponderosa pine, 400 for longleaf pine, and 600 for coastal Douglas-fir in US units. The index suits even-aged stands of one species best. If you thin from below, enter the larger mean diameter you expect afterward.',
  tags: [
    'stand density index',
    'sdi',
    'reineke',
    'thinning',
    'relative density',
    'stocking',
    'how many trees to thin',
    'basal area',
  ],
  equation:
    'SDI = N × (QMD ÷ 10)^1.605 (÷ 25 in metric)\nrelative density = SDI ÷ maximum SDI\ntrees to leave = target × maximum SDI ÷ (QMD after ÷ 10)^1.605',
  sources: [
    {
      title:
        'Shaw, J. D. (2006). Reineke’s Stand Density Index: Where are we and where do we go from here?',
      url: 'https://www.fs.usda.gov/rm/pubs_other/rmrs_2006_shaw_j006.pdf',
    },
    {
      title:
        'Long, J. N. and Shaw, J. D. (2005). A density management diagram for even-aged ponderosa pine stands',
      url: 'https://research.fs.usda.gov/download/treesearch/14252.pdf',
    },
    OSU,
  ],
  inputs: {
    units: units(),
    density: measure('per acre', 'per ha', { label: 'Trees', min: 1, max: 50000 }),
    qmd: measure('in', 'cm', { label: 'Quadratic mean diameter', min: 0.5, max: 100 }),
    maxSdi: f.number({
      label: 'Maximum SDI for the species',
      min: 50,
      max: 5000,
      help: 'In the same units as the stand. A metric maximum is about 2.5 times the US one.',
    }),
    target: f.percent({
      label: 'Target after thinning',
      min: 5,
      max: 100,
      default: 35,
      help: 'Share of maximum SDI.',
    }),
    after: f.optional(
      measure('in', 'cm', {
        label: 'Mean diameter after thinning',
        min: 0.5,
        max: 100,
        help: 'Leave empty if thinning keeps the mean the same.',
      }),
    ),
  },
  outputs: {
    sdi: f.number({ label: 'Stand density index', decimals: 0 }),
    relative: f.percent({ label: 'Relative density', decimals: 0 }),
    stage: f.text({ label: 'Stage' }),
    remove: result('Trees to remove', 'per acre', 'per ha', 0),
    leave: result('Trees to leave', 'per acre', 'per ha', 0),
    spacing: result('Spacing after thinning', 'ft', 'm', 1),
    basal: result('Basal area now', 'ft²/acre', 'm²/ha', 0),
    basalAfter: result('Basal area after thinning', 'ft²/acre', 'm²/ha', 0),
    limits: f.table({
      label: 'Density guide at the current diameter',
      columns: {
        share: f.percent({ label: 'Of maximum', decimals: 0 }),
        meaning: f.text({ label: 'Meaning' }),
        index: f.number({ label: 'SDI', decimals: 0 }),
        trees: result('Trees', 'per acre', 'per ha', 0),
      },
    }),
  },
  compute: ({ units, density, qmd, maxSdi, target, after }) => {
    const us = units === 'us';
    const ref = us ? 10 : 25;
    const sdi = sdiOf(density, qmd, ref);
    const relative = (100 * sdi) / maxSdi;
    const a = after ?? qmd;
    const leave = Math.min(density, ((target / 100) * maxSdi) / sdiOf(1, a, ref));
    const guide: [number, string][] = [
      [25, 'Onset of competition'],
      [35, 'Full site occupancy'],
      [60, 'Self-thinning begins'],
      [100, 'Maximum'],
    ];
    return {
      sdi,
      relative,
      stage: stage(relative),
      remove: density - leave,
      leave,
      spacing: Math.sqrt((us ? 43560 : 10000) / leave),
      basal: density * section(qmd, us),
      basalAfter: leave * section(a, us),
      limits: guide.map(([share, meaning]) => ({
        share,
        meaning,
        index: (share / 100) * maxSdi,
        trees: ((share / 100) * maxSdi) / sdiOf(1, qmd, ref),
      })),
    };
  },
  examples: [
    {
      title: 'Crowded ponderosa pine',
      inputs: { density: 400, qmd: 8, maxSdi: 450 },
      outputs: {
        sdi: 279.5885749,
        relative: 62.13079442,
        leave: 225.331096,
        remove: 174.668904,
        basal: 139.6263402,
        basalAfter: 78.65539063,
        spacing: 13.90379549,
      },
    },
    {
      title: 'Index equals trees per acre at 10 inches',
      inputs: { density: 270, qmd: 10, maxSdi: 450 },
      outputs: {
        sdi: 270,
        relative: 60,
        remove: 112.5,
        leave: 157.5,
        stage: 'Self-thinning likely',
      },
    },
    {
      title: 'Thinning Douglas-fir from below',
      inputs: { density: 300, qmd: 11, maxSdi: 600, target: 40, after: 12.5 },
      outputs: {
        sdi: 349.5879982,
        relative: 58.26466637,
        leave: 167.7531449,
        remove: 132.2468551,
        basal: 197.985787,
        basalAfter: 142.9611675,
        spacing: 16.11419446,
      },
    },
    {
      title: 'Open stand needs no thinning',
      inputs: { density: 100, qmd: 8, maxSdi: 450 },
      outputs: { remove: 0, leave: 100, stage: 'Open grown, little competition' },
    },
    {
      title: 'Metric spruce stand',
      inputs: { units: 'metric', density: 1500, qmd: 20, maxSdi: 1400 },
      outputs: {
        sdi: 1048.457156,
        relative: 74.88979685,
        leave: 701.0300763,
        remove: 798.9699237,
        basal: 47.1238898,
        basalAfter: 22.02350938,
        spacing: 3.776866851,
      },
    },
  ],
});
