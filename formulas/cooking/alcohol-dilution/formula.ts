import { check, defineFormula, f, solve } from 'formulast';

// OIML R 22 density of ethanol and water at 20 °C, in kg/m³, by mass fraction.
const A = [
  998.20123, -192.9769495, 389.1238958, -1668.103923, 13522.15441, -88292.78388, 306287.4042,
  -613838.1234, 747017.2998, -547846.1354, 223446.0334, -39032.85426,
];
const density = (p: number) => A.reduceRight((acc, c) => acc * p + c, 0);
const ETHANOL = density(1);

/** Mass fraction of ethanol for a strength by volume. */
const massFraction = (q: number) =>
  q <= 0 ? 0 : q >= 1 ? 1 : (solve((p) => (p * density(p)) / ETHANOL - q, 0, 1) ?? 0);

const UNITS = {
  ml: { label: 'Milliliters', unit: 'mL', ml: 1, decimals: 0 },
  l: { label: 'Liters', unit: 'L', ml: 1000, decimals: 3 },
  floz: { label: 'US fluid ounces', unit: 'fl oz', ml: 29.5735295625, decimals: 2 },
  gal: { label: 'US gallons', unit: 'gal', ml: 3785.411784, decimals: 3 },
};
const byUnit = {
  unit: Object.fromEntries(
    Object.entries(UNITS).map(([k, u]) => [k, { unit: u.unit, decimals: u.decimals }]),
  ),
};

