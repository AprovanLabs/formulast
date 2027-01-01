import { check, defineFormula, f, sum } from 'formulast';
import { byUnits, unitsInput } from '../_shared/units';

const u = byUnits('metric');

export default defineFormula({
  title: 'Loading meters and linear feet',
  summary:
    'Measures how much trailer floor a shipment takes and the weight a carrier will charge for it.',
  about:
    'Part-load road freight is often priced by the length of trailer it occupies. In Europe one loading meter (LDM) is a meter of floor across the full 2.4 m width, and a standard trailer holds 13.6 of them. In North America the same idea is measured in linear feet. This uses the floor area of the pieces, counting stacked pieces once. Carriers then charge for the greater of the actual weight and an equivalent weight per loading meter or linear foot. That factor, often 1,750 kg per LDM or 1,000 lb per foot, comes from the carrier’s tariff. Odd shapes that leave gaps can take more length than their area suggests.',
  tags: [
    'loading meters',
    'ldm',
    'linear feet',
    'lade meter',
    'part load',
    'groupage',
    'trailer space',
    'how to calculate ldm',
    'linear foot rule',
  ],
  equation:
    'floor positions = ceil(pieces ÷ pieces stacked)\nloading length = positions × length × width ÷ trailer width\nchargeable weight = max(actual weight, loading length × factor)',
  inputs: {
    units: unitsInput('metric'),
    pieces: f.table({
      label: 'Pieces',
      min: 1,
      max: 50,
      columns: {
        count: f.integer({ label: 'Count', min: 1, max: 10000, default: 1 }),
        length: u.size('Length', 'cm', 'in', 1, 5000),
        width: u.size('Width', 'cm', 'in', 1, 5000),
        stack: f.integer({ label: 'Stacked high', min: 1, max: 100, default: 1 }),
        weight: u.size('Weight each', 'kg', 'lb', 0, 100000),
      },
    }),
    factor: u.preset('Weight charged per unit of length', ['kg/LDM', 1750], ['lb/ft', 1000], {
      max: 20000,
      help: 'From the carrier’s tariff.',
    }),
    trailerWidth: u.preset('Trailer width used for pricing', ['m', 2.4], ['ft', 8], {
      min: 1,
      max: 20,
      advanced: true,
    }),
    trailerLength: u.preset('Trailer length', ['m', 13.6], ['ft', 53], {
      min: 1,
      max: 200,
      advanced: true,
    }),
  },
  outputs: {
    floor: u.out('Floor length used', 'LDM', 'ft'),
    chargeable: u.out('Chargeable weight', 'kg', 'lb', 0),
    actual: u.out('Actual weight', 'kg', 'lb', 0),
    equivalent: u.out('Equivalent weight of the floor space', 'kg', 'lb', 0),
    basis: f.text({ label: 'Charged on' }),
    area: u.out('Floor area', 'm²', 'ft²'),
    share: f.percent({ label: 'Share of one trailer', decimals: 1 }),
    positions: f.integer({ label: 'Floor positions' }),
  },
  compute: ({ units, pieces, factor, trailerWidth, trailerLength }) => {
    const k = units === 'us' ? 12 : 100;
    let positions = 0;
    let area = 0;
    for (const p of pieces) {
      check(
        Math.min(p.length, p.width) / k <= trailerWidth + 1e-9,
        'A piece is wider than the trailer on both sides.',
        'pieces',
      );
      const n = Math.ceil(p.count / p.stack);
      positions += n;
      area += (n * p.length * p.width) / (k * k);
    }
    const floor = area / trailerWidth;
    const actual = sum(pieces.map((p) => p.count * p.weight));
    const equivalent = floor * factor;
    return {
      floor,
      chargeable: Math.max(actual, equivalent),
      actual,
      equivalent,
      basis: equivalent > actual ? 'Floor space' : 'Actual weight',
      area,
      share: (100 * floor) / trailerLength,
      positions,
    };
  },
  examples: [
    {
      title: 'Mixed pallets in Europe',
      inputs: {
        pieces: [
          { count: 3, length: 120, width: 80, weight: 400 },
          { count: 4, length: 120, width: 100, stack: 2, weight: 300 },
        ],
      },
      outputs: { floor: 2.2, equivalent: 3850, chargeable: 3850, actual: 2400, positions: 5 },
    },
    {
      title: 'Linear feet in a US trailer',
      inputs: { units: 'us', pieces: [{ count: 10, length: 48, width: 40, weight: 600 }] },
      outputs: {
        floor: 16.66666667,
        equivalent: 16666.66667,
        chargeable: 16666.66667,
        area: 133.3333333,
      },
    },
    {
      title: 'Heavy pallets',
      inputs: { pieces: [{ count: 2, length: 120, width: 80, weight: 1000 }] },
      outputs: { floor: 0.8, chargeable: 2000, basis: 'Actual weight' },
    },
  ],
  refusals: [
    {
      inputs: { pieces: [{ length: 400, width: 300, weight: 100 }] },
      message: 'wider than the trailer',
    },
  ],
});
