import { check, defineFormula, f, formatNumber, round } from 'formulast';
import { CM_PER_IN, inUs, unitsChoice } from '../_shared/garden-expansion';

// MidWest iCrate single door: nominal size, then listed length, width, height in inches.
const CRATES = [
  [18, 17.68, 11.7, 14.22],
  [22, 22.5, 14, 16],
  [24, 23.6, 16.7, 19.1],
  [30, 29.7, 18.6, 21],
  [36, 36.6, 21.9, 24.5],
  [42, 41.9, 29.5, 30.3],
  [48, 47.76, 29.6, 31.7],
];

const air = { use: 'air' };
const out = inUs('in');

export default defineFormula({
  title: 'Dog crate size',
  summary: 'Finds the minimum crate dimensions for a dog at home or flying as cargo.',
  about:
    'Measure your dog standing: length from the tip of the nose to the base of the tail, and height from the floor to the top of the head or the ear tips, whichever is higher. For a home crate, add 2 to 4 inches (5 to 10 cm) to each. The suggested size is the smallest in one common wire crate line that meets both; other brands differ, so compare inside measurements. For a puppy, size the crate for the adult and use a divider. For air travel, the IATA guidance also needs elbow height and shoulder width, and gives minimum inside dimensions. IATA asks for a 10% larger container for snub-nosed breeds, applied here to each dimension.',
  tags: [
    'what size crate for my dog',
    'dog kennel size',
    'crate dimensions',
    'travel crate',
    'iata crate',
    'airline pet carrier',
    'crate training',
    'pet',
  ],
  equation:
    'home: crate length = dog length + clearance, crate height = dog height + clearance\nair: length = A + ½ B, width = 2 × C, height = D + bedding\nA dog length, B floor to elbow, C widest point, D standing height\nsnub-nosed breeds: each dimension × 1.1',
  sources: [
    {
      title: 'PetSmart, Dog Crate Size Chart: Finding the Perfect Fit',
      url: 'https://www.petsmart.com/learning-center/dog-care/dog-crate-size-chart-finding-the-perfect-fit',
    },
    {
      title: 'IATA, Traveler’s Pet Corner, guidance for dimensions of container',
      url: 'https://www.iata.org/en/programs/cargo/live-animals/pets/',
    },
    {
      title: 'MidWest Homes for Pets, iCrate dog crate sizes (single door)',
      url: 'https://www.midwesthomes4pets.com/product/dogs/crates-carriers-kennels/icrate-dog-crate/',
    },
  ],
  caution:
    'Your dog must be able to stand, sit up, turn around, and lie down naturally in the crate. Check the airline’s own crate and breed rules before flying.',
  inputs: {
    use: f.choice({
      label: 'Crate for',
      options: { home: 'Home', air: 'Air travel (IATA)' },
      default: 'home',
    }),
    units: unitsChoice('cm', 'in'),
    length: f.number({
      label: 'Dog length, nose to base of tail',
      unit: 'cm',
      min: 15,
      max: 150,
      follows: inUs('in', { min: 6, max: 60, step: 0.5 }),
    }),
    height: f.number({
      label: 'Standing height to head or ear tips',
      unit: 'cm',
      min: 10,
      max: 130,
      follows: inUs('in', { min: 4, max: 52, step: 0.5 }),
    }),
    clearance: f.number({
      label: 'Clearance to add',
      help: 'Usually 5 to 10 cm.',
      unit: 'cm',
      min: 0,
      max: 30,
      default: 10,
      when: { use: 'home' },
      follows: inUs('in', { max: 12, step: 0.5, default: 4, help: 'Usually 2 to 4 inches.' }),
    }),
    elbow: f.optional(
      f.number({
        label: 'Height from floor to elbow',
        unit: 'cm',
        min: 3,
        max: 80,
        when: air,
        follows: inUs('in', { min: 1, max: 32, step: 0.5 }),
      }),
    ),
    width: f.optional(
      f.number({
        label: 'Width at shoulders or widest point',
        unit: 'cm',
        min: 5,
        max: 60,
        when: air,
        follows: inUs('in', { min: 2, max: 24, step: 0.5 }),
      }),
    ),
    bedding: f.number({
      label: 'Thickness of bedding',
      unit: 'cm',
      min: 0,
      max: 20,
      default: 3,
      when: air,
      follows: inUs('in', { max: 8, step: 0.5, default: 1 }),
    }),
    snub: f.boolean({
      label: 'Snub-nosed breed',
      help: 'Such as a pug or bulldog. Adds 10% to each dimension.',
      default: false,
      when: air,
    }),
  },
  outputs: {
    crateLength: f.number({ label: 'Minimum crate length', unit: 'cm', decimals: 1, follows: out }),
    crateWidth: f.optional(
      f.number({ label: 'Minimum crate width', unit: 'cm', decimals: 1, follows: out }),
    ),
    crateHeight: f.number({ label: 'Minimum crate height', unit: 'cm', decimals: 1, follows: out }),
    suggested: f.optional(f.text({ label: 'Suggested wire crate size' })),
    listed: f.optional(
      f.text({
        label: 'Listed size of that crate (L × W × H)',
        help: 'Dimensions listed by the maker for the MidWest iCrate single-door model.',
      }),
    ),
  },
  compute: ({ use, units, length, height, clearance, elbow, width, bedding, snub }) => {
    const us = units === 'us';
    if (use === 'air') {
      check(elbow !== null, 'Enter the height from the floor to the elbow.', 'elbow');
      check(width !== null, 'Enter the width across the shoulders.', 'width');
      check(elbow < height, 'The elbow must be lower than the top of the head.', 'elbow');
      const k = snub ? 1.1 : 1;
      return {
        crateLength: (length + elbow / 2) * k,
        crateWidth: width * 2 * k,
        crateHeight: (height + bedding) * k,
        suggested: null,
        listed: null,
      };
    }
    const crateLength = length + clearance;
    const crateHeight = height + clearance;
    const perIn = us ? 1 : CM_PER_IN;
    const fit = CRATES.find(
      ([, l, , h]) => l * perIn >= crateLength - 1e-9 && h * perIn >= crateHeight - 1e-9,
    );
    const show = (x: number) => formatNumber(round(x * perIn, us ? 1 : 0));
    const unit = us ? 'in' : 'cm';
    return {
      crateLength,
      crateWidth: null,
      crateHeight,
      suggested: fit
        ? us
          ? `${fit[0]}-inch crate`
          : `${show(fit[0])} cm (${fit[0]}-inch) crate`
        : 'Larger than standard 48-inch crates',
      listed: fit ? `${show(fit[1])} × ${show(fit[2])} × ${show(fit[3])} ${unit}` : null,
    };
  },
  examples: [
    {
      title: 'Medium dog at home',
      inputs: { length: 75, height: 60 },
      outputs: {
        crateLength: 85,
        crateHeight: 70,
        suggested: '107 cm (42-inch) crate',
        listed: '106 × 75 × 77 cm',
      },
    },
    {
      title: 'Small dog in inches',
      inputs: { units: 'us', length: 20, height: 15, clearance: 3 },
      outputs: {
        crateLength: 23,
        crateHeight: 18,
        suggested: '24-inch crate',
        listed: '23.6 × 16.7 × 19.1 in',
      },
    },
    {
      title: 'Air travel crate',
      inputs: { use: 'air', length: 80, height: 65, elbow: 30, width: 25 },
      outputs: { crateLength: 95, crateWidth: 50, crateHeight: 68, suggested: null },
    },
    {
      title: 'Snub-nosed dog flying',
      inputs: {
        use: 'air',
        units: 'us',
        length: 20,
        height: 16,
        elbow: 6,
        width: 10,
        snub: true,
      },
      outputs: { crateLength: 25.3, crateWidth: 22, crateHeight: 18.7 },
    },
  ],
  refusals: [{ inputs: { use: 'air', length: 60, height: 50 }, message: 'elbow' }],
});
