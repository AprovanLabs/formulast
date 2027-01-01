import { check, defineFormula, f } from 'formulast';
import { ceilCount, inUs, KG_PER_LB, L_PER_FT3, unitsChoice } from '../_shared/garden-expansion';

// Approximate bulk density in lb/ft³ from CaribSea.
const DENSITY = { sand: 100, reef: 90, porous: 80, gravel: 75 };

const len = inUs('in');
const mass = inUs('lb');

export default defineFormula({
  title: 'Aquarium substrate',
  summary: 'Works out how much sand or gravel an aquarium needs for a chosen bed depth.',
  about:
    'The amount depends on the floor of the tank and the depth of the bed, so measuring beats rules of thumb based on tank volume. Measure inside the glass. For a bed that slopes up toward the back, give both depths and the average is used. Weight comes from typical bulk densities published by one substrate maker; real products can differ by several percent, so enter your own figure if you have it. For planted-tank soil sold by volume, choose that option and go by the volume alone.',
  tags: [
    'aquarium gravel',
    'aquarium sand',
    'fish tank substrate',
    'how much gravel do i need',
    'aquasoil',
    'aquascaping',
    'fish tank',
    'fishkeeping',
    'aquarium',
  ],
  equation:
    'average depth = (front depth + back depth) ÷ 2\nvolume = floor area × average depth\nround tank floor = π × (diameter ÷ 2)²\nweight = volume × bulk density\nbags = ceil(amount ÷ bag size)',
  sources: [
    { title: 'CaribSea FAQ, How many pounds do I need?', url: 'https://caribsea.com/faq/' },
  ],
  inputs: {
    units: unitsChoice('cm, kg', 'in, lb'),
    shape: f.choice({
      label: 'Tank shape',
      options: { rect: 'Rectangular', round: 'Round' },
      default: 'rect',
    }),
    length: f.number({
      label: 'Length or diameter',
      unit: 'cm',
      min: 10,
      max: 600,
      follows: inUs('in', { min: 4, max: 240 }),
    }),
    width: f.optional(
      f.number({
        label: 'Width (front to back)',
        unit: 'cm',
        min: 10,
        max: 300,
        when: { shape: 'rect' },
        follows: inUs('in', { min: 4, max: 120 }),
      }),
    ),
    depth: f.number({
      label: 'Bed depth',
      help: 'For a sloped bed, the depth at the front.',
      unit: 'cm',
      min: 0.5,
      max: 50,
      step: 0.5,
      default: 5,
      follows: inUs('in', { min: 0.25, max: 20, step: 0.25, default: 2 }),
    }),
    back: f.optional(
      f.number({
        label: 'Depth at the back, if sloped',
        unit: 'cm',
        min: 0.5,
        max: 50,
        step: 0.5,
        follows: inUs('in', { min: 0.25, max: 20, step: 0.25 }),
      }),
    ),
    material: f.choice({
      label: 'Substrate',
      default: 'sand',
      options: {
        sand: 'Sand or dense natural gravel',
        reef: 'Dry aragonite reef sand',
        porous: 'Porous planted-tank gravel',
        gravel: 'Crushed coral or light gravel',
        custom: 'Enter my own density',
        volume: 'Soil sold by volume',
      },
    }),
    density: f.optional(
      f.number({
        label: 'Bulk density',
        unit: 'kg/L',
        min: 0.2,
        max: 4,
        step: 0.05,
        when: { material: 'custom' },
        follows: inUs('lb/ft³', { min: 12, max: 250, step: 1 }),
      }),
    ),
    bagSize: f.optional(
      f.number({
        label: 'Bag weight',
        unit: 'kg',
        min: 0.5,
        max: 100,
        when: { material: ['sand', 'reef', 'porous', 'gravel', 'custom'] },
        follows: inUs('lb', { min: 1, max: 200 }),
      }),
    ),
    bagVolume: f.optional(
      f.number({
        label: 'Bag volume',
        unit: 'L',
        min: 0.5,
        max: 100,
        when: { material: 'volume' },
      }),
    ),
  },
  outputs: {
    weight: f.optional(
      f.number({ label: 'Substrate needed', unit: 'kg', decimals: 1, follows: mass }),
    ),
    liters: f.number({ label: 'Volume of the bed', unit: 'L', decimals: 1 }),
    cubicFeet: f.number({ label: 'Volume in cubic feet', unit: 'ft³', decimals: 2 }),
    bags: f.optional(f.integer({ label: 'Bags to buy' })),
    average: f.optional(
      f.number({ label: 'Average depth', unit: 'cm', decimals: 1, follows: len }),
    ),
    used: f.optional(
      f.number({
        label: 'Bulk density used',
        unit: 'kg/L',
        decimals: 2,
        follows: inUs('lb/ft³', { decimals: 0 }),
      }),
    ),
  },
  compute: ({
    units,
    shape,
    length,
    width,
    depth,
    back,
    material,
    density,
    bagSize,
    bagVolume,
  }) => {
    const us = units === 'us';
    let floor = Math.PI * (length / 2) ** 2;
    if (shape === 'rect') {
      check(width !== null, 'Enter the width of the tank.', 'width');
      floor = length * width;
    }
    const avg = back === null ? depth : (depth + back) / 2;
    const liters = us ? ((floor * avg) / 1728) * L_PER_FT3 : (floor * avg) / 1000;
    const cubicFeet = liters / L_PER_FT3;
    let used: number | null = null;
    if (material === 'custom') {
      check(density !== null, 'Enter the bulk density of your substrate.', 'density');
      used = density;
    } else if (material !== 'volume') {
      used = us ? DENSITY[material] : (DENSITY[material] * KG_PER_LB) / L_PER_FT3;
    }
    const weight = used === null ? null : (us ? cubicFeet : liters) * used;
    let bags: number | null = null;
    if (weight === null) bags = bagVolume === null ? null : ceilCount(liters / bagVolume);
    else if (bagSize !== null) bags = ceilCount(weight / bagSize);
    return { weight, liters, cubicFeet, bags, average: back === null ? null : avg, used };
  },
  examples: [
    {
      title: '90 × 45 cm tank with sand',
      inputs: { length: 90, width: 45, bagSize: 10 },
      outputs: { liters: 20.25, weight: 32.4374, used: 1.6018, bags: 4 },
      tolerance: 0.001,
    },
    {
      title: '36 × 18 in tank, 2 in of sand',
      inputs: { units: 'us', length: 36, width: 18, depth: 2, bagSize: 20 },
      outputs: { cubicFeet: 0.75, weight: 75, bags: 4 },
    },
    {
      title: 'Sloped planted tank',
      inputs: { length: 60, width: 30, depth: 4, back: 8, material: 'custom', density: 1.1 },
      outputs: { average: 6, liters: 10.8, weight: 11.88 },
    },
    {
      title: 'Round tank with soil sold by volume',
      inputs: { shape: 'round', length: 40, depth: 4, material: 'volume', bagVolume: 3 },
      outputs: { liters: 5.0265, weight: null, bags: 2 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { length: 60 }, message: 'width' }],
});
