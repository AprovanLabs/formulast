import { check, defineFormula, f } from 'formulast';
import { byUnits, unitsInput, up } from '../_shared/units';

const u = byUnits('us');

export default defineFormula({
  title: 'Dimensional weight',
  summary:
    'Works out the billable weight of a parcel from its size, actual weight, and carrier divisor.',
  about:
    'Parcel carriers charge for the space a box takes when that exceeds what it weighs. Dimensional weight is the volume divided by a divisor set by the carrier, and the billable weight is the larger of the dimensional and actual weights, rounded up. Common divisors are 139 for inches and pounds and 5,000 for centimeters and kilograms, but they differ by carrier, service, and contract, so enter the one on your rate sheet. Some carriers round each side up to a whole inch or centimeter first. Length plus girth helps check oversize limits.',
  tags: [
    'dimensional weight',
    'dim weight',
    'volumetric weight',
    'billable weight',
    'dim divisor',
    'parcel shipping',
    'length plus girth',
    'how is dim weight calculated',
  ],
  equation:
    'dimensional weight = length × width × height ÷ divisor\nbillable weight = max(actual, dimensional), rounded up\nlength + girth = longest side + 2 × (other two sides)',
  sources: [
    {
      title: 'FedEx: What is dimensional weight?',
      url: 'https://www.fedex.com/en-us/shipping/packaging/what-is-dimensional-weight.html',
    },
  ],
  inputs: {
    units: unitsInput('us'),
    length: u.size('Length', 'cm', 'in', 0.1, 1000),
    width: u.size('Width', 'cm', 'in', 0.1, 1000),
    height: u.size('Height', 'cm', 'in', 0.1, 1000),
    weight: u.size('Actual weight', 'kg', 'lb', 0.01, 5000),
    divisor: u.preset('Divisor', ['cm³/kg', 5000], ['in³/lb', 139], {
      min: 50,
      max: 20000,
      help: 'From your carrier’s rate guide.',
    }),
    roundSides: f.boolean({
      label: 'Round each side up to a whole unit',
      default: true,
      advanced: true,
    }),
    step: u.preset('Round weight up to', ['kg', 0.5], ['lb', 1], {
      min: 0.01,
      max: 10,
      advanced: true,
    }),
    count: f.integer({
      label: 'Number of identical parcels',
      min: 1,
      max: 10000,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    billable: u.out('Billable weight', 'kg', 'lb'),
    basis: f.text({ label: 'Charged on' }),
    dimensional: u.out('Dimensional weight before rounding', 'kg', 'lb'),
    extra: u.out('Weight billed above actual', 'kg', 'lb'),
    volume: u.out('Volume', 'cm³', 'in³', 0),
    girth: u.out('Length plus girth', 'cm', 'in', 1),
    shipment: f.optional(u.out('Billable weight of all parcels', 'kg', 'lb')),
  },
  compute: ({ units, length, width, height, weight, divisor, roundSides, step, count }) => {
    check(
      units === 'us' ? divisor <= 1000 : divisor >= 1000,
      units === 'us'
        ? 'Divisors for inches and pounds are usually between 100 and 300.'
        : 'Divisors for centimeters and kilograms are usually between 3,000 and 7,000.',
      'divisor',
    );
    const sides = [length, width, height]
      .map((s) => (roundSides ? up(s) : s))
      .sort((a, b) => b - a);
    const volume = sides[0] * sides[1] * sides[2];
    const dimensional = volume / divisor;
    const billable = up(Math.max(dimensional, weight) / step) * step;
    return {
      billable,
      basis: dimensional > weight ? 'Dimensional weight' : 'Actual weight',
      dimensional,
      extra: Math.max(0, billable - weight),
      volume,
      girth: sides[0] + 2 * (sides[1] + sides[2]),
      shipment: count > 1 ? billable * count : null,
    };
  },
  examples: [
    {
      title: 'Light, bulky box',
      inputs: { length: 18, width: 14, height: 12, weight: 10 },
      outputs: {
        billable: 22,
        dimensional: 21.75539568,
        extra: 12,
        girth: 70,
        basis: 'Dimensional weight',
      },
    },
    {
      title: 'Metric parcel',
      inputs: { units: 'metric', length: 50.2, width: 40, height: 30, weight: 8.2, count: 4 },
      outputs: { billable: 12.5, dimensional: 12.24, girth: 191, shipment: 50 },
    },
    {
      title: 'Dense box with a 166 divisor',
      inputs: { length: 12, width: 10, height: 8, weight: 15, divisor: 166, roundSides: false },
      outputs: { billable: 15, dimensional: 5.78313253, extra: 0, basis: 'Actual weight' },
    },
  ],
  refusals: [
    {
      inputs: { length: 10, width: 10, height: 10, weight: 5, divisor: 5000 },
      message: 'Divisors',
    },
  ],
});
