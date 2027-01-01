import { defineFormula, f } from 'formulast';
import { M, must, unitsInput, up } from '../_shared/measures';

const TARGETS = { general: 4.875, smoke: 7.5 };

export default defineFormula({
  title: 'Air purifier size',
  summary:
    'Finds the clean air delivery rate (CADR) an air purifier needs for a room, or the room one covers.',
  about:
    'CADR is the volume of particle-free air a purifier delivers. The general target follows the US EPA sizing chart, 65 cfm per 100 ft² under an 8 ft ceiling, which is about 4.9 air changes an hour and matches the AHAM two-thirds rule. For wildfire smoke, AHAM advises a CADR in cfm equal to the floor area in ft², or 7.5 air changes. Both scale with ceiling height. Use the smoke CADR on the label. CADR is measured at top speed, so a quieter setting cleans less air, and it says nothing about gases or odors.',
  tags: [
    'air purifier',
    'cadr',
    'air cleaner',
    'hepa',
    'wildfire smoke',
    'air changes',
    'indoor air quality',
    'what size air purifier',
  ],
  equation:
    'CADR = floor area × ceiling height × air changes per hour\nair changes = CADR ÷ room volume\narea covered = CADR ÷ (ceiling height × air changes)',
  sources: [
    {
      title: 'US EPA, Guide to Air Cleaners in the Home',
      url: 'https://www.epa.gov/sites/default/files/2018-07/documents/guide_to_air_cleaners_in_the_home_2nd_edition.pdf',
    },
    {
      title: 'AHAM, air filtration standards',
      url: 'https://ahamverifide.org/ahams-air-filtration-standards/',
    },
  ],
  inputs: {
    units: unitsInput('m², m³/h', 'ft², cfm'),
    mode: f.choice({
      label: 'Find',
      default: 'size',
      options: { size: 'Purifier for a room', cover: 'Coverage of a purifier' },
    }),
    area: M.area.opt('Floor area', 1, 10000, {
      when: { mode: 'size' },
      help: 'Include adjoining spaces without doors.',
    }),
    cadr: M.air.opt('Purifier CADR', 5, 50000, { when: { mode: 'cover' } }),
    height: M.m.def('Ceiling height', 2.5, 8, 1.5, 20, { us: [5, 60] }),
    goal: f.choice({
      label: 'Target',
      default: 'general',
      options: {
        general: 'General use (4.9 per hour)',
        smoke: 'Wildfire smoke (7.5 per hour)',
        custom: 'Custom',
      },
    }),
    ach: f.number({
      label: 'Air changes per hour',
      unit: '1/h',
      min: 0.5,
      max: 60,
      default: 5,
      when: { goal: 'custom' },
    }),
    each: M.air.opt('CADR of each unit', 5, 50000, {
      when: { mode: 'size' },
      help: 'Optional. Counts how many of this model the room needs.',
    }),
  },
  outputs: {
    needed: M.air.outOpt('CADR needed', 0),
    covered: M.area.outOpt('Floor area covered', 0),
    rate: f.number({ label: 'Target air changes per hour', unit: '1/h', decimals: 2 }),
    minutes: f.number({ label: 'Minutes per air change', unit: 'min', decimals: 1 }),
    volume: M.vol3.out('Room volume', 1, { decimals: 0 }),
    count: f.optional(f.integer({ label: 'Units needed' })),
    actual: f.optional(
      f.number({ label: 'Air changes with those units', unit: '1/h', decimals: 1 }),
    ),
  },
  compute: (i) => {
    const u = i.units;
    const ach = i.goal === 'custom' ? i.ach : TARGETS[i.goal];
    const h = M.m.si(i.height, u);
    const base = { rate: ach, minutes: 60 / ach };
    if (i.mode === 'cover') {
      const vol = M.air.si(must(i.cadr, 'cadr', 'purifier CADR'), u) / ach;
      return {
        ...base,
        needed: null,
        covered: M.area.show(vol / h, u),
        volume: M.vol3.show(vol, u),
        count: null,
        actual: null,
      };
    }
    const vol = M.area.si(must(i.area, 'area', 'floor area'), u) * h;
    const each = i.each === null ? null : M.air.si(i.each, u);
    const n = each === null ? null : up((vol * ach) / each);
    return {
      ...base,
      needed: M.air.show(vol * ach, u),
      covered: null,
      volume: M.vol3.show(vol, u),
      count: n,
      actual: n === null || each === null ? null : (n * each) / vol,
    };
  },
  examples: [
    {
      title: '25 m² room',
      inputs: { area: 25, each: 200 },
      outputs: { needed: 304.6875, count: 2, actual: 6.4, volume: 62.5 },
    },
    {
      title: '300 ft² room, EPA chart',
      inputs: { units: 'imperial', area: 300 },
      outputs: { needed: 195, minutes: 12.3077 },
      tolerance: 0.0001,
    },
    {
      title: 'Coverage of a 240 cfm unit in smoke',
      inputs: { units: 'imperial', mode: 'cover', cadr: 240, goal: 'smoke' },
      outputs: { covered: 240, volume: 1920 },
    },
  ],
  refusals: [{ inputs: { mode: 'cover' }, message: 'CADR' }],
});
