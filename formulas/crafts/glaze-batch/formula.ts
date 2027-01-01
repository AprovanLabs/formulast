import { check, defineFormula, f, sum } from 'formulast';

const g = (label: string, help?: string) => f.number({ label, unit: 'g', help });

export default defineFormula({
  title: 'Glaze batch',
  summary: 'Scales a percentage glaze recipe to the grams of each material for a batch.',
  about:
    'Enter the recipe as written and mark colorants, opacifiers, and binders listed below the base as additions. Every line is multiplied by the same factor, so additions keep their proportion to the base even when the base does not add up to 100. Size the batch by the base alone, as most recipes assume, or by the total dry weight. The running total lets you weigh everything into one container on the scale. Water needs vary widely between glazes, so start low and add more until the consistency suits you.',
  tags: [
    'glaze recipe',
    'batch recipe',
    'pottery',
    'ceramics',
    'glaze mixing',
    'colorants',
    'kiln',
    'how to scale a glaze recipe',
  ],
  equation:
    'factor = batch weight ÷ sum of base parts (or of all parts)\nweight of each material = parts × factor\nwater = total dry weight × water share',
  sources: [
    {
      title:
        'Jesse Wiseman Hull, Reading, Calculating, & Measuring a Glaze Recipe (Glazy Ceramics Wiki)',
      url: 'https://wiki.glazy.org/t/reading-calculating-measuring-a-glaze-recipe/626.html',
    },
    {
      title: 'Jesse Wiseman Hull, Adding Water & Suspenders/Binders to a Ceramic Glaze (archived)',
      url: 'https://web.archive.org/web/20110224151058/http://jessehull.com/2008/01/28/adding-water-suspendersbinders-to-a-glaze/',
    },
  ],
  caution:
    'Dry glaze materials can contain silica and toxic metal oxides. Avoid raising dust, wear a suitable respirator, and read each material’s safety data sheet.',
  inputs: {
    recipe: f.table({
      label: 'Recipe',
      min: 1,
      max: 40,
      columns: {
        material: f.text({ label: 'Material', maxLength: 60 }),
        parts: f.number({ label: 'Parts or %', min: 0.01, max: 100000 }),
        addition: f.boolean({ label: 'Addition', default: false }),
      },
    }),
    batch: f.number({ label: 'Batch weight', unit: 'g', min: 10, max: 1000000 }),
    basis: f.choice({
      label: 'Batch weight counts',
      default: 'base',
      options: { base: 'Base glaze only', total: 'Base and additions together' },
    }),
    waterShare: f.optional(
      f.percent({
        label: 'Water',
        min: 10,
        max: 300,
        help: 'Optional. Water as a share of the total dry weight.',
      }),
    ),
  },
  outputs: {
    total: g('Total dry weight'),
    base: g('Base glaze'),
    additions: f.optional(g('Additions')),
    factor: f.number({ label: 'Multiplier', unit: 'g per part' }),
    water: f.optional(
      f.number({ label: 'Water to add', unit: 'mL', help: '1 mL of water weighs 1 g.' }),
    ),
    wet: f.optional(g('Wet batch weight')),
    baseParts: f.number({
      label: 'Sum of base parts',
      help: 'Usually 100 in a percentage recipe.',
    }),
    sheet: f.table({
      label: 'Weighing sheet',
      columns: {
        material: f.text({ label: 'Material' }),
        share: f.percent({ label: '% of base' }),
        weight: g('Weight'),
        running: g('Running total'),
      },
    }),
  },
  compute: (i) => {
    const baseParts = sum(i.recipe.filter((r) => !r.addition).map((r) => r.parts));
    check(baseParts > 0, 'Mark at least one material as part of the base glaze.', 'recipe');
    const allParts = sum(i.recipe.map((r) => r.parts));
    const factor = i.batch / (i.basis === 'base' ? baseParts : allParts);
    const total = allParts * factor;
    const base = baseParts * factor;
    const water = i.waterShare === null ? null : (total * i.waterShare) / 100;
    let running = 0;
    const sheet = i.recipe.map((r, n) => {
      const weight = r.parts * factor;
      running += weight;
      return {
        material: `${r.material.trim() || `Material ${n + 1}`}${r.addition ? ' (addition)' : ''}`,
        share: (r.parts / baseParts) * 100,
        weight,
        running,
      };
    });
    return {
      total,
      base,
      additions: allParts > baseParts ? total - base : null,
      factor,
      water,
      wet: water === null ? null : total + water,
      baseParts,
      sheet,
    };
  },
  examples: [
    {
      title: '750 g base with colorants (Hull example)',
      inputs: {
        recipe: [
          { material: 'Frit 3110', parts: 51 },
          { material: 'Calcined zinc oxide', parts: 23 },
          { material: 'Silica', parts: 22 },
          { material: 'Grolleg kaolin', parts: 2.5 },
          { material: 'Alumina hydrate', parts: 1.5 },
          { material: 'Cobalt oxide', parts: 3, addition: true },
          { material: 'Manganese dioxide', parts: 3, addition: true },
          { material: 'Red iron oxide', parts: 3, addition: true },
          { material: 'Bentonite', parts: 1, addition: true },
        ],
        batch: 750,
        waterShare: 50,
      },
      outputs: {
        total: 825,
        base: 750,
        additions: 75,
        factor: 7.5,
        water: 412.5,
        sheet: [
          { weight: 382.5 },
          { weight: 172.5 },
          { weight: 165 },
          { weight: 18.75 },
          { weight: 11.25, running: 750 },
          { weight: 22.5 },
          { weight: 22.5 },
          { weight: 22.5 },
          { weight: 7.5, running: 825 },
        ],
      },
    },
    {
      title: '600 g crystalline base (Hull example)',
      inputs: {
        recipe: [
          { material: 'Frit 3110', parts: 50 },
          { material: 'Zinc oxide', parts: 25 },
          { material: 'Silica', parts: 25 },
        ],
        batch: 600,
      },
      outputs: {
        total: 600,
        additions: null,
        sheet: [{ weight: 300 }, { weight: 150, running: 450 }, { weight: 150 }],
      },
    },
    {
      title: '2.6 kg total including iron oxide',
      inputs: {
        recipe: [
          { material: 'Feldspar', parts: 40 },
          { material: 'Silica', parts: 30 },
          { material: 'Whiting', parts: 20 },
          { material: 'Kaolin', parts: 10 },
          { material: 'Red iron oxide', parts: 4, addition: true },
        ],
        batch: 2600,
        basis: 'total',
        waterShare: 90,
      },
      outputs: {
        total: 2600,
        base: 2500,
        additions: 100,
        factor: 25,
        water: 2340,
        wet: 4940,
      },
    },
    {
      title: 'Recipe in parts that sum to 8',
      inputs: {
        recipe: [
          { material: 'Feldspar', parts: 4 },
          { material: 'Silica', parts: 2 },
          { material: 'Whiting', parts: 1 },
          { material: 'Ball clay', parts: 1 },
        ],
        batch: 200,
      },
      outputs: {
        baseParts: 8,
        factor: 25,
        sheet: [{ share: 50, weight: 100 }, { share: 25 }, { share: 12.5 }, { weight: 25 }],
      },
    },
  ],
  refusals: [
    {
      inputs: { recipe: [{ material: 'Rutile', parts: 4, addition: true }], batch: 100 },
      message: 'base glaze',
    },
  ],
});
