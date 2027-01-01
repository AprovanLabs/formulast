import { defineFormula, f, sum } from 'formulast';
import { byUnits, conv, M3_PER_FT3, unitsInput, up } from '../_shared/units';

const u = byUnits('metric');

export default defineFormula({
  title: 'Chargeable weight and CBM',
  summary:
    'Totals the cubic meters of a shipment and finds the chargeable weight for air, sea, or road.',
  about:
    'Freight forwarders bill on whichever is greater, the actual weight or a weight worked out from the volume. Airlines using IATA rules divide cubic centimeters by 6,000, which is 166.67 kg per cubic meter, and usually round up to the next half kilogram. Less-than-container sea freight charges per revenue ton, where one cubic meter counts as 1,000 kg. European road groupage often uses 333 kg per cubic meter, though contracts vary, so set your own factor when you have one. Give the outer size of each piece, packaging included.',
  tags: [
    'chargeable weight',
    'cbm',
    'cubic meters',
    'volumetric weight',
    'air freight',
    'revenue ton',
    'lcl',
    'w/m',
    'how to calculate cbm',
  ],
  equation:
    'CBM = length × width × height (cm) ÷ 1,000,000 × pieces\nvolumetric weight = CBM × kg per m³\nchargeable weight = max(actual, volumetric)\nrevenue tons = max(CBM, actual weight in tonnes, minimum charge)',
  sources: [
    {
      title: 'IATA: Air cargo tariffs and rules',
      url: 'https://www.iata.org/en/publications/newsletters/iata-knowledge-hub/air-cargo-tariffs-and-rules-what-you-need-to-know/',
    },
  ],
  headline: { mode: { sea: 'revenueTons' } },
  inputs: {
    mode: f.choice({
      label: 'Mode',
      default: 'air',
      options: { air: 'Air freight', sea: 'Sea freight (LCL)', road: 'Road freight' },
    }),
    units: unitsInput('metric'),
    pieces: f.table({
      label: 'Pieces',
      min: 1,
      max: 100,
      columns: {
        count: f.integer({ label: 'Count', min: 1, max: 100000, default: 1 }),
        length: u.size('Length', 'cm', 'in', 0.1, 5000),
        width: u.size('Width', 'cm', 'in', 0.1, 5000),
        height: u.size('Height', 'cm', 'in', 0.1, 5000),
        weight: u.size('Weight each', 'kg', 'lb', 0.01, 100000),
      },
    }),
    factor: f.number({
      label: 'Weight charged per cubic meter',
      unit: 'kg/m³',
      min: 50,
      max: 2000,
      default: 166.67,
      advanced: true,
      help: 'The default 166.67 is read as exactly 1,000,000 ÷ 6,000. Express couriers at 5,000 cm³/kg use 200.',
      follows: {
        mode: {
          sea: { default: 1000, help: 'The usual sea freight rule is 1,000 kg per cubic meter.' },
          road: { default: 333, help: 'Check your carrier’s terms. 250 and 333 are both common.' },
        },
      },
    }),
    rounding: f.choice({
      label: 'Round chargeable weight up to',
      default: 'half',
      options: { none: 'No rounding', half: '0.5 kg', whole: '1 kg' },
      advanced: true,
      follows: { mode: { sea: { default: 'none' }, road: { default: 'none' } } },
    }),
    rate: f.optional(
      f.money({
        label: 'Rate per kg',
        min: 0,
        max: 100000,
        advanced: true,
        follows: { mode: { sea: { label: 'Rate per revenue ton' } } },
      }),
    ),
    minimum: f.number({
      label: 'Minimum charge',
      unit: 'revenue tons',
      min: 0,
      max: 100,
      default: 1,
      advanced: true,
      when: { mode: 'sea' },
    }),
  },
  outputs: {
    chargeable: u.out('Chargeable weight', 'kg', 'lb'),
    revenueTons: f.optional(f.number({ label: 'Revenue tons', unit: 'W/M', decimals: 3 })),
    volume: f.number({ label: 'Volume', unit: 'm³', decimals: 3 }),
    volumeFt3: f.number({ label: 'Volume in cubic feet', unit: 'ft³', decimals: 2 }),
    actual: u.out('Actual weight', 'kg', 'lb'),
    volumetric: u.out('Volumetric weight', 'kg', 'lb'),
    basis: f.text({ label: 'Charged on' }),
    density: f.number({ label: 'Density', unit: 'kg/m³', decimals: 1 }),
    count: f.integer({ label: 'Pieces' }),
    cost: f.optional(f.money({ label: 'Freight cost' })),
  },
  compute: ({ mode, units, pieces, factor, rounding, rate, minimum }) => {
    const c = conv(units);
    const volume = sum(
      pieces.map((p) => (p.count * c.cm(p.length) * c.cm(p.width) * c.cm(p.height)) / 1e6),
    );
    const actual = sum(pieces.map((p) => p.count * c.kg(p.weight)));
    const volumetric = factor === 166.67 ? (volume * 1e6) / 6000 : volume * factor;
    const raw = Math.max(actual, volumetric);
    const step = rounding === 'half' ? 0.5 : rounding === 'whole' ? 1 : 0;
    const chargeable = step ? up(raw / step) * step : raw;
    const sea = mode === 'sea';
    const tons = chargeable / 1000;
    const revenueTons = sea ? Math.max(tons, minimum) : null;
    return {
      chargeable: c.mass(revenueTons === null ? chargeable : revenueTons * 1000),
      revenueTons,
      volume,
      volumeFt3: volume / M3_PER_FT3,
      actual: c.mass(actual),
      volumetric: c.mass(volumetric),
      basis:
        sea && minimum > tons ? 'Minimum charge' : volumetric > actual ? 'Volume' : 'Actual weight',
      density: actual / volume,
      count: sum(pieces.map((p) => p.count)),
      cost: rate === null ? null : rate * (revenueTons ?? chargeable),
    };
  },
  examples: [
    {
      title: 'Air freight cartons',
      inputs: { pieces: [{ count: 10, length: 60, width: 40, height: 40, weight: 12 }] },
      outputs: { chargeable: 160, volume: 0.96, actual: 120, volumetric: 160, basis: 'Volume' },
    },
    {
      title: 'Mixed LCL sea shipment',
      inputs: {
        mode: 'sea',
        rate: 85,
        pieces: [
          { count: 4, length: 120, width: 100, height: 110, weight: 400 },
          { count: 6, length: 80, width: 60, height: 50, weight: 150 },
        ],
      },
      outputs: { revenueTons: 6.72, volume: 6.72, actual: 2500, chargeable: 6720, cost: 571.2 },
    },
    {
      title: 'Road groupage',
      inputs: {
        mode: 'road',
        pieces: [{ count: 2, length: 120, width: 80, height: 100, weight: 250 }],
      },
      outputs: { chargeable: 639.36, volume: 1.92, volumetric: 639.36 },
    },
    {
      title: 'Small sea shipment in US units',
      inputs: {
        mode: 'sea',
        units: 'us',
        pieces: [{ count: 1, length: 40, width: 30, height: 20, weight: 500 }],
      },
      outputs: {
        revenueTons: 1,
        volume: 0.393289536,
        chargeable: 2204.622622,
        volumetric: 867.055008,
        basis: 'Minimum charge',
      },
    },
  ],
});
