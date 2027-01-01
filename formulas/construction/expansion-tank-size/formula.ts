import { check, defineFormula, f } from 'formulast';
import { M, unitsInput } from '../_shared/measures';

/** Density of water in kg/m³ at t °C (Kell, 1975). */
function density(t: number) {
  return (
    (999.83952 +
      t *
        (16.945176 +
          t * (-7.9870401e-3 + t * (-46.170461e-6 + t * (105.56302e-9 - t * 280.54253e-12))))) /
    (1 + 16.87985e-3 * t)
  );
}

export default defineFormula({
  title: 'Expansion tank size',
  summary: 'Sizes a diaphragm expansion tank for a closed water heater or heating system.',
  about:
    'Water expands as it heats, and in a closed system an expansion tank has to absorb the extra volume before the relief valve opens. The expansion comes from the change in water density. The acceptance factor is the share of the tank that can take that water between the cold fill pressure and the highest pressure you allow, assuming the precharge matches the fill pressure. Some makers use a slightly lower net expansion that credits the pipes for expanding too; enter their figure to match them. Glycol mixes expand more than plain water.',
  tags: [
    'expansion tank',
    'expansion vessel',
    'thermal expansion',
    'water heater',
    'hydronic heating',
    'acceptance volume',
    'boiler',
    'plumbing',
    'what size expansion tank',
  ],
  equation:
    'expansion = density cold ÷ density hot − 1\nacceptance volume = system volume × expansion\nacceptance factor = 1 − (fill + atmosphere) ÷ (maximum + atmosphere)\ntank volume = acceptance volume ÷ acceptance factor',
  sources: [
    {
      title: 'Amtrol, Therm-X-Trol expansion tank sizing',
      url: 'https://www.amtrol.com/wp-content/uploads/2019/06/9017-112-03_19-MC10007-Sizing-TXT.pdf',
    },
    {
      title:
        'G. S. Kell (1975), Density, thermal expansivity, and compressibility of liquid water, J. Chem. Eng. Data 20',
    },
  ],
  caution:
    'An estimate for plain water. Confirm the size, pressure rating, and precharge with the tank maker’s sizing data and local code, and keep a working relief valve.',
  inputs: {
    units: unitsInput('L, bar', 'gal, psi'),
    volume: M.liters.need('Water in the system', 1, 1000000, {
      help: 'Heater or boiler plus piping.',
    }),
    cold: M.temp.def('Cold fill temperature', 10, 40, 0, 60, { us: [33, 140] }),
    hot: M.temp.def('Highest water temperature', 60, 140, 20, 110, { us: [70, 230] }),
    fill: M.bar.def('Cold fill pressure', 3, 50, 0.2, 20, {
      us: [3, 300],
      help: 'Supply pressure for a water heater, or fill pressure for a heating loop.',
    }),
    max: M.bar.def('Highest allowed pressure', 6, 125, 0.5, 25, {
      us: [8, 350],
      help: 'Keep this below the relief valve setting.',
    }),
    override: f.optional(
      f.percent({
        label: 'Expansion from a maker’s table',
        min: 0.01,
        max: 20,
        advanced: true,
        help: 'Optional. Replaces the calculated expansion of water.',
      }),
    ),
  },
  outputs: {
    tank: M.liters.out('Minimum total tank volume', 1),
    accept: M.liters.out('Acceptance volume needed', 2),
    expansion: f.percent({ label: 'Expansion', decimals: 2 }),
    factor: f.percent({ label: 'Acceptance factor', decimals: 1 }),
  },
  compute: (i) => {
    const u = i.units;
    const c = M.temp.si(i.cold, u);
    const h = M.temp.si(i.hot, u);
    check(h > c, 'The hot temperature must be above the cold fill temperature.', 'hot');
    const p1 = M.bar.si(i.fill, u);
    const p2 = M.bar.si(i.max, u);
    check(p2 > p1, 'The highest pressure must be above the fill pressure.', 'max');
    const e = i.override === null ? density(c) / density(h) - 1 : i.override / 100;
    const k = 1 - (p1 + 1.01325) / (p2 + 1.01325);
    const a = i.volume * e;
    return { tank: a / k, accept: a, expansion: e * 100, factor: k * 100 };
  },
  examples: [
    {
      title: '200 L water heater',
      inputs: { volume: 200 },
      outputs: { tank: 7.8468, accept: 3.3565, expansion: 1.6783, factor: 42.7762 },
      tolerance: 0.0001,
    },
    {
      title: 'Amtrol example with net expansion',
      inputs: { units: 'imperial', volume: 240, hot: 150, fill: 60, override: 1.79 },
      outputs: { tank: 9.233, accept: 4.296, factor: 46.528 },
      tolerance: 0.002,
    },
    {
      title: 'Same system, full water expansion',
      inputs: { units: 'imperial', volume: 240, hot: 150, fill: 60 },
      outputs: { tank: 10.376, accept: 4.8277, expansion: 2.0115 },
      tolerance: 0.002,
    },
    {
      title: '150 L heating loop',
      inputs: { volume: 150, hot: 80, fill: 1.5, max: 2.7 },
      outputs: { tank: 13.3267, accept: 4.3067 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { volume: 200, fill: 4, max: 3 }, message: 'above the fill' }],
});
