import { check, defineFormula, f } from 'formulast';
import { per, toKg } from '../_shared/fitness';

export default defineFormula({
  title: 'Macronutrient split',
  summary: 'Splits a daily calorie target into grams of protein, carbohydrate, and fat.',
  about:
    'Set protein from body weight and let carbohydrate fill in after fat, or split calories by percentage. For most people who exercise, sports nutrition guidance puts protein at 1.4 to 2.0 g per kilogram of body weight a day. General dietary guidance for adults gives 10 to 35% of calories from protein, 20 to 35% from fat, and 45 to 65% from carbohydrate, with a protein allowance of 0.8 g per kilogram. Protein and carbohydrate supply about 4 kcal per gram and fat about 9. At higher body weights, protein scaled from total weight can overshoot, so a lower figure or a goal weight is often used.',
  tags: [
    'macros',
    'macro calculator',
    'protein calculator',
    'how much protein do i need',
    'macronutrients',
    'protein intake',
    'carbs',
    'iifym',
    'nutrition',
    'grams of protein',
  ],
  equation:
    'protein (g) = body weight (kg) × g per kg\nfat (g) = calories × fat share ÷ 9\ncarbohydrate (g) = remaining calories ÷ 4',
  sources: [
    {
      title: 'Jäger et al. (2017), ISSN position stand: protein and exercise',
      url: 'https://doi.org/10.1186/s12970-017-0177-8',
    },
    {
      title:
        'Institute of Medicine (2005), Dietary Reference Intakes for energy and macronutrients',
      url: 'https://doi.org/10.17226/10490',
    },
  ],
  caution:
    'General guidance for healthy adults. Ask a doctor or dietitian if you have kidney disease, diabetes, or another condition that affects your diet.',
  inputs: {
    calories: f.number({ label: 'Daily calories', unit: 'kcal', min: 1000, max: 8000 }),
    method: f.choice({
      label: 'Split by',
      default: 'weight',
      options: { weight: 'Protein per body weight', percent: 'Percentages' },
    }),
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric', imperial: 'Imperial' },
      when: { method: 'weight' },
    }),
    weight: f.optional(
      f.number({
        label: 'Body weight',
        ...per('kg', 'lb'),
        min: 30,
        max: 660,
        when: { method: 'weight' },
      }),
    ),
    perKg: f.number({
      label: 'Protein per kg of body weight',
      unit: 'g/kg',
      min: 0.5,
      max: 3,
      step: 0.1,
      default: 1.6,
      when: { method: 'weight' },
      help: '1.6 g/kg is about 0.73 g per pound.',
    }),
    proteinPct: f.percent({
      label: 'Protein',
      min: 5,
      max: 60,
      default: 25,
      when: { method: 'percent' },
    }),
    carbPct: f.percent({
      label: 'Carbohydrate',
      min: 0,
      max: 80,
      default: 45,
      when: { method: 'percent' },
    }),
    fatPct: f.percent({ label: 'Fat', min: 10, max: 80, default: 30 }),
    meals: f.integer({ label: 'Meals per day', min: 1, max: 10, default: 3 }),
  },
  outputs: {
    protein: f.number({ label: 'Protein', unit: 'g', decimals: 0 }),
    carbs: f.number({ label: 'Carbohydrate', unit: 'g', decimals: 0 }),
    fat: f.number({ label: 'Fat', unit: 'g', decimals: 0 }),
    note: f.optional(f.text({ label: 'Note' })),
    breakdown: f.table({
      label: 'Breakdown',
      columns: {
        macro: f.text({ label: 'Nutrient' }),
        grams: f.number({ label: 'Per day', unit: 'g', decimals: 0 }),
        perMeal: f.number({ label: 'Per meal', unit: 'g', decimals: 0 }),
        kcal: f.number({ label: 'Energy', unit: 'kcal', decimals: 0 }),
        share: f.percent({ label: 'Share', decimals: 0 }),
      },
    }),
  },
  compute: ({ calories, method, units, weight, perKg, proteinPct, carbPct, fatPct, meals }) => {
    const fatK = (calories * fatPct) / 100;
    let proK: number;
    const notes: string[] = [];
    if (method === 'weight') {
      check(weight !== null, 'Enter your body weight.', 'weight');
      const kg = toKg(weight, units);
      proK = kg * perKg * 4;
      if (perKg < 0.8)
        notes.push(
          `Protein is below the adult allowance of 0.8 g/kg (${Math.round(kg * 0.8)} g a day).`,
        );
      check(
        proK + fatK <= calories,
        'Protein and fat use more than the whole calorie target. Lower one of them.',
        'perKg',
      );
    } else {
      const total = proteinPct + carbPct + fatPct;
      check(
        Math.abs(total - 100) < 0.01,
        `The three shares add up to ${+total.toFixed(2)}%. Make them total 100%.`,
        'carbPct',
      );
      proK = (calories * proteinPct) / 100;
    }
    const carbK = Math.max(0, calories - proK - fatK);
    const row = (macro: string, kcal: number, k: number) => ({
      macro,
      grams: kcal / k,
      perMeal: kcal / k / meals,
      kcal,
      share: (kcal / calories) * 100,
    });
    if (proK / calories < 0.1 - 1e-9)
      notes.push('Protein is below the usual 10% minimum for adults.');
    if (fatPct < 20) notes.push('Fat is below the usual 20% minimum for adults.');
    if (proK / calories > 0.35)
      notes.push('Protein is above 35% of calories, the top of the usual range.');
    return {
      protein: proK / 4,
      carbs: carbK / 4,
      fat: fatK / 9,
      note: notes.length ? notes.join(' ') : null,
      breakdown: [row('Protein', proK, 4), row('Carbohydrate', carbK, 4), row('Fat', fatK, 9)],
    };
  },
  examples: [
    {
      title: 'Protein from body weight',
      inputs: { calories: 2200, weight: 75 },
      outputs: { protein: 120.0, carbs: 265.0, fat: 73.33333333 },
    },
    {
      title: 'Weight in pounds',
      inputs: { calories: 2600, units: 'imperial', weight: 180, perKg: 1.8, fatPct: 25 },
      outputs: { protein: 146.9639279, carbs: 340.5360721, fat: 72.22222222 },
    },
    {
      title: 'Split by percentage',
      inputs: {
        calories: 2000,
        method: 'percent',
        proteinPct: 30,
        carbPct: 40,
        fatPct: 30,
        meals: 4,
      },
      outputs: {
        protein: 150,
        carbs: 200,
        fat: 66.66666667,
        breakdown: [{ perMeal: 37.5 }, { kcal: 800 }, { share: 30 }],
      },
    },
    {
      title: 'Low protein for body weight',
      inputs: { calories: 2000, weight: 80, perKg: 0.5 },
      outputs: {
        protein: 40,
        note: 'Protein is below the adult allowance of 0.8 g/kg (64 g a day). Protein is below the usual 10% minimum for adults.',
      },
    },
    {
      title: 'Low protein share',
      inputs: { calories: 2000, method: 'percent', proteinPct: 5, carbPct: 65, fatPct: 30 },
      outputs: { protein: 25, note: 'Protein is below the usual 10% minimum for adults.' },
    },
  ],
  refusals: [
    { inputs: { calories: 2000, method: 'percent', proteinPct: 40 }, message: 'total 100%' },
    { inputs: { calories: 1000, weight: 120, perKg: 2 }, message: 'whole calorie target' },
  ],
});
