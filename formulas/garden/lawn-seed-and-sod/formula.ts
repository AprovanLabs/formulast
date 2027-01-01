import { check, defineFormula, f, plural } from 'formulast';
import {
  ceilCount,
  inUs,
  KG_PER_LB,
  M2_PER_FT2,
  span,
  unitsChoice,
} from '../_shared/garden-expansion';

// Pounds of seed per 1,000 ft² for a new lawn.
const GRASS = {
  tallFescue: { name: 'Tall fescue', rate: [6, 8] },
  bluegrass: { name: 'Kentucky bluegrass', rate: [2, 3] },
  ryegrass: { name: 'Perennial ryegrass', rate: [3, 5] },
  fineFescue: { name: 'Fine fescue', rate: [3, 5] },
  bermuda: { name: 'Bermudagrass, hulled seed', rate: [1, 2] },
  bermudaUnhulled: { name: 'Bermudagrass, unhulled seed', rate: [5, 10] },
  zoysia: { name: 'Zoysiagrass', rate: [1, 2] },
  centipede: { name: 'Centipedegrass', rate: [0.25, 0.5] },
  bahia: { name: 'Bahiagrass', rate: [5, 10] },
  buffalo: { name: 'Buffalograss', rate: [1, 3] },
};
type Grass = keyof typeof GRASS;
const options = {
  ...(Object.fromEntries(Object.entries(GRASS).map(([k, g]) => [k, g.name])) as Record<
    Grass,
    string
  >),
  custom: 'Rate from the seed bag',
};

/** g/m² for each lb per 1,000 ft². */
const G_M2 = (KG_PER_LB * 1000) / (1000 * M2_PER_FT2);

const seedOnly = { method: 'seed' };
const listed = { method: 'seed', grass: Object.keys(GRASS) as Grass[] };
const sodOnly = { method: 'sod' };
const mass = inUs('lb');
const rate = inUs('lb/1,000 ft²');
const area = inUs('ft²');

