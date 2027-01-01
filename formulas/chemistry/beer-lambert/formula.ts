import { check, defineFormula, f, steps } from 'formulast';

export default defineFormula({
  title: 'Beer–Lambert law',
  summary: 'Uses the Beer–Lambert law to find concentration, absorbance, or molar absorptivity.',
  about:
    'The light a clear solution absorbs grows in step with its concentration and the distance the light travels through it. Fill in two of absorbance, concentration, and molar absorptivity. Absorptivity depends on the substance and the wavelength. The law holds for dilute solutions; readings much above 1 to 2 often fall short of it, so dilute strong samples.',
  tags: [
    'beer lambert',
    'beer-lambert law',
    'beers law',
    'absorbance',
    'transmittance',
    'spectrophotometry',
    'extinction coefficient',
    'concentration from absorbance',
  ],
  equation: 'A = ε·l·c\nT = 10^(−A)',
  headline: 'solved',
  solve: { inputs: ['absorbance', 'concentration', 'absorptivity'], count: 2 },
  inputs: {
    absorbance: f.optional(f.number({ label: 'Absorbance', min: 0, max: 10 })),
    concentration: f.optional(
      f.number({ label: 'Concentration', unit: 'µmol/L', min: 0, max: 1e8 }),
    ),
    absorptivity: f.optional(
      f.number({
        label: 'Molar absorptivity',
        unit: 'L/(mol·cm)',
        min: 1e-3,
        max: 1e8,
      }),
    ),
    path: f.number({ label: 'Path length', unit: 'cm', min: 0.001, max: 1000, default: 1 }),
  },
  outputs: {
    c: f.number({ label: 'Concentration', unit: 'µmol/L' }),
    a: f.number({ label: 'Absorbance', decimals: 3 }),
    epsilon: f.number({ label: 'Molar absorptivity', unit: 'L/(mol·cm)' }),
    transmittance: f.percent({ label: 'Light transmitted', decimals: 2 }),
    solved: f.text({ label: 'Solved for' }),
    curve: f.table({
      label: 'Calibration line',
      columns: {
        c: f.number({ label: 'Concentration', unit: 'µmol/L' }),
        a: f.number({ label: 'Absorbance', decimals: 3 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'c',
    y: ['a'],
    title: 'Absorbance against concentration',
  },
  compute: ({ absorbance, concentration, absorptivity, path }) => {
    check(
      [absorbance, concentration, absorptivity].filter((x) => x === null).length === 1,
      'Fill in two of absorbance, concentration, and absorptivity.',
    );
    let a = absorbance ?? 0;
    let c = concentration ?? 0;
    let e = absorptivity ?? 0;
    let solved = 'c';
    if (concentration === null) c = (a / (e * path)) * 1e6;
    else if (absorbance === null) [a, solved] = [(e * path * c) / 1e6, 'a'];
    else {
      check(c > 0 && a > 0, 'Absorptivity needs an absorbance and a concentration above zero.');
      [e, solved] = [(a * 1e6) / (c * path), 'epsilon'];
    }
    const top = c > 0 ? c * 2 : 1e6 / (e * path);
    return {
      c,
      a,
      epsilon: e,
      transmittance: 100 * 10 ** -a,
      solved,
      curve: steps(0, top, 11).map((x) => ({ c: x, a: (e * path * x) / 1e6 })),
    };
  },
  examples: [
    {
      title: 'Measuring a colored solution',
      inputs: { absorbance: 0.45, absorptivity: 6000 },
      outputs: { c: 75, transmittance: 35.4813 },
      tolerance: 0.0001,
    },
    {
      title: 'Expected absorbance',
      inputs: { concentration: 40, absorptivity: 15000 },
      outputs: { a: 0.6, transmittance: 25.1189 },
      tolerance: 0.0001,
    },
    {
      title: 'Finding absorptivity',
      inputs: { absorbance: 1, concentration: 100, path: 2 },
      outputs: { epsilon: 5000, transmittance: 10 },
    },
  ],
  refusals: [{ inputs: { absorbance: 1 }, message: 'two of' }],
});
