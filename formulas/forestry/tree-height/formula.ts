import { check, defineFormula, f, radians } from 'formulast';
import { DENDROMETRY, measure, need, result, units } from '../_shared/common';

const reading = (label: string, method: string, max: number, unit?: string) =>
  f.optional(
    f.number({
      label,
      ...(unit ? { unit } : {}),
      min: -max,
      max,
      when: { method },
      help: 'Negative when sighting below eye level.',
    }),
  );

export default defineFormula({
  title: 'Tree height',
  summary: 'Finds the height of a tree from clinometer readings or from the length of its shadow.',
  about:
    'With a clinometer or a phone angle app, stand about one tree height away, measure the level distance to the trunk, and sight the top and the base. Readings below eye level are negative. The topographic scale reads feet of rise per 66 ft chain. Leaning trees and hidden tops throw the answer off, so sight from the side of any lean. For the shadow method, measure the tree’s shadow and the shadow of an upright stick or person at the same time on level ground.',
  tags: [
    'tree height',
    'clinometer',
    'how tall is a tree',
    'hypsometer',
    'shadow method',
    'forest measurement',
    'how to measure tree height',
  ],
  equation:
    'height = distance × (tan top − tan base)\npercent scale: height = distance × (top − base) ÷ 100\ntopo scale: height = distance × (top − base) ÷ 66\nshadow: height = stick height × tree shadow ÷ stick shadow',
  sources: [
    {
      title: 'Oregon State University Extension EC 1129: Tools for Measuring Your Forest',
      url: 'https://ir.library.oregonstate.edu/downloads/4b29b611r',
    },
    DENDROMETRY,
  ],
  inputs: {
    units: units(),
    method: f.choice({
      label: 'Method',
      default: 'percent',
      options: {
        percent: 'Clinometer, percent scale',
        degrees: 'Angle in degrees',
        topo: 'Clinometer, topographic scale',
        shadow: 'Shadow',
      },
    }),
    distance: f.optional(
      measure('ft', 'm', {
        label: 'Level distance to the tree',
        min: 1,
        max: 2000,
        when: { method: ['percent', 'degrees', 'topo'] },
      }),
    ),
    topPct: f.optional(
      f.percent({
        label: 'Reading to the top',
        min: -500,
        max: 500,
        when: { method: 'percent' },
        help: 'Negative when sighting below eye level.',
      }),
    ),
    basePct: f.optional(
      f.percent({
        label: 'Reading to the base',
        min: -500,
        max: 500,
        when: { method: 'percent' },
        help: 'Negative when sighting below eye level.',
      }),
    ),
    topDeg: reading('Angle to the top', 'degrees', 85, '°'),
    baseDeg: reading('Angle to the base', 'degrees', 85, '°'),
    topTopo: reading('Reading to the top', 'topo', 300),
    baseTopo: reading('Reading to the base', 'topo', 300),
    treeShadow: f.optional(
      measure('ft', 'm', {
        label: 'Tree shadow length',
        min: 0.1,
        max: 5000,
        when: { method: 'shadow' },
      }),
    ),
    stick: f.optional(
      measure('ft', 'm', {
        label: 'Height of stick or person',
        min: 0.1,
        max: 100,
        when: { method: 'shadow' },
      }),
    ),
    stickShadow: f.optional(
      measure('ft', 'm', {
        label: 'Shadow of stick or person',
        min: 0.05,
        max: 1000,
        when: { method: 'shadow' },
      }),
    ),
  },
  outputs: {
    height: result('Tree height', 'ft', 'm', 1),
    above: f.optional(result('Top above eye level', 'ft', 'm', 1)),
    below: f.optional(result('Base above eye level', 'ft', 'm', 1)),
  },
  compute: (i) => {
    if (i.method === 'shadow') {
      const s = need(i.treeShadow, 'the tree’s shadow length', 'treeShadow');
      const h = need(i.stick, 'the height of the stick or person', 'stick');
      const hs = need(i.stickShadow, 'the shadow of the stick or person', 'stickShadow');
      return { height: (h * s) / hs, above: null, below: null };
    }
    const d = need(i.distance, 'the distance to the tree', 'distance');
    const [topKey, baseKey, slope] =
      i.method === 'percent'
        ? (['topPct', 'basePct', (v: number) => v / 100] as const)
        : i.method === 'topo'
          ? (['topTopo', 'baseTopo', (v: number) => v / 66] as const)
          : (['topDeg', 'baseDeg', (v: number) => Math.tan(radians(v))] as const);
    const top = need(i[topKey], 'the reading to the top', topKey);
    const base = need(i[baseKey], 'the reading to the base', baseKey);
    check(top > base, 'The reading to the top must be higher than the one to the base.', topKey);
    const above = d * slope(top);
    const below = d * slope(base);
    return { height: above - below, above, below };
  },
  examples: [
    {
      title: 'Percent scale on level ground',
      inputs: { distance: 80, topPct: 63, basePct: -7 },
      outputs: { height: 56, above: 50.4, below: -5.6 },
    },
    {
      title: 'Standing uphill of the tree',
      inputs: { distance: 80, topPct: 48, basePct: -42 },
      outputs: { height: 72 },
    },
    {
      title: 'Topographic scale at one chain',
      inputs: { method: 'topo', distance: 66, topTopo: 60, baseTopo: -5 },
      outputs: { height: 65 },
    },
    {
      title: 'Angles in degrees, metric',
      inputs: { units: 'metric', method: 'degrees', distance: 25, topDeg: 40, baseDeg: -4 },
      outputs: { height: 22.72566108, above: 20.97749078 },
    },
    {
      title: 'Shadow beside a person',
      inputs: { method: 'shadow', treeShadow: 64, stick: 6, stickShadow: 8 },
      outputs: { height: 48 },
    },
  ],
  refusals: [{ inputs: { distance: 80, topPct: 10, basePct: 20 }, message: 'higher' }],
});
