import { defineFormula, f } from 'formulast';
import { KG_PER_LB, per, sexChoice, systemField } from '../_shared/fitness';

const GOALS = {
  gentleLoss: ['Gentle loss (250 kcal less)', -250],
  loss: ['Steady loss (500 kcal less)', -500],
  fasterLoss: ['Faster loss (750 kcal less)', -750],
  maintain: ['Maintain', 0],
  gentleGain: ['Gentle gain (250 kcal more)', 250],
  gain: ['Steady gain (500 kcal more)', 500],
} as const;
type G = keyof typeof GOALS;
const KCAL_PER_KG = 7700;

export default defineFormula({
  title: 'Daily calorie target',
  summary:
    'Suggests a daily calorie intake for gradual weight loss or gain, starting from maintenance calories.',
  about:
    'Start from the calories that hold your weight steady, which the daily energy expenditure formula estimates. Clinical guidance for adults losing weight uses a deficit of 500 to 750 kcal a day, so this caps the deficit at 750 and keeps intake at or above 1,200 kcal for women and 1,500 for men. Gain is capped at 500 kcal a day. The weekly change uses the rough rule of 7,700 kcal per kilogram (3,500 per pound). Real change slows over time as the body adapts, so adjust from your trend over several weeks.',
  tags: [
    'calorie deficit',
    'calories to lose weight',
    'calorie surplus',
    'how many calories should i eat',
    'cutting calories',
    'bulking calories',
    'weight loss',
    'tdee',
    'maintenance calories',
    'calories',
  ],
  equation:
    'target = maintenance ± adjustment, no lower than 1,200 kcal (women) or 1,500 kcal (men)\nweekly change (kg) ≈ adjustment × 7 ÷ 7,700',
  sources: [
    {
      title:
        'Jensen et al. (2014), 2013 AHA/ACC/TOS guideline for the management of overweight and obesity in adults',
      url: 'https://doi.org/10.1161/01.cir.0000437739.71477.ee',
    },
    {
      title: 'Hall et al. (2011), Quantification of the effect of energy imbalance on bodyweight',
      url: 'https://doi.org/10.1016/S0140-6736(11)60812-X',
    },
  ],
  caution:
    'A rough estimate for healthy adults, not for pregnancy or anyone with a history of disordered eating. Talk to a doctor or dietitian before changing how you eat.',
  inputs: {
    maintenance: f.number({
      label: 'Maintenance calories',
      unit: 'kcal/day',
      min: 1000,
      max: 6000,
      help: 'Your total daily energy expenditure.',
    }),
    sex: sexChoice(),
    goal: f.choice<G>({
      label: 'Goal',
      default: 'loss',
      options: Object.fromEntries(Object.entries(GOALS).map(([k, v]) => [k, v[0]])) as Record<
        G,
        string
      >,
    }),
    units: systemField(),
  },
  outputs: {
    target: f.number({ label: 'Daily target', unit: 'kcal/day', decimals: 0 }),
    adjustment: f.number({ label: 'Change from maintenance', unit: 'kcal/day', decimals: 0 }),
    share: f.percent({ label: 'Change as a share of maintenance', decimals: 0 }),
    weekly: f.number({ label: 'Expected weekly change', ...per('kg', 'lb'), decimals: 2 }),
    monthly: f.number({ label: 'Expected change over 4 weeks', ...per('kg', 'lb'), decimals: 1 }),
    note: f.optional(f.text({ label: 'Note' })),
    goals: f.table({
      label: 'Every goal',
      columns: {
        name: f.text({ label: 'Goal' }),
        intake: f.number({ label: 'Intake', unit: 'kcal/day', decimals: 0 }),
        change: f.number({ label: 'Per week', ...per('kg', 'lb'), decimals: 2 }),
      },
    }),
  },
  compute: ({ maintenance, sex, goal, units }) => {
    const floor = sex === 'male' ? 1500 : 1200;
    const intake = (g: G) => {
      const d = GOALS[g][1];
      return d < 0 ? Math.max(maintenance + d, Math.min(floor, maintenance)) : maintenance + d;
    };
    const week = (d: number) => (d * 7) / KCAL_PER_KG / (units === 'metric' ? 1 : KG_PER_LB);
    const target = intake(goal);
    const adjustment = target - maintenance;
    const held = adjustment > GOALS[goal][1];
    return {
      target,
      adjustment,
      share: (adjustment / maintenance) * 100,
      weekly: week(adjustment),
      monthly: week(adjustment) * 4,
      note: !held
        ? null
        : maintenance <= floor
          ? `Maintenance is already at or below ${floor} kcal, so no deficit is suggested. Ask a doctor or dietitian for advice.`
          : `Held at ${floor} kcal, the usual lower limit without medical supervision.`,
      goals: (Object.keys(GOALS) as G[]).map((g) => ({
        name: GOALS[g][0],
        intake: intake(g),
        change: week(intake(g) - maintenance),
      })),
    };
  },
  examples: [
    {
      title: 'Steady loss',
      inputs: { maintenance: 2200, sex: 'female' },
      outputs: { target: 1700, adjustment: -500, weekly: -0.4545454545, monthly: -1.818181818 },
    },
    {
      title: 'Faster loss in pounds',
      inputs: { maintenance: 2800, sex: 'male', goal: 'fasterLoss', units: 'imperial' },
      outputs: { target: 2050, weekly: -1.503151788 },
    },
    {
      title: 'Held at the lower limit',
      inputs: { maintenance: 1600, sex: 'female' },
      outputs: { target: 1200, adjustment: -400 },
    },
    {
      title: 'Maintenance below the limit',
      inputs: { maintenance: 1400, sex: 'male' },
      outputs: { target: 1400, adjustment: 0 },
    },
    {
      title: 'Gentle gain',
      inputs: { maintenance: 2500, sex: 'male', goal: 'gentleGain' },
      outputs: { target: 2750, share: 10 },
    },
  ],
});
