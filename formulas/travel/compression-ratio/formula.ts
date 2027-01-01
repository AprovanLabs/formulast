import { check, defineFormula, f } from 'formulast';

const len = (step: number) => ({
  unit: 'in',
  step,
  follows: { units: { metric: { unit: 'mm', step: step * 25 } } },
});

export default defineFormula({
  title: 'Compression ratio',
  summary:
    'Works out an engine’s static compression ratio from its chamber, gasket, deck, and piston volumes.',
  about:
    'Static compression ratio compares the cylinder volume with the piston at the bottom of its stroke to the volume left at the top. That clearance volume adds up the combustion chamber, the head gasket opening, the space above a piston that stops below the deck, and any dish or valve reliefs in the piston crown. A dome takes space away. Volumes are in cubic centimeters, as head and piston makers publish them. The ratio ignores cam timing, which lowers the effective compression.',
  tags: [
    'compression ratio',
    'static compression',
    'head gasket',
    'deck height',
    'combustion chamber',
    'piston dome',
    'dished piston',
    'engine building',
    'what is my compression ratio',
    'quench',
  ],
  equation:
    'clearance = chamber + gasket + deck + piston\ncompression ratio = (swept volume + clearance) ÷ clearance\ncylinder volume = π/4 × diameter² × height',
  sources: [
    {
      title: 'United Engine & Machine, compression ratio calculator',
      url: 'https://www.uempistons.com/compression-ratio-calculator',
    },
  ],
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'us',
      options: { us: 'Inches', metric: 'Millimeters' },
    }),
    bore: f.number({ label: 'Bore', ...len(0.001), min: 1, max: 300 }),
    stroke: f.number({ label: 'Stroke', ...len(0.001), min: 1, max: 300 }),
    chamber: f.number({ label: 'Combustion chamber volume', unit: 'cc', min: 1, max: 2000 }),
    gasket: f.number({ label: 'Compressed gasket thickness', ...len(0.001), min: 0, max: 10 }),
    gasketBore: f.optional(
      f.number({
        label: 'Gasket bore',
        ...len(0.001),
        min: 1,
        max: 320,
        help: 'Leave blank to use the cylinder bore.',
      }),
    ),
    deck: f.number({
      label: 'Deck clearance',
      ...len(0.001),
      min: -10,
      max: 20,
      default: 0,
      help: 'Positive when the piston stops below the deck, negative when it rises above.',
    }),
    piston: f.number({
      label: 'Piston dish or dome volume',
      unit: 'cc',
      min: -1000,
      max: 1000,
      default: 0,
      help: 'Positive for a dish or valve reliefs, negative for a dome.',
    }),
  },
  outputs: {
    ratioText: f.text({ label: 'Compression ratio' }),
    ratio: f.number({ label: 'Ratio as a number', decimals: 2 }),
    swept: f.number({ label: 'Swept volume per cylinder', unit: 'cc', decimals: 1 }),
    clearance: f.number({ label: 'Clearance volume', unit: 'cc', decimals: 1 }),
    gasketVolume: f.number({ label: 'Gasket volume', unit: 'cc', decimals: 2 }),
    deckVolume: f.number({ label: 'Deck volume', unit: 'cc', decimals: 2 }),
    quench: f.number({
      label: 'Quench distance',
      unit: 'in',
      decimals: 3,
      follows: { units: { metric: { unit: 'mm', decimals: 2 } } },
      help: 'Gasket thickness plus deck clearance.',
    }),
  },
  compute: ({ units, bore, stroke, chamber, gasket, gasketBore, deck, piston }) => {
    const k = units === 'us' ? 16.387064 : 0.001;
    const gb = gasketBore ?? bore;
    check(
      gb >= bore,
      'The gasket bore is normally at least as large as the cylinder bore.',
      'gasketBore',
    );
    const vol = (d: number, h: number) => (Math.PI / 4) * d * d * h * k;
    const swept = vol(bore, stroke);
    const gasketVolume = vol(gb, gasket);
    const deckVolume = vol(bore, deck);
    const clearance = chamber + gasketVolume + deckVolume + piston;
    check(
      clearance > 0,
      'The dome and deck height fill the whole chamber. Check the signs and volumes.',
      'piston',
    );
    const ratio = (swept + clearance) / clearance;
    check(ratio <= 100, 'That ratio is above 100:1. Check the units and volumes.');
    return {
      ratioText: `${ratio.toFixed(2)}:1`,
      ratio,
      swept,
      clearance,
      gasketVolume,
      deckVolume,
      quench: gasket + deck,
    };
  },
  examples: [
    {
      title: 'Small-block V8',
      inputs: {
        bore: 4.03,
        stroke: 3.48,
        chamber: 64,
        gasket: 0.041,
        gasketBore: 4.1,
        deck: 0.025,
        piston: 5,
      },
      outputs: {
        ratio: 9.753868144,
        gasketVolume: 8.870387686,
        deckVolume: 5.225659791,
        quench: 0.066,
      },
    },
    {
      title: 'Domed piston at zero deck',
      inputs: { bore: 4.25, stroke: 4, chamber: 119, gasket: 0.04, gasketBore: 4.37, piston: -20 },
      outputs: { ratio: 9.54426677 },
    },
    {
      title: 'Metric four-cylinder',
      inputs: {
        units: 'metric',
        bore: 86,
        stroke: 86,
        chamber: 45,
        gasket: 0.7,
        gasketBore: 87,
        deck: 0.3,
        piston: 4,
      },
      outputs: { ratio: 10.09875371, swept: 499.5572142 },
    },
    {
      title: 'Gasket bore left blank',
      inputs: { bore: 3.5, stroke: 3.5, chamber: 50, gasket: 0.05 },
      outputs: { ratio: 10.53330242 },
    },
  ],
  refusals: [
    {
      inputs: { bore: 4, stroke: 3.5, chamber: 20, gasket: 0.04, piston: -50 },
      message: 'fill the whole chamber',
    },
  ],
});
