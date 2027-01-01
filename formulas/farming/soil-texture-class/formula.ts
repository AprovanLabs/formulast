import { check, defineFormula, f } from 'formulast';
import { classify, TEXTURES } from './texture';

export default defineFormula({
  title: 'Soil texture class',
  summary: 'Names the USDA soil texture class from the shares of sand, silt, and clay.',
  about:
    'Places a soil on the USDA texture triangle, which sorts mineral soil into twelve classes by particle size. Sand runs from 0.05 to 2 mm, silt from 0.002 to 0.05 mm, and clay is finer still. Use percentages by weight from a lab test or a settled jar, leaving out gravel. If you skip silt, it is taken as whatever remains. Totals slightly off 100% from rounding are scaled to fit. Other countries draw the size limits differently, so their classes may not match.',
  tags: [
    'soil texture',
    'soil triangle',
    'usda soil',
    'loam',
    'clay',
    'what type of soil do i have',
    'soil',
    'jar test',
  ],
  sources: [
    {
      title: 'USDA NRCS: Soil Texture Calculator',
      url: 'https://www.nrcs.usda.gov/resources/guides-and-instructions/soil-texture-calculator',
    },
    {
      title: 'Soil Science Division Staff (2017). Soil Survey Manual. USDA Handbook 18, chapter 3',
    },
  ],
  inputs: {
    sand: f.percent({ label: 'Sand', min: 0, max: 100 }),
    clay: f.percent({ label: 'Clay', min: 0, max: 100 }),
    silt: f.optional(
      f.percent({
        label: 'Silt',
        min: 0,
        max: 100,
        help: 'Optional. Left blank, it is the remainder.',
      }),
    ),
  },
  outputs: {
    texture: f.text({ label: 'Texture class' }),
    group: f.text({ label: 'General texture group' }),
    behavior: f.text({ label: 'Typical behavior' }),
    sandShare: f.percent({ label: 'Sand', decimals: 1 }),
    siltShare: f.percent({ label: 'Silt', decimals: 1 }),
    clayShare: f.percent({ label: 'Clay', decimals: 1 }),
    code: f.text({ label: 'Class code' }),
  },
  compute: ({ sand, clay, silt }) => {
    let s = sand;
    let c = clay;
    if (silt === null) check(sand + clay <= 100, 'Sand and clay add up to more than 100%.', 'clay');
    else {
      const total = sand + silt + clay;
      check(Math.abs(total - 100) <= 2, 'Sand, silt, and clay should add up to 100%.', 'silt');
      s = (sand / total) * 100;
      c = (clay / total) * 100;
    }
    const code = classify(s, c);
    const [texture, group, behavior] = TEXTURES[code];
    return {
      texture,
      group,
      behavior,
      sandShare: s,
      siltShare: Math.max(0, 100 - s - c),
      clayShare: c,
      code,
    };
  },
  examples: [
    {
      title: 'Classic loam',
      inputs: { sand: 40, clay: 20 },
      outputs: { texture: 'Loam', group: 'Medium', code: 'L' },
    },
    {
      title: 'Sandy field',
      inputs: { sand: 65, clay: 10 },
      outputs: { texture: 'Sandy loam', siltShare: 25 },
    },
    {
      title: 'River bottom silt loam',
      inputs: { sand: 20, clay: 15 },
      outputs: { texture: 'Silt loam' },
    },
    {
      title: 'Heavy clay loam',
      inputs: { sand: 33, clay: 33 },
      outputs: { texture: 'Clay loam', group: 'Moderately fine' },
    },
    { title: 'Beach sand', inputs: { sand: 92, clay: 3 }, outputs: { texture: 'Sand' } },
    {
      title: 'Rounded readings',
      inputs: { sand: 25, clay: 50, silt: 26 },
      outputs: { texture: 'Clay', clayShare: 49.50495 },
    },
  ],
  refusals: [
    { inputs: { sand: 70, clay: 40 }, message: 'more than 100%' },
    { inputs: { sand: 40, clay: 20, silt: 20 }, message: 'add up' },
  ],
});
