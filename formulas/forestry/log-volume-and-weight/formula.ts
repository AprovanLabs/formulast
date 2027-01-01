import { defineFormula, f } from 'formulast';
import { measure, names, need, result, section, units } from '../_shared/common';
import data from './species.json';

/** Name, green lb/ft³ and kg/m³, oven-dry lb/ft³ and kg/m³. */
const SPECIES = data as unknown as Record<
  keyof typeof data,
  [string, number, number, number, number]
>;

export default defineFormula({
  title: 'Log volume and weight',
  summary: 'Estimates the cubic volume of a log and how much it weighs fresh cut, by species.',
  about:
    'Smalian’s formula averages the areas of the two ends, which suits stacked logs whose middle is out of reach. It runs high on butt logs with a flared base. Huber’s formula uses one diameter at mid-length and is usually closer. Measure inside the bark for wood alone. Green weights are averages for freshly cut wood and shift with season, site, and the share of sapwood, so a single log can differ noticeably. Oven-dry weight is the wood without any water. Choose your own density for a species that isn’t listed.',
  tags: [
    'log weight',
    'log volume',
    'how much does a log weigh',
    'smalian',
    'huber',
    'green wood weight',
    'cubic feet',
    'timber',
  ],
  caution:
    'Actual weight varies from log to log. Leave a wide margin when choosing lifting gear, trailers, or supports.',
  equation:
    'Smalian: V = L × (A₁ + A₂) ÷ 2\nHuber: V = L × A at mid-length\nA = π/4 × D²\nweight = V × density',
  sources: [
    {
      title:
        'Miles, P. D. and Smith, W. B. (2009). Specific gravity and other properties of wood and bark for 156 tree species. USDA Forest Service RN-NRS-38',
      url: 'https://www.nrs.fs.usda.gov/pubs/rn/rn_nrs38.pdf',
    },
    { title: 'Avery, T. E. and Burkhart, H. E. Forest Measurements. McGraw-Hill' },
  ],
  inputs: {
    units: units(),
    species: f.choice({
      label: 'Species',
      default: 'northernRedOak',
      options: { ...names(SPECIES), custom: 'Other (enter density)' },
    }),
    customDensity: f.optional(
      measure(
        'lb/ft³',
        'kg/m³',
        { label: 'Wood density', min: 10, max: 100, when: { species: 'custom' } },
        { min: 150, max: 1600 },
      ),
    ),
    method: f.choice({
      label: 'Method',
      default: 'smalian',
      options: { smalian: 'Both ends (Smalian)', huber: 'Middle (Huber)' },
    }),
    large: f.optional(
      measure('in', 'cm', {
        label: 'Large-end diameter',
        min: 1,
        max: 300,
        when: { method: 'smalian' },
      }),
    ),
    small: f.optional(
      measure('in', 'cm', {
        label: 'Small-end diameter',
        min: 1,
        max: 300,
        when: { method: 'smalian' },
      }),
    ),
    middle: f.optional(
      measure('in', 'cm', {
        label: 'Diameter at mid-length',
        min: 1,
        max: 300,
        when: { method: 'huber' },
      }),
    ),
    length: measure('ft', 'm', { label: 'Length', min: 0.5, max: 300 }),
    count: f.integer({ label: 'Number of logs', min: 1, max: 10000, default: 1 }),
  },
  outputs: {
    weight: result('Green weight', 'lb', 'kg', 0),
    volume: result('Volume', 'ft³', 'm³', 1, { decimals: 3 }),
    tons: result('Green weight in tons', 'tons', 't', 2, { label: 'Green weight in tonnes' }),
    dry: f.optional(result('Oven-dry weight', 'lb', 'kg', 0)),
    density: result('Density used', 'lb/ft³', 'kg/m³', 0),
  },
  compute: (i) => {
    const us = i.units === 'us';
    const area =
      i.method === 'huber'
        ? section(need(i.middle, 'the diameter at mid-length', 'middle'), us)
        : (section(need(i.large, 'the large-end diameter', 'large'), us) +
            section(need(i.small, 'the small-end diameter', 'small'), us)) /
          2;
    const volume = area * i.length * i.count;
    const s = i.species === 'custom' ? undefined : SPECIES[i.species];
    const density = s ? s[us ? 1 : 2] : need(i.customDensity, 'the wood density', 'customDensity');
    const weight = volume * density;
    return {
      weight,
      volume,
      tons: weight / (us ? 2000 : 1000),
      dry: s ? volume * s[us ? 3 : 4] : null,
      density,
    };
  },
  examples: [
    {
      title: 'Red oak sawlog',
      inputs: { large: 20, small: 18, length: 12 },
      outputs: {
        weight: 1516.342054,
        volume: 23.6928446,
        tons: 0.7581710271,
        density: 64,
        dry: 826.8802764,
      },
    },
    {
      title: 'Douglas-fir by mid-length',
      inputs: { species: 'douglasFir', method: 'huber', middle: 24, length: 16, count: 5 },
      outputs: {
        weight: 9550.441667,
        volume: 251.3274123,
        tons: 4.775220833,
        density: 38,
        dry: 7062.300285,
      },
    },
    {
      title: 'White oak in metric units',
      inputs: { units: 'metric', species: 'whiteOak', large: 50, small: 44, length: 4 },
      outputs: {
        weight: 703.0764978,
        volume: 0.6968052506,
        tons: 0.7030764978,
        density: 1009,
        dry: 418.0831503,
      },
    },
    {
      title: 'Custom density',
      inputs: { species: 'custom', customDensity: 50, method: 'huber', middle: 12, length: 10 },
      outputs: { weight: 392.6990817, volume: 7.853981634, tons: 0.1963495408, density: 50 },
    },
  ],
});
