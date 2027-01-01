import { check, defineFormula, f, mean } from 'formulast';
import { maybe, maybeOut, need, sized, sizedOut, unitsInput, up } from '../_shared/shop-units';

const SMALL: [string, string] = ['fl oz', 'mL'];
const LARGE: [string, string] = ['US gal', 'L'];

export default defineFormula({
  title: 'Epoxy resin volume',
  summary:
    'Works out how much epoxy resin and hardener to mix for a river table, mold, or coating.',
  about:
    'Finds the volume of the space to fill, adds an allowance for spills and residue in the cups, and splits it by the mix ratio on your product’s label. For a river, measure the gap between the slabs at evenly spaced points along its length; the average is used. Enter the ratio by volume, since ratios by weight differ. Give the deepest pour your product allows to split the job into equal layers. The estimate assumes straight sides and leaves out seal coats, runoff over edges, and resin soaked up by the wood.',
  tags: [
    'epoxy resin',
    'river table',
    'resin calculator',
    'epoxy mix ratio',
    'deep pour',
    'tabletop epoxy',
    'how much epoxy do i need',
  ],
  equation:
    'V = area × depth × count × (1 + extra)\nresin = V × r ÷ (r + 1), hardener = V ÷ (r + 1), for an r:1 ratio\n1 US gal = 231 in³ = 128 fl oz; 1 mL = 1000 mm³',
  sources: [
    {
      title: 'TotalBoat Fathom deep pour epoxy technical data sheet',
      url: 'https://www.totalboat.com/cdn/shop/files/totalboat-fathom-tds-021225.pdf',
    },
    {
      title: 'Epoxy.com tabletop resin coverage (231 in³ per gallon)',
      url: 'https://www.epoxy.com/epoxy-tabletop-resin.aspx',
    },
    {
      title: 'EcoPoxy support: exotherm, pour depth, and safety',
      url: 'https://www.ecopoxy.com/pages/support',
    },
  ],
  caution:
    'Uncured epoxy can cause skin allergies and eye injury, and pours that are too deep can overheat. Wear gloves and eye protection, ventilate, and follow your product’s mix ratio, pour limit, and safety data sheet.',
  inputs: {
    units: unitsInput(),
    project: f.choice({
      label: 'Project',
      options: {
        river: 'River table',
        box: 'Rectangular mold or pour',
        round: 'Round mold or pour',
        coating: 'Coating on a rectangular top',
      },
      default: 'river',
    }),
    length: maybe('Length', [0.25, 600], [5, 15000], {
      when: { project: ['river', 'box', 'coating'] },
    }),
    gaps: f.list({
      label: 'River widths',
      of: sized('Width', [0.1, 120], [2, 3000]),
      min: 0,
      max: 100,
      default: [],
      when: { project: 'river' },
      help: 'Gap between the slabs at evenly spaced points along the river.',
    }),
    width: maybe('Width', [0.25, 600], [5, 15000], { when: { project: ['box', 'coating'] } }),
    diameter: maybe('Diameter', [0.25, 600], [5, 15000], { when: { project: 'round' } }),
    depth: sized('Total depth of epoxy', [0.01, 48], [0.2, 1200], {
      help: 'For a coating, the finished thickness of all coats together.',
    }),
    ratio: f.number({
      label: 'Parts resin per part hardener',
      min: 0.2,
      max: 10,
      help: 'By volume, from the label. Enter 2 for a 2:1 mix or 1 for 1:1.',
    }),
    count: f.integer({ label: 'Number of identical pours', min: 1, max: 1000, default: 1 }),
    maxPour: maybe('Deepest pour allowed', [0.01, 48], [0.2, 1200], {
      help: 'Optional. The limit per layer on your product’s data sheet.',
    }),
    extra: f.percent({
      label: 'Extra allowance',
      min: 0,
      max: 100,
      default: 10,
      help: 'Covers residue in cups, small leaks, and measuring error.',
    }),
    price: maybe('Price of mixed epoxy', [0, 10000], [0, 10000], {
      in: ['$/gal', '$/L'],
      advanced: true,
      help: 'Optional. Kit price divided by the mixed volume it makes.',
    }),
  },
  outputs: {
    total: sizedOut('Mixed epoxy needed', { in: LARGE }),
    totalSmall: sizedOut('Mixed epoxy in smaller units', { in: SMALL }),
    resin: sizedOut('Resin (part A)', { in: SMALL }),
    hardener: sizedOut('Hardener (part B)', { in: SMALL }),
    layers: f.optional(f.integer({ label: 'Layers' })),
    layerDepth: maybeOut('Depth of each layer'),
    layerResin: maybeOut('Resin per layer', {
      in: SMALL,
      help: 'For all identical pours together.',
    }),
    layerHardener: maybeOut('Hardener per layer', {
      in: SMALL,
      help: 'For all identical pours together.',
    }),
    averageGap: maybeOut('Average river width'),
    area: sizedOut('Area of one pour', { in: ['ft²', 'm²'] }),
    cost: f.optional(f.money({ label: 'Estimated cost' })),
  },
  compute: (i) => {
    const us = i.units === 'imperial';
    let area: number;
    let averageGap: number | null = null;
    if (i.project === 'round') area = (Math.PI / 4) * need(i.diameter, 'diameter', 'diameter') ** 2;
    else {
      const length = need(i.length, 'length', 'length');
      if (i.project === 'river') {
        check(i.gaps.length > 0, 'Enter at least one river width.', 'gaps');
        averageGap = mean(i.gaps);
        area = length * averageGap;
      } else area = length * need(i.width, 'width', 'width');
    }
    const volume = area * i.depth * i.count * (1 + i.extra / 100);
    const total = us ? volume / 231 : volume / 1e6;
    const small = us ? total * 128 : total * 1000;
    const hardener = small / (i.ratio + 1);
    const resin = small - hardener;
    const layers = i.maxPour === null ? null : Math.max(1, up(i.depth / i.maxPour));
    return {
      total,
      totalSmall: small,
      resin,
      hardener,
      layers,
      layerDepth: layers === null ? null : i.depth / layers,
      layerResin: layers === null ? null : resin / layers,
      layerHardener: layers === null ? null : hardener / layers,
      averageGap,
      area: us ? area / 144 : area / 1e6,
      cost: i.price === null ? null : i.price * total,
    };
  },
  examples: [
    {
      title: 'River table in two layers',
      inputs: { length: 72, gaps: [6, 7.5, 9, 8, 6.5], depth: 3, ratio: 2, maxPour: 2 },
      outputs: {
        total: 7.611429,
        resin: 649.5086,
        hardener: 324.7543,
        area: 3.7,
        layers: 2,
        layerDepth: 1.5,
        layerResin: 324.7543,
        averageGap: 7.4,
      },
      tolerance: 0.001,
    },
    {
      title: 'One gallon coats 12.8 ft² at 1/8 in',
      inputs: { project: 'coating', length: 76.8, width: 24, depth: 0.125, ratio: 1, extra: 0 },
      outputs: { total: 1, area: 12.8 },
      tolerance: 0.005,
    },
    {
      title: 'Set of round coasters',
      inputs: { project: 'round', diameter: 4, depth: 0.375, ratio: 1, count: 6 },
      outputs: { total: 0.13464, resin: 8.6169, hardener: 8.6169, area: 0.087266 },
      tolerance: 0.001,
    },
    {
      title: 'Metric casting block',
      inputs: {
        units: 'metric',
        project: 'box',
        length: 150,
        width: 50,
        depth: 50,
        ratio: 2,
        price: 30,
      },
      outputs: { total: 0.4125, resin: 275, hardener: 137.5, area: 0.0075, cost: 12.375 },
      tolerance: 0.001,
    },
    {
      title: 'Metric river table',
      inputs: {
        units: 'metric',
        length: 1800,
        gaps: [150, 200, 250],
        depth: 40,
        ratio: 2,
        maxPour: 40,
      },
      outputs: {
        total: 15.84,
        resin: 10560,
        hardener: 5280,
        area: 0.36,
        layers: 1,
        layerDepth: 40,
        layerResin: 10560,
      },
      tolerance: 0.001,
    },
    {
      title: 'Metric round mold',
      inputs: { units: 'metric', project: 'round', diameter: 300, depth: 20, ratio: 3 },
      outputs: { total: 1.555088, resin: 1166.3163, hardener: 388.7721, area: 0.070686 },
      tolerance: 0.001,
    },
    {
      title: 'Rectangular serving tray pour',
      inputs: { project: 'box', length: 18, width: 12, depth: 0.5, ratio: 2 },
      outputs: { total: 0.514286, resin: 43.8857, hardener: 21.9429, area: 1.5 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { length: 60, depth: 1.5, ratio: 2 }, message: 'river width' },
    { inputs: { project: 'round', depth: 1, ratio: 2 }, message: 'diameter' },
  ],
});
