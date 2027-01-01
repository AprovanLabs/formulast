import { check, defineFormula, f, sum } from 'formulast';
import { byUnits, unitsInput, up } from '../_shared/units';

const u = byUnits('metric');

export default defineFormula({
  title: 'Loading meters and linear feet',
  summary:
    'Measures how much trailer floor a shipment takes and the weight a carrier will charge for it.',
  about:
    'Part-load road freight is often priced by the length of trailer it occupies. In Europe one loading meter (LDM) is a meter of floor across the full 2.4 m width, worked out from floor area, and a standard trailer holds 13.6 of them. North American carriers usually count rows instead: pallets sit two across with their length running along the trailer, so six 48 × 40 in pallets take 12 linear feet. Measuring those pallets by area would come out about 17% short. Carriers charge for the greater of the actual weight and an equivalent weight per unit of length, often 1,750 kg per LDM or 1,000 lb per foot. The per-foot charge commonly starts at 10 feet or more. Below that, a carrier may still charge by volume. Check your carrier’s tariff for the factor, the threshold, and how odd pallets are counted.',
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
    'floor positions = ceil(pieces ÷ pieces stacked)\nby area: length used = positions × length × width ÷ trailer width\nby rows: length used = positions ÷ pieces across (at most 2) × length\nchargeable weight = max(actual weight, length used × factor) once the threshold is reached',
  sources: [
    {
      title: 'Purolator LTL Rate Guide (2026): linear foot shipments',
      url: 'https://www.purolator.com/en/media/19436/download',
    },
    {
      title: 'UNIS Transportation tariff UTPA 110-A: linear foot rule',
      url: 'https://cdn.unisco.com/api/downloadables/file/2026_UNIS_Rules_Tariff_UTPA_110-A%20-%208-24-26.pdf',
    },
  ],
  inputs: {
    units: unitsInput('metric'),
    pieces: f.table({
      label: 'Pieces',
      help: 'When counting rows, length runs along the trailer and width across it.',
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
    method: f.choice({
      label: 'Measure floor length by',
      default: 'area',
      options: { area: 'Floor area', rows: 'Rows, up to two across' },
      follows: { units: { us: { default: 'rows' } } },
    }),
    factor: u.preset('Weight charged per unit of length', ['kg/LDM', 1750], ['lb/ft', 1000], {
      max: 20000,
      help: 'From the carrier’s tariff.',
    }),
    threshold: u.preset('Charge for length starting at', ['LDM', 0], ['ft', 10], {
      max: 200,
      help: 'Shorter shipments are not charged by length. Enter 0 to apply it to every shipment.',
    }),
    partial: f.choice({
      label: 'A half-filled row counts as',
      default: 'half',
      options: { half: 'Half a row', full: 'A full row' },
      when: { method: 'rows' },
      advanced: true,
      help: 'Tariffs differ. Half a row follows the rule that divides the pallet count by two.',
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
    equivalent: f.optional(u.out('Equivalent weight of the floor space', 'kg', 'lb', 0)),
    basis: f.text({ label: 'Charged on' }),
    area: u.out('Floor area', 'm²', 'ft²'),
    share: f.percent({ label: 'Share of one trailer', decimals: 1 }),
    positions: f.integer({ label: 'Floor positions' }),
  },
  compute: ({ units, pieces, method, factor, threshold, partial, trailerWidth, trailerLength }) => {
    const k = units === 'us' ? 12 : 100;
    const fits = (side: number) => side / k <= trailerWidth + 1e-9;
    let positions = 0;
    let area = 0;
    let rows = 0;
    for (const p of pieces) {
      check(
        fits(Math.min(p.length, p.width)),
        'A piece is wider than the trailer on both sides.',
        'pieces',
      );
      const n = Math.ceil(p.count / p.stack);
      positions += n;
      area += (n * p.length * p.width) / (k * k);
      const [along, across] = fits(p.width) ? [p.length, p.width] : [p.width, p.length];
      const abreast = fits(2 * across) ? 2 : 1;
      rows += ((partial === 'full' ? up(n / abreast) : n / abreast) * along) / k;
    }
    const floor = method === 'rows' ? rows : area / trailerWidth;
    const actual = sum(pieces.map((p) => p.count * p.weight));
    const applies = floor >= threshold - 1e-9;
    const equivalent = applies ? floor * factor : null;
    return {
      floor,
      chargeable: Math.max(actual, equivalent ?? 0),
      actual,
      equivalent,
      basis:
        equivalent === null
          ? 'Actual weight (below the length threshold)'
          : equivalent > actual
            ? 'Floor space'
            : 'Actual weight',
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
        floor: 20,
        equivalent: 20000,
        chargeable: 20000,
        basis: 'Floor space',
        area: 133.3333333,
      },
    },
    {
      title: 'Six pallets under a linear foot rule',
      inputs: { units: 'us', pieces: [{ count: 6, length: 48, width: 40, weight: 500 }] },
      outputs: { floor: 12, chargeable: 12000 },
    },
    {
      title: 'Two pallets below the threshold',
      inputs: { units: 'us', pieces: [{ count: 2, length: 48, width: 40, weight: 600 }] },
      outputs: {
        floor: 4,
        chargeable: 1200,
        equivalent: null,
        basis: 'Actual weight (below the length threshold)',
      },
    },
    {
      title: 'Odd count and a wide crate',
      inputs: {
        units: 'us',
        partial: 'full',
        pieces: [
          { count: 5, length: 48, width: 40, weight: 400 },
          { count: 1, length: 72, width: 60, weight: 900 },
        ],
      },
      outputs: { floor: 18, chargeable: 18000, actual: 2900 },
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
