import { defineFormula, f } from 'formulast';
import { given, measure, result, unitsField } from '../_shared/shop';

const DM2_PER_FT2 = 9.290304;
/** A·min/dm² per µm, converted exactly from 720 A·min/ft² per mil. */
const K_METRIC = 720 / DM2_PER_FT2 / 25.4;

export default defineFormula({
  title: 'Anodizing time',
  summary: 'Works out the current and time for an anodized coating on aluminum by the 720 rule.',
  about:
    'The 720 rule says it takes 720 amp-minutes per square foot to grow one mil (0.001 in) of anodic oxide. Give any two of thickness, current density, and time. Metric results use the exact conversion, 3.051 A·min/dm² per µm; the rounded “3.12 rule” gives times about 2% longer. Count every exposed surface, including bare aluminum racks. The rule assumes constant current in sulfuric acid, for Type II and Type III coatings, and fits most 5000, 6000, and 7000 series alloys. High-copper 2000 series alloys can depart from it. Oxide grown during the current ramp is left out. The thickness is the whole oxide layer, part of which grows into the metal.',
  tags: [
    '720 rule',
    'anodizing',
    'anodising',
    'hardcoat',
    'current density',
    'asf',
    'aluminum finishing',
    'how long to anodize',
  ],
  equation:
    'minutes = 720 × mils ÷ A/ft²\nminutes = 3.051 × µm ÷ A/dm²\ncurrent = current density × area',
  sources: [
    {
      title: 'Products Finishing: How to Apply the 720 Rule to Current Density Anodizing',
      url: 'https://www.pfonline.com/articles/how-to-apply-the-720-rule-to-current-density-anodizing',
    },
    {
      title: 'Products Finishing: Calculating Anodizing Rate for Type II and Type III Coatings',
      url: 'https://www.pfonline.com/articles/calculating-anodizing-rate-for-type-ii-and-type-iii-coatings',
    },
  ],
  inputs: {
    units: unitsField('Metric (µm, dm²)', 'US (mil, ft²)'),
    area: measure('Surface area', ['dm²', 'ft²', DM2_PER_FT2], 0.01, 100000, {
      help: '1 dm² = 100 cm²; 1 ft² = 144 in².',
    }),
    thickness: f.optional(
      measure('Coating thickness', ['µm', 'mil', 25.4], 0.5, 250, {
        help: 'Fill in any two of thickness, current density, and time.',
      }),
    ),
    density: f.optional(measure('Current density', ['A/dm²', 'A/ft²', 1 / DM2_PER_FT2], 0.1, 20)),
    minutes: f.optional(f.number({ label: 'Time', unit: 'min', min: 0.1, max: 10000 })),
  },
  solve: { inputs: ['thickness', 'density', 'minutes'], count: 2 },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Solved' }),
    time: f.number({ label: 'Anodizing time', unit: 'min', decimals: 1 }),
    current: f.number({ label: 'Current setting', unit: 'A', decimals: 2 }),
    coating: result('Coating thickness', 'µm', 'mil', 1, 2),
    cd: result('Current density', 'A/dm²', 'A/ft²', 2, 1),
    charge: f.number({ label: 'Charge passed', unit: 'A·h', decimals: 2 }),
  },
  compute: ({ units, area, thickness, density, minutes }) => {
    given(
      2,
      [thickness, density, minutes],
      'Give exactly two of thickness, current density, and time.',
    );
    const k = units === 'us' ? 720 : K_METRIC;
    const time = minutes ?? (k * thickness!) / density!;
    const coating = thickness ?? (density! * time) / k;
    const cd = density ?? (k * coating) / time;
    const current = cd * area;
    return {
      lead: minutes === null ? 'time' : thickness === null ? 'coating' : 'cd',
      time,
      current,
      coating,
      cd,
      charge: (current * time) / 60,
    };
  },
  examples: [
    {
      title: '15 µm decorative coating',
      inputs: { area: 10, thickness: 15, density: 1.5 },
      outputs: { time: 30.51187205, current: 15, coating: 15.0, cd: 1.5, charge: 7.627968012 },
    },
    {
      title: '1 mil at 24 A/ft²',
      inputs: { units: 'us', area: 2.5, thickness: 1, density: 24 },
      outputs: { time: 30, current: 60, coating: 1, cd: 24, charge: 30 },
    },
    {
      title: 'Thickness after 40 minutes',
      inputs: { units: 'us', area: 0.5, density: 18, minutes: 40 },
      outputs: { time: 40, current: 9, coating: 1, cd: 18, charge: 6 },
    },
    {
      title: 'Current density for 50 µm hardcoat',
      inputs: { area: 4, thickness: 50, minutes: 60 },
      outputs: {
        time: 60,
        current: 10.17062402,
        coating: 50,
        cd: 2.542656004,
        charge: 10.17062402,
      },
    },
  ],
  refusals: [{ inputs: { area: 1, thickness: 10 }, message: 'exactly two' }],
});