export default defineFormula({
  title: 'Lawn seed and sod',
  summary: 'Works out how much grass seed, or how many rolls and pallets of sod, a lawn needs.',
  about:
    'Seeding rates come from US university extension guides and vary widely because seed size does. The main figure uses the middle of the recommended range, and overseeding an existing lawn uses half the rate for bare soil. Extension rates are often given as pure live seed, so you can raise the amount for the purity and germination on the label. For blends and coated seed, enter the rate printed on the bag. St. Augustinegrass is planted as sod or plugs. For sod, about 5% extra covers trimming; allow more for curves. Roll and pallet sizes differ between growers, so check yours. A full pallet can weigh close to a ton.',
  tags: [
    'grass seed',
    'sod',
    'turf',
    'lawn',
    'overseeding',
    'seeding rate',
    'sod pallets',
    'how much grass seed do i need',
    'how much sod do i need',
  ],
  equation:
    'seed = lawn area × seeding rate ÷ (purity × germination)\noverseeding rate = ½ × new lawn rate\n1 lb per 1,000 ft² = 4.88 g/m²\nsod to order = lawn area × (1 + extra)\nrolls = ceil(sod to order ÷ area per roll)\npallets = ceil(rolls ÷ rolls per pallet)',
  sources: [
    {
      title: 'Virginia Cooperative Extension, Turfgrass (SPES-299-C), Table 1',
      url: 'https://www.pubs.ext.vt.edu/content/dam/pubs_ext_vt_edu/424/424-100/spes-299-C.pdf',
    },
    {
      title: 'UF/IFAS Extension, Establishing Your Florida Lawn (ENH-03)',
      url: 'https://doi.org/10.32473/edis-lh013-2025',
    },
    {
      title: 'University of Missouri Extension, Managing Lawns and Turfgrass (MG10)',
      url: 'https://extension.missouri.edu/media/wysiwyg/Extensiondata/Pub/pdf/mastergardener/mg0010.pdf',
    },
    {
      title: 'K-State Research and Extension, Lawn Seeding in the Fall',
      url: 'https://www.johnson.k-state.edu/programs/lawn-garden/agent-articles-fact-sheets-and-more/agent-articles/lawns/seeding-fall-lawn.html',
    },
    {
      title: 'Mississippi State University Extension, Sod Installation and Maintenance',
      url: 'https://extension.msstate.edu/publications/sod-installation-and-maintenance',
    },
    {
      title: 'Inch Calculator, Sod Calculator (typical roll size)',
      url: 'https://www.inchcalculator.com/sod-calculator/',
    },
  ],
  inputs: {
    method: f.choice({
      label: 'Plant with',
      options: { seed: 'Grass seed', sod: 'Sod' },
      default: 'seed',
    }),
    units: unitsChoice('m², kg', 'ft², lb'),
    lawn: f.number({
      label: 'Lawn area',
      unit: 'm²',
      min: 5,
      max: 100000,
      step: 10,
      follows: inUs('ft²', { min: 50, max: 1000000, step: 100 }),
    }),
    grass: f.choice({ label: 'Grass type', options, default: 'tallFescue', when: seedOnly }),
    project: f.choice({
      label: 'Project',
      options: { fresh: 'New lawn on bare soil', overseed: 'Overseeding an existing lawn' },
      default: 'fresh',
      when: listed,
    }),
    bagRate: f.optional(
      f.number({
        label: 'Seeding rate on the bag',
        help: 'Used as given, for a new lawn or overseeding.',
        unit: 'g/m²',
        min: 0.5,
        max: 200,
        when: { method: 'seed', grass: 'custom' },
        follows: inUs('lb/1,000 ft²', { min: 0.1, max: 40, step: 0.5 }),
      }),
    ),
    bagSize: f.optional(
      f.number({
        label: 'Bag size',
        unit: 'kg',
        min: 0.1,
        max: 100,
        when: seedOnly,
        follows: inUs('lb', { min: 0.25, max: 200 }),
      }),
    ),
    bagPrice: f.optional(
      f.money({
        label: 'Price per bag',
        help: 'Needs a bag size.',
        min: 0,
        max: 5000,
        when: seedOnly,
      }),
    ),
    purity: f.percent({
      label: 'Purity on the seed label',
      help: 'Leave at 100% to apply the rate to the seed as sold.',
      min: 10,
      max: 100,
      default: 100,
      advanced: true,
      when: listed,
    }),
    germination: f.percent({
      label: 'Germination on the seed label',
      help: 'Leave at 100% to apply the rate to the seed as sold.',
      min: 10,
      max: 100,
      default: 100,
      advanced: true,
      when: listed,
    }),
    rollSize: f.number({
      label: 'Area per roll or piece',
      unit: 'm²',
      min: 0.1,
      max: 100,
      step: 0.1,
      default: 1,
      when: sodOnly,
      follows: inUs('ft²', { min: 1, max: 1000, step: 1, default: 10 }),
    }),
    perPallet: f.integer({
      label: 'Rolls or pieces per pallet',
      min: 1,
      max: 1000,
      default: 50,
      when: sodOnly,
      follows: { units: { us: { default: 45 } } },
    }),
    extra: f.percent({
      label: 'Extra for trimming',
      min: 0,
      max: 50,
      default: 5,
      when: sodOnly,
    }),
    sodPrice: f.optional(
      f.money({
        label: 'Price per m²',
        min: 0,
        max: 1000,
        step: 0.5,
        when: sodOnly,
        follows: { units: { us: { label: 'Price per ft²', max: 100, step: 0.05 } } },
      }),
    ),
  },
  outputs: {
    seed: f.optional(
      f.number({
        label: 'Seed needed',
        help: 'At the middle of the recommended range, or at the rate from the bag.',
        unit: 'kg',
        decimals: 2,
        follows: mass,
      }),
    ),
    seedRange: f.optional(f.text({ label: 'Seed across the recommended range' })),
    seedRate: f.optional(
      f.number({ label: 'Seeding rate used', unit: 'g/m²', decimals: 2, follows: rate }),
    ),
    bags: f.optional(f.integer({ label: 'Bags to buy' })),
    rolls: f.optional(f.integer({ label: 'Rolls or pieces needed' })),
    pallets: f.optional(f.integer({ label: 'Pallets, if sold whole' })),
    split: f.optional(f.text({ label: 'Or full pallets plus loose rolls' })),
    sodArea: f.optional(
      f.number({ label: 'Sod needed, with extra', unit: 'm²', decimals: 1, follows: area }),
    ),
    bought: f.optional(
      f.number({ label: 'Area covered by those rolls', unit: 'm²', decimals: 1, follows: area }),
    ),
    cost: f.optional(
      f.money({
        label: 'Cost',
        follows: {
          method: {
            seed: { label: 'Cost of bags' },
            sod: { label: 'Cost of the rolls needed' },
          },
        },
      }),
    ),
  },
  headline: { method: { seed: 'seed', sod: 'rolls' } },
  compute: (i) => {
    const us = i.units === 'us';
    const none = {
      seed: null,
      seedRange: null,
      seedRate: null,
      bags: null,
      rolls: null,
      pallets: null,
      split: null,
      sodArea: null,
      bought: null,
      cost: null,
    };
    if (i.method === 'sod') {
      const sodArea = i.lawn * (1 + i.extra / 100);
      const rolls = ceilCount(sodArea / i.rollSize);
      const full = Math.floor(rolls / i.perPallet);
      const loose = rolls - full * i.perPallet;
      const parts = [full ? plural(full, 'pallet') : '', loose ? plural(loose, 'roll') : ''].filter(
        Boolean,
      );
      const bought = rolls * i.rollSize;
      return {
        ...none,
        rolls,
        pallets: full + (loose ? 1 : 0),
        split: parts.join(' + '),
        sodArea,
        bought,
        cost: i.sodPrice === null ? null : bought * i.sodPrice,
      };
    }
    // Both g/m² to kg and lb per 1,000 ft² to lb divide by 1,000.
    const amount = (r: number) => (i.lawn * r) / 1000;
    let lo: number;
    let hi: number;
    if (i.grass === 'custom') {
      check(i.bagRate !== null, 'Enter the seeding rate printed on the bag.', 'bagRate');
      lo = hi = i.bagRate;
    } else {
      const live = (i.purity / 100) * (i.germination / 100);
      const k = ((i.project === 'overseed' ? 0.5 : 1) * (us ? 1 : G_M2)) / live;
      [lo, hi] = GRASS[i.grass].rate.map((r) => r * k);
    }
    const seedRate = (lo + hi) / 2;
    const seed = amount(seedRate);
    const bags = i.bagSize === null ? null : ceilCount(seed / i.bagSize);
    return {
      ...none,
      seed,
      seedRange: i.grass === 'custom' ? null : span(amount(lo), amount(hi), us ? 'lb' : 'kg', 2),
      seedRate,
      bags,
      cost: bags !== null && i.bagPrice !== null ? bags * i.bagPrice : null,
    };
  },
  examples: [
    {
      title: 'New 200 m² tall fescue lawn',
      inputs: { lawn: 200, bagSize: 5, bagPrice: 60 },
      outputs: {
        seedRate: 34.177,
        seed: 6.8354,
        seedRange: '5.86–7.81 kg',
        bags: 2,
        cost: 120,
      },
      tolerance: 0.001,
    },
    {
      title: 'Overseeding 5,000 ft² of fescue',
      inputs: { units: 'us', lawn: 5000, project: 'overseed' },
      outputs: { seedRate: 3.5, seed: 17.5, seedRange: '15–20 lb' },
    },
    {
      title: 'Sod for 1,000 ft²',
      inputs: { method: 'sod', units: 'us', lawn: 1000, sodPrice: 0.6 },
      outputs: {
        sodArea: 1050,
        rolls: 105,
        pallets: 3,
        split: '2 pallets + 15 rolls',
        bought: 1050,
        cost: 630,
      },
    },
    {
      title: 'Seed blend at the bag’s rate',
      inputs: { lawn: 150, grass: 'custom', bagRate: 35, bagSize: 10 },
      outputs: { seed: 5.25, seedRange: null, bags: 1 },
    },
  ],
  refusals: [{ inputs: { lawn: 100, grass: 'custom' }, message: 'seeding rate' }],
});
