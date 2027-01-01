import { check, defineFormula, f, sum } from 'formulast';
import { openstax } from '../_shared/common';

export default defineFormula({
  title: 'Quadrat sampling',
  summary:
    'Turns counts from sample quadrats into density, frequency, cover, and an estimate for the whole site.',
  about:
    'For each species, add up what you found across all quadrats, including empty ones in the quadrat total. Density is individuals per unit area. Frequency is the share of quadrats holding the species. Abundance is the average count in just those quadrats. Cover is the average share of ground the species shades. The importance value adds relative density, relative frequency, and relative cover, out of 300, or out of 200 when cover is left out. Scaling up to a whole site assumes quadrats were placed at random.',
  tags: [
    'quadrat',
    'quadrat sampling',
    'population density',
    'percent cover',
    'frequency',
    'importance value index',
    'ecology',
    'field survey',
  ],
  equation:
    'density = count ÷ (quadrats × quadrat area)\nfrequency = quadrats present ÷ quadrats\nabundance = count ÷ quadrats present\nrelative value = value ÷ sum over species × 100\nimportance value = Σ relative values',
  sources: [
    openstax('45.1 Population Demography', '45-1-population-demography'),
    {
      title:
        'Curtis, J. T. and McIntosh, R. P. (1951). An upland forest continuum in the prairie-forest border region of Wisconsin. Ecology 32:476–496',
    },
  ],
  inputs: {
    quadrats: f.integer({ label: 'Quadrats sampled', min: 1, max: 100000 }),
    area: f.number({
      label: 'Area of one quadrat',
      unit: 'm²',
      min: 0.0001,
      max: 1000000,
      default: 1,
    }),
    species: f.table({
      label: 'Species',
      min: 1,
      max: 100,
      columns: {
        name: f.text({ label: 'Species', maxLength: 60 }),
        count: f.integer({ label: 'Total count', min: 1, max: 1e8 }),
        present: f.integer({ label: 'Quadrats present', min: 1, max: 100000 }),
        cover: f.percent({
          label: 'Mean cover',
          min: 0,
          max: 100,
          default: 0,
          help: 'Averaged over all quadrats, empty ones included.',
        }),
      },
    }),
    site: f.optional(
      f.number({ label: 'Area of the whole site', unit: 'm²', min: 0.0001, max: 1e10 }),
    ),
  },
  outputs: {
    density: f.number({ label: 'Total density', unit: 'per m²', decimals: 2 }),
    estimate: f.optional(f.number({ label: 'Estimated individuals on the site', decimals: 0 })),
    top: f.text({ label: 'Most important species' }),
    total: f.integer({ label: 'Individuals counted' }),
    sampled: f.number({ label: 'Area sampled', unit: 'm²', decimals: 2 }),
    cover: f.optional(f.percent({ label: 'Combined cover', decimals: 1 })),
    table: f.table({
      label: 'By species',
      columns: {
        species: f.text({ label: 'Species' }),
        density: f.number({ label: 'Density', unit: 'per m²', decimals: 2 }),
        frequency: f.percent({ label: 'Frequency', decimals: 1 }),
        abundance: f.number({ label: 'Abundance', decimals: 2 }),
        cover: f.percent({ label: 'Cover', decimals: 1 }),
        relDensity: f.percent({ label: 'Rel. density', decimals: 1 }),
        relFrequency: f.percent({ label: 'Rel. frequency', decimals: 1 }),
        relCover: f.percent({ label: 'Rel. cover', decimals: 1 }),
        importance: f.number({ label: 'Importance', decimals: 1 }),
      },
    }),
  },
  compute: ({ quadrats, area, species, site }) => {
    const sampled = quadrats * area;
    const total = sum(species.map((s) => s.count));
    const present = sum(species.map((s) => s.present));
    const cover = sum(species.map((s) => s.cover));
    const table = species
      .map((s, i) => {
        const name = s.name.trim() || `Species ${i + 1}`;
        check(
          s.present <= quadrats,
          `${name} can’t be present in more quadrats than were sampled.`,
          'species',
        );
        check(
          s.present <= s.count,
          `${name} needs a total count at least equal to the quadrats it was found in.`,
          'species',
        );
        const relDensity = (100 * s.count) / total;
        const relFrequency = (100 * s.present) / present;
        const relCover = cover > 0 ? (100 * s.cover) / cover : 0;
        return {
          species: name,
          density: s.count / sampled,
          frequency: (100 * s.present) / quadrats,
          abundance: s.count / s.present,
          cover: s.cover,
          relDensity,
          relFrequency,
          relCover,
          importance: relDensity + relFrequency + relCover,
        };
      })
      .sort((a, b) => b.importance - a.importance);
    const density = total / sampled;
    return {
      density,
      estimate: site === null ? null : density * site,
      top: table[0].species,
      total,
      sampled,
      cover: cover > 0 ? cover : null,
      table,
    };
  },
  examples: [
    {
      title: 'Meadow wildflowers',
      inputs: {
        quadrats: 10,
        site: 2000,
        species: [
          { name: 'Daisy', count: 48, present: 8, cover: 6 },
          { name: 'Clover', count: 120, present: 9, cover: 18 },
          { name: 'Buttercup', count: 22, present: 5, cover: 4 },
          { name: 'Dandelion', count: 15, present: 6, cover: 5 },
        ],
      },
      outputs: {
        density: 20.5,
        sampled: 10,
        total: 205,
        cover: 33,
        top: 'Clover',
        table: [
          {
            species: 'Clover',
            density: 12,
            frequency: 90,
            abundance: 13.33333333,
            cover: 18,
            relDensity: 58.53658537,
            relFrequency: 32.14285714,
            relCover: 54.54545455,
            importance: 145.2248971,
          },
          {
            species: 'Daisy',
            density: 4.8,
            frequency: 80,
            abundance: 6,
            cover: 6,
            relDensity: 23.41463415,
            relFrequency: 28.57142857,
            relCover: 18.18181818,
            importance: 70.1678809,
          },
          {
            species: 'Dandelion',
            density: 1.5,
            frequency: 60,
            abundance: 2.5,
            cover: 5,
            relDensity: 7.317073171,
            relFrequency: 21.42857143,
            relCover: 15.15151515,
            importance: 43.89715975,
          },
          {
            species: 'Buttercup',
            density: 2.2,
            frequency: 50,
            abundance: 4.4,
            cover: 4,
            relDensity: 10.73170732,
            relFrequency: 17.85714286,
            relCover: 12.12121212,
            importance: 40.7100623,
          },
        ],
        estimate: 41000,
      },
    },
    {
      title: 'One species in quarter-meter frames',
      inputs: {
        quadrats: 20,
        area: 0.25,
        site: 500,
        species: [{ name: 'Limpets', count: 60, present: 15 }],
      },
      outputs: {
        density: 12,
        estimate: 6000,
        sampled: 5,
        table: [{ frequency: 75, abundance: 4, importance: 200 }],
      },
    },
  ],
  refusals: [
    {
      inputs: { quadrats: 5, species: [{ name: 'Moss', count: 10, present: 6 }] },
      message: 'more quadrats',
    },
  ],
});
