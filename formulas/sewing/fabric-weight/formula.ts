import { check, defineFormula, f } from 'formulast';
import { need, system, unitsInput } from '../_shared/units';

const u = system('metric');
const G_PER_OZ = 28.349523125;
const M_PER_YD = 0.9144;
const GSM_PER_OZY = G_PER_OZ / (M_PER_YD * M_PER_YD);
const swatch = { from: 'swatch' };

export default defineFormula({
  title: 'Fabric weight',
  summary:
    'Finds fabric weight in GSM and oz/yd² from a weighed swatch, and the weight of a length.',
  about:
    'Weigh a swatch of known size to find its weight per area, or enter a weight you already know. A standard round cutter takes 100 cm², the same area as a 10 × 10 cm square. Small swatches need a scale that reads to 0.01 g, and moisture changes the reading. Add the width of the bolt to get the weight of each running meter or yard, and a length to get the weight of that piece. One ounce per square yard is 33.906 grams per square meter.',
  tags: [
    'gsm',
    'fabric weight',
    'oz/yd2',
    'grams per square meter',
    'textile',
    'denim weight',
    'how to calculate gsm',
  ],
  equation:
    'g/m² = swatch weight in g ÷ swatch area in m²\noz/yd² = g/m² ÷ 33.9057\nweight per length = g/m² × bolt width\nweight of piece = weight per length × length',
  sources: [
    {
      title: 'NIST Guide to the SI, Appendix B.9: Factors for units listed by kind of quantity',
      url: 'https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9',
    },
  ],
  inputs: {
    units: unitsInput('metric', 'in, oz, yd', 'cm, g, m'),
    from: f.choice({
      label: 'Start from',
      default: 'swatch',
      options: { swatch: 'A weighed swatch', known: 'A known fabric weight' },
    }),
    swatchWidth: u.len('Swatch width', [1, 200, 4], [2, 500, 10], { when: swatch }),
    swatchLength: u.len('Swatch length', [1, 200, 4], [2, 500, 10], { when: swatch }),
    swatchWeight: f.optional(
      u.input('Swatch weight', ['oz', 0.001, 1000], ['g', 0.01, 30000], { when: swatch }),
    ),
    known: f.optional(
      u.input('Known fabric weight', ['oz/yd²', 0.1, 150], ['g/m²', 5, 5000], {
        when: { from: 'known' },
      }),
    ),
    boltWidth: f.optional(
      u.len('Bolt width', [4, 200], [10, 500], {
        help: 'Optional. Adds the weight per running length.',
      }),
    ),
    length: f.optional(
      u.bolt('Length of fabric', [0.01, 100000], [0.01, 100000], {
        help: 'Optional. Needs the bolt width.',
      }),
    ),
  },
  headline: 'lead',
  outputs: {
    gsm: f.number({ label: 'Weight per square meter', unit: 'g/m²' }),
    ozyd: f.number({ label: 'Weight per square yard', unit: 'oz/yd²' }),
    linear: f.optional(
      u.output('Weight per running meter', 'oz/yd', 'g/m', {}, 'Weight per running yard'),
    ),
    piece: f.optional(u.output('Weight of the piece', 'lb', 'kg')),
    pieceSmall: f.optional(
      u.output('Weight of the piece in grams', 'oz', 'g', {}, 'Weight of the piece in ounces'),
    ),
    perMass: f.optional(u.output('Length per kilogram', 'yd/lb', 'm/kg', {}, 'Length per pound')),
    lead: f.text({ label: 'Leading result' }),
  },
  compute: (i) => {
    const us = i.units === 'imperial';
    const m = us ? 0.0254 : 0.01;
    const long = us ? M_PER_YD : 1;
    let gsm: number;
    if (i.from === 'known') {
      const k = need(i.known, 'Enter the fabric weight.', 'known');
      gsm = us ? k * GSM_PER_OZY : k;
    } else {
      const w = need(i.swatchWeight, 'Enter the weight of the swatch.', 'swatchWeight');
      gsm = (us ? w * G_PER_OZ : w) / (i.swatchWidth * m * i.swatchLength * m);
    }
    check(
      i.length === null || i.boltWidth !== null,
      'Enter the bolt width to weigh a length.',
      'boltWidth',
    );
    const perM = i.boltWidth === null ? null : gsm * i.boltWidth * m; // g per meter
    const grams = perM === null || i.length === null ? null : perM * i.length * long;
    const big = us ? 16 * G_PER_OZ : 1000;
    return {
      gsm,
      ozyd: gsm / GSM_PER_OZY,
      linear: perM === null ? null : us ? (perM * M_PER_YD) / G_PER_OZ : perM,
      piece: grams === null ? null : grams / big,
      pieceSmall: grams === null ? null : us ? grams / G_PER_OZ : grams,
      perMass: perM === null ? null : big / perM / long,
      lead:
        i.from === 'known' ? (grams !== null ? 'piece' : us ? 'gsm' : 'ozyd') : us ? 'ozyd' : 'gsm',
    };
  },
  examples: [
    {
      title: 'Jersey swatch from a GSM cutter',
      inputs: { swatchWeight: 1.8, boltWidth: 150, length: 3 },
      outputs: {
        gsm: 180.0,
        ozyd: 5.308834442695762,
        linear: 270.0,
        perMass: 3.7037037037037037,
        piece: 0.81,
      },
    },
    {
      title: 'Weight of a 50 m roll',
      inputs: { from: 'known', known: 220, boltWidth: 160, length: 50 },
      outputs: {
        gsm: 220,
        ozyd: 6.488575429961487,
        linear: 352.0,
        perMass: 2.840909090909091,
        piece: 17.6,
      },
    },
    {
      title: 'Denim swatch in inches and ounces',
      inputs: {
        units: 'imperial',
        swatchWidth: 12,
        swatchLength: 12,
        swatchWeight: 1.4,
        boltWidth: 60,
        length: 5,
      },
      outputs: {
        gsm: 427.21241818351695,
        ozyd: 12.6,
        linear: 20.999999999999996,
        perMass: 0.761904761904762,
        piece: 6.5625,
      },
    },
    {
      title: '12 oz canvas converted',
      inputs: { units: 'imperial', from: 'known', known: 12 },
      outputs: { gsm: 406.86896969858753, ozyd: 12.0 },
    },
  ],
  refusals: [
    { inputs: {}, message: 'weight of the swatch' },
    { inputs: { from: 'known', known: 200, length: 3 }, message: 'bolt width' },
  ],
});
