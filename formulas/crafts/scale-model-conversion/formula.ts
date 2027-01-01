import { defineFormula, f } from 'formulast';
import { choices, need, unitSystem } from '../_shared/common';

const SCALES = {
  s6: ['1:6', 6],
  s12: ['1:12 (dollhouse)', 12],
  s18: ['1:18', 18],
  g: ['1:22.5 (G scale)', 22.5],
  s24: ['1:24', 24],
  s32: ['1:32 (1 gauge)', 32],
  s35: ['1:35', 35],
  o7mm: ['1:43.5 (British O, 7 mm)', 43.5],
  s48: ['1:48 (American O)', 48],
  s64: ['1:64 (S scale)', 64],
  s72: ['1:72', 72],
  oo: ['1:76.2 (OO, 4 mm)', 76.2],
  ho: ['1:87.1 (HO, NMRA)', 87.1],
  s100: ['1:100', 100],
  tt: ['1:120 (TT)', 120],
  s144: ['1:144', 144],
  n: ['1:160 (N scale)', 160],
  z: ['1:220 (Z scale)', 220],
  s350: ['1:350', 350],
  s700: ['1:700', 700],
} as const satisfies Record<string, readonly [string, number]>;
type Scale = keyof typeof SCALES | 'custom';

const u = unitSystem('imperial', { imperial: 'ft, in', metric: 'm, mm' });
const REAL = { imperial: 'ft', metric: 'm' };
const MODEL = { imperial: 'in', metric: 'mm' };
const options = choices(SCALES, 'Custom scale');
const custom = (label: string, on: string) =>
  f.optional(
    f.number({
      label,
      unit: 'to 1',
      min: 0.01,
      max: 100000,
      when: { [on]: 'custom' },
      help: 'Enter 50 for 1:50. Values below 1 enlarge.',
    }),
  );
const ratio = (s: Scale, c: number | null, field: string) =>
  s === 'custom' ? need(c, field, 'custom scale') : SCALES[s][1];

export default defineFormula({
  title: 'Scale model conversion',
  summary:
    'Converts real dimensions to model scale, model dimensions to full size, and models between scales.',
  about:
    'At 1:48 every length on the model is one forty-eighth of the real one. Converting between scales also gives the percentage to enter in a slicer or copier. Area changes with the square of that factor and volume with its cube, which helps when estimating material. Real sizes are in feet or metres and model sizes in inches or millimetres. Some railway scales vary by country: HO is 1:87 in Europe, and G covers several ratios, so enter a custom scale when yours differs.',
  tags: [
    'scale ratio',
    'model scale',
    'ho scale',
    'model railroad',
    'dollhouse',
    'miniature',
    'scale factor',
    '3d printing',
    'how big is this in 1:72 scale',
  ],
  equation:
    'model = real ÷ scale\nreal = model × scale\nnew model = old model × old scale ÷ new scale\narea factor = length factor²\nvolume factor = length factor³',
  sources: [
    {
      title: 'Rail transport modelling scales, Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Rail_transport_modelling_scales',
    },
  ],
  inputs: {
    units: u.input,
    mode: f.choice({
      label: 'Convert',
      default: 'toModel',
      options: {
        toModel: 'Real size to model',
        toReal: 'Model size to real',
        between: 'One scale to another',
      },
    }),
    real: u.maybe(
      'Real size',
      { imperial: ['ft', 0.001, 1000000], metric: ['m', 0.001, 300000] },
      { when: { mode: 'toModel' }, help: 'Use decimals, such as 5.5 for five and a half.' },
    ),
    model: u.maybe(
      'Model size',
      { imperial: ['in', 0.001, 100000], metric: ['mm', 0.01, 2500000] },
      { when: { mode: ['toReal', 'between'] } },
    ),
    scale: f.choice<Scale>({
      label: 'Scale',
      default: 'ho',
      options,
      help: 'The scale of the model you have or want.',
    }),
    customScale: custom('Custom scale', 'scale'),
    target: f.choice<Scale>({
      label: 'New scale',
      default: 's48',
      options,
      when: { mode: 'between' },
    }),
    customTarget: custom('Custom new scale', 'target'),
  },
  outputs: {
    modelSize: u.maybeOut('Model size', MODEL),
    realSize: u.out('Real size', REAL),
    resize: f.optional(
      f.percent({ label: 'Resize to', help: 'The scale setting for a slicer or copier.' }),
    ),
    areaFactor: f.optional(f.number({ label: 'Area factor', unit: '×' })),
    volumeFactor: f.optional(f.number({ label: 'Volume factor', unit: '×' })),
    perUnit: f.number({
      label: 'Model length per real foot',
      unit: 'in',
      follows: { units: { metric: { label: 'Model length per real metre', unit: 'mm' } } },
    }),
    compare: f.table({
      label: 'At other scales',
      columns: {
        scale: f.text({ label: 'Scale' }),
        size: u.out('Model size', MODEL),
      },
    }),
  },
  headline: { mode: { toReal: 'realSize' } },
  compute: (i) => {
    const per = i.units === 'imperial' ? 12 : 1000;
    const s = ratio(i.scale, i.customScale, 'customScale');
    const t = i.mode === 'between' ? ratio(i.target, i.customTarget, 'customTarget') : s;
    const real =
      i.mode === 'toModel'
        ? need(i.real, 'real', 'real size')
        : (need(i.model, 'model', 'model size') * s) / per;
    const k = i.mode === 'between' ? s / t : null;
    return {
      modelSize: i.mode === 'toReal' ? null : (real * per) / t,
      realSize: real,
      resize: k === null ? null : k * 100,
      areaFactor: k === null ? null : k * k,
      volumeFactor: k === null ? null : k * k * k,
      perUnit: per / t,
      compare: Object.values(SCALES).map(([scale, r]) => ({ scale, size: (real * per) / r })),
    };
  },
  examples: [
    {
      title: '50 ft boxcar in HO scale',
      inputs: { real: 50 },
      outputs: { modelSize: 6.888634, perUnit: 0.137773 },
      tolerance: 0.00001,
    },
    {
      title: '15 m aircraft at 1:72',
      inputs: { units: 'metric', real: 15, scale: 's72' },
      outputs: { modelSize: 208.333333, perUnit: 13.888889 },
      tolerance: 0.00001,
    },
    {
      title: 'Full size of an O scale part',
      inputs: { mode: 'toReal', model: 3.5, scale: 's48' },
      outputs: { realSize: 14 },
    },
    {
      title: 'Full size of an N scale doorway',
      inputs: { units: 'metric', mode: 'toReal', model: 12.5, scale: 'n' },
      outputs: { realSize: 2 },
    },
    {
      title: 'From 1:72 to 1:48',
      inputs: { units: 'metric', mode: 'between', model: 200, scale: 's72', target: 's48' },
      outputs: {
        modelSize: 300,
        realSize: 14.4,
        resize: 150,
        areaFactor: 2.25,
        volumeFactor: 3.375,
      },
    },
    {
      title: 'From HO to 1:100',
      inputs: { mode: 'between', model: 10, target: 's100' },
      outputs: { modelSize: 8.71, resize: 87.1 },
    },
    {
      title: 'Custom scales, 1:50 to 1:25',
      inputs: {
        units: 'metric',
        mode: 'between',
        model: 80,
        scale: 'custom',
        customScale: 50,
        target: 'custom',
        customTarget: 25,
      },
      outputs: { modelSize: 160, realSize: 4, resize: 200 },
    },
  ],
  refusals: [
    { inputs: {}, message: 'real size' },
    { inputs: { real: 10, scale: 'custom' }, message: 'custom scale' },
  ],
});
