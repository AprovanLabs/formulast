import { check, defineFormula, f } from 'formulast';

const plato = (sg: number) => -616.868 + 1111.14 * sg - 630.272 * sg ** 2 + 135.997 * sg ** 3;

export default defineFormula({
  title: 'Homebrew ABV',
  summary: 'Estimates alcohol by volume and attenuation from original and final gravity.',
  about:
    'As yeast turns sugar into alcohol, the liquid gets lighter. The drop between hydrometer readings before and after fermentation gives an estimate of alcohol content for beer, cider, mead, and wine. The standard multiplier of 131.25 is the common homebrew rule. The alternate formula from Michael Hall reads higher for strong beers. Apparent attenuation shows how much of the sugar the yeast used, typically 65–85% for beer. Sugar added later or a refractometer reading after fermentation will throw these off.',
  tags: [
    'abv',
    'alcohol by volume',
    'homebrew',
    'beer',
    'specific gravity',
    'attenuation',
    'hydrometer',
    'mead',
    'cider',
    'what is the abv of my beer',
  ],
  equation:
    'standard ABV = (OG − FG) × 131.25\nalternate ABV = 76.08 × (OG − FG) ÷ (1.775 − OG) × FG ÷ 0.794\napparent attenuation = (OG − FG) ÷ (OG − 1) × 100',
  sources: [
    { title: 'Hall (1995), Brew by the numbers: add up what’s in your beer, Zymurgy 18(2)' },
    {
      title: 'Brew Your Own, Calculating alcohol content, attenuation, extract, and calories',
      url: 'https://byo.com/articles/calculating-alcohol/',
    },
  ],
  inputs: {
    original: f.number({
      label: 'Original gravity',
      min: 1.005,
      max: 1.2,
      step: 0.001,
      help: 'Specific gravity before fermentation, such as 1.050.',
    }),
    final: f.number({
      label: 'Final gravity',
      min: 0.98,
      max: 1.2,
      step: 0.001,
      help: 'Specific gravity after fermentation, such as 1.010.',
    }),
    method: f.choice({
      label: 'Formula',
      default: 'standard',
      advanced: true,
      options: { standard: 'Standard (× 131.25)', alternate: 'Alternate (Hall)' },
    }),
  },
  outputs: {
    abv: f.percent({ label: 'Alcohol by volume', decimals: 2 }),
    standardAbv: f.percent({ label: 'Standard formula', decimals: 2 }),
    alternateAbv: f.percent({ label: 'Alternate formula', decimals: 2 }),
    abw: f.percent({ label: 'Alcohol by weight (Hall)', decimals: 2 }),
    attenuation: f.percent({ label: 'Apparent attenuation', decimals: 1 }),
    originalPlato: f.number({ label: 'Original extract', unit: '°P', decimals: 1 }),
  },
  compute: ({ original, final, method }) => {
    check(final <= original, 'Final gravity should be at or below original gravity.', 'final');
    const drop = original - final;
    const standardAbv = drop * 131.25;
    const abw = (76.08 * drop) / (1.775 - original);
    const alternateAbv = abw * (final / 0.794);
    return {
      abv: method === 'standard' ? standardAbv : alternateAbv,
      standardAbv,
      alternateAbv,
      abw,
      attenuation: (drop / (original - 1)) * 100,
      originalPlato: plato(original),
    };
  },
  examples: [
    {
      title: 'Pale ale',
      inputs: { original: 1.05, final: 1.01 },
      outputs: { abv: 5.25, alternateAbv: 5.339, attenuation: 80, originalPlato: 12.39 },
      tolerance: 0.005,
    },
    {
      title: 'Published attenuation example',
      inputs: { original: 1.048, final: 1.012 },
      outputs: { abv: 4.725, attenuation: 75 },
    },
    {
      title: 'Barleywine',
      inputs: { original: 1.1, final: 1.02, method: 'alternate' },
      outputs: { abv: 11.583, standardAbv: 10.5 },
      tolerance: 0.001,
    },
    {
      title: 'Dry wine',
      inputs: { original: 1.09, final: 0.995 },
      outputs: { abv: 12.469, attenuation: 105.56 },
      tolerance: 0.005,
    },
  ],
  refusals: [{ inputs: { original: 1.04, final: 1.05 }, message: 'at or below' }],
});