export default defineFormula({
  title: 'Alcohol dilution',
  summary: 'Works out how much water or spirit to add to reach a target alcohol strength.',
  about:
    'Use this to bring a cask-strength spirit down to bottling strength, fortify a wine, or blend two spirits. Leave the added liquid at 0% for water, or enter the strength of whatever you are mixing in. Alcohol and water shrink slightly when mixed, by up to about 3.5%, so simple proportion calls for too little water. The calculation balances mass using the international alcoholometric tables at 20 °C. Those tables describe pure ethanol and water; sugar in liqueurs and wine shifts the result, so measure the finished strength when it matters.',
  tags: [
    'alcohol dilution',
    'proofing',
    'abv',
    'dilute spirits',
    'fortify wine',
    'blending spirits',
    'proof',
    'how much water to dilute alcohol',
  ],
  equation:
    'strength by volume = p × ρ(p) ÷ ρ(ethanol)\nadded mass = start mass × (p start − p target) ÷ (p target − p added)\nfinal volume = total alcohol ÷ target strength\nUS proof = 2 × ABV',
  sources: [
    {
      title: 'OIML R 22 (1975), International Alcoholometric Tables',
      url: 'https://www.oiml.org/en/files/pdf_r/r022-e75.pdf',
    },
  ],
  inputs: {
    unit: f.choice({
      label: 'Volume unit',
      default: 'ml',
      options: {
        ml: UNITS.ml.label,
        l: UNITS.l.label,
        floz: UNITS.floz.label,
        gal: UNITS.gal.label,
      },
    }),
    volume: f.number({
      label: 'Starting volume',
      unit: 'mL',
      min: 0.01,
      max: 100000,
      follows: { unit: { l: { unit: 'L' }, floz: { unit: 'fl oz' }, gal: { unit: 'gal' } } },
    }),
    strength: f.percent({ label: 'Starting strength (ABV)', min: 0, max: 100 }),
    target: f.percent({ label: 'Target strength (ABV)', min: 0.5, max: 99 }),
    added: f.percent({
      label: 'Strength of liquid added',
      min: 0,
      max: 100,
      default: 0,
      help: 'Leave at 0 for water, or enter the strength of a spirit or weaker blend.',
    }),
    contraction: f.boolean({
      label: 'Account for volume contraction',
      default: true,
      advanced: true,
      help: 'Turn off for simple proportion, which treats volumes as additive.',
    }),
  },
  outputs: {
    toAdd: f.number({ label: 'Volume to add', unit: 'mL', decimals: 0, follows: byUnit }),
    finalVolume: f.number({ label: 'Final volume', unit: 'mL', decimals: 0, follows: byUnit }),
    addMass: f.optional(
      f.number({
        label: 'Weight to add',
        unit: 'g',
        decimals: 0,
        follows: { unit: { l: { unit: 'kg', decimals: 3 }, gal: { unit: 'kg', decimals: 3 } } },
      }),
    ),
    shrinkage: f.optional(
      f.number({
        label: 'Volume lost to contraction',
        unit: 'mL',
        decimals: 1,
        follows: {
          unit: {
            l: { unit: 'L', decimals: 3 },
            floz: { unit: 'fl oz', decimals: 2 },
            gal: { unit: 'gal', decimals: 3 },
          },
        },
      }),
    ),
    alcohol: f.number({
      label: 'Pure alcohol in the result',
      unit: 'mL',
      decimals: 0,
      follows: byUnit,
    }),
    proof: f.number({ label: 'US proof of the result', decimals: 1 }),
  },
  compute: ({ unit, volume, strength, target, added, contraction }) => {
    check(strength !== target, 'The starting liquid is already at the target strength.', 'target');
    check(
      (strength - target) * (target - added) > 0,
      target < strength
        ? 'To dilute, the added liquid must be weaker than the target.'
        : 'To strengthen, the added liquid must be stronger than the target.',
      'added',
    );
    const [a, t, b] = [strength / 100, target / 100, added / 100];
    let toAdd = (volume * (a - t)) / (t - b);
    let finalVolume = volume + toAdd;
    let addMass: number | null = null;
    let shrinkage: number | null = null;
    if (contraction) {
      const [pa, pt, pb] = [massFraction(a), massFraction(t), massFraction(b)];
      const mass = (volume * density(pa) * (pa - pt)) / (pt - pb);
      toAdd = mass / density(pb);
      finalVolume = (volume * a + toAdd * b) / t;
      shrinkage = Math.max(0, volume + toAdd - finalVolume);
      const grams = (mass * UNITS[unit].ml) / 1000;
      addMass = unit === 'l' || unit === 'gal' ? grams / 1000 : grams;
    }
    return {
      toAdd,
      finalVolume,
      addMass,
      shrinkage,
      alcohol: finalVolume * t,
      proof: target * 2,
    };
  },
  examples: [
    {
      title: 'Cask strength to 40%',
      inputs: { volume: 500, strength: 60, target: 40 },
      outputs: { toAdd: 256.939, finalVolume: 750, addMass: 256.477, shrinkage: 6.939, proof: 80 },
      tolerance: 0.002,
    },
    {
      title: 'Published example: 96% to 70%',
      inputs: { volume: 72.9167, strength: 96, target: 70 },
      outputs: { toAdd: 29.74, finalVolume: 100, addMass: 29.68, shrinkage: 2.65 },
      tolerance: 0.01,
    },
    {
      title: 'Fortifying wine',
      inputs: { unit: 'l', volume: 1, strength: 12, target: 18, added: 95 },
      outputs: { toAdd: 0.0765, finalVolume: 1.0704, addMass: 0.0621 },
      tolerance: 0.0001,
    },
    {
      title: 'Blending two spirits',
      inputs: { volume: 1000, strength: 65, target: 45, added: 40 },
      outputs: { toAdd: 4069.789, finalVolume: 5062.035 },
      tolerance: 0.01,
    },
    {
      title: 'Simple proportion in fluid ounces',
      inputs: { unit: 'floz', volume: 20, strength: 60, target: 40, contraction: false },
      outputs: { toAdd: 10, finalVolume: 30, addMass: null, alcohol: 12 },
    },
    {
      title: 'One gallon batch',
      inputs: { unit: 'gal', volume: 1, strength: 80, target: 60 },
      outputs: { toAdd: 0.35347, finalVolume: 1.33333 },
      tolerance: 0.0002,
    },
  ],
  refusals: [
    { inputs: { volume: 500, strength: 40, target: 50 }, message: 'stronger than the target' },
  ],
});
