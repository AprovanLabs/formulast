import { check, defineFormula, f } from 'formulast';
import { bodyKg, KJ_PER_KCAL, massUnits, weightField } from '../_shared/body';

// [label, MET, 2024 Adult Compendium code]
const ACTIVITIES = {
  walkEasy: ['Walking, easy (4 km/h, 2.5 mph)', 3.0, '17170'],
  walk: ['Walking, moderate (5 km/h, 3 mph)', 3.8, '17190'],
  walkBrisk: ['Walking, brisk (6 km/h, 3.7 mph)', 4.8, '17200'],
  hike: ['Hiking, cross country', 6.0, '17080'],
  jog: ['Jogging, general', 7.5, '12020'],
  run5: ['Running (8 km/h, 5 mph)', 8.5, '12030'],
  run6: ['Running (9.7 km/h, 6 mph)', 9.3, '12050'],
  run7: ['Running (11.3 km/h, 7 mph)', 11.0, '12070'],
  run8: ['Running (12.9 km/h, 8 mph)', 12.0, '12090'],
  bikeEasy: ['Cycling, leisure (under 16 km/h)', 4.0, '01010'],
  bike: ['Cycling, moderate (19–22 km/h)', 8.0, '01030'],
  bikeFast: ['Cycling, fast (22–26 km/h)', 10.0, '01040'],
  swim: ['Swimming laps, relaxed', 5.8, '18240'],
  swimFast: ['Swimming laps, fast', 9.8, '18230'],
  weights: ['Weight training, 8–15 reps', 3.5, '02054'],
  weightsHard: ['Weight training, vigorous', 6.0, '02050'],
  hiit: ['Interval training, moderate', 7.0, '02210'],
  elliptical: ['Elliptical, moderate', 5.0, '02048'],
  row: ['Rowing machine, moderate', 5.0, '02071'],
  rope: ['Jumping rope', 11.0, '02068'],
  yoga: ['Yoga, hatha', 2.3, '02150'],
  yogaPower: ['Yoga, power', 4.0, '02160'],
  soccer: ['Soccer, casual', 7.0, '15610'],
  basketball: ['Basketball, general', 7.5, '15055'],
  tennis: ['Tennis, moderate', 6.8, '15675'],
  ski: ['Downhill skiing, moderate', 6.3, '19160'],
  garden: ['Gardening', 3.8, '08245'],
  clean: ['House cleaning', 3.3, '05030'],
} as const;
type Activity = keyof typeof ACTIVITIES;

const options = Object.fromEntries([
  ...Object.entries(ACTIVITIES).map(([k, [label, met]]) => [k, `${label} · ${met} MET`]),
  ['custom', 'Other, enter a MET value'],
]) as Record<Activity | 'custom', string>;

export default defineFormula({
  title: 'How many calories does this workout burn?',
  summary: 'Estimates calories burned during an activity from its MET value and your weight.',
  about:
    'A MET, or metabolic equivalent, rates an activity against sitting quietly, which counts as 1 MET or about 1 kcal per kilogram each hour. Values here come from the 2024 Adult Compendium of Physical Activities, compiled for adults aged 19 to 59. The total includes energy you would have used anyway, and the net figure leaves that resting share out. Fitness, terrain, and effort can shift the real number considerably.',
  tags: [
    'met',
    'calories burned',
    'exercise',
    'workout',
    'metabolic equivalent',
    'compendium',
    'calories',
    'cardio',
  ],
  equation: 'kcal = MET × weight (kg) × hours\nnet kcal = (MET − 1) × weight (kg) × hours',
  sources: [
    {
      title: 'Herrmann et al. (2024), 2024 Adult Compendium of Physical Activities',
      url: 'https://pacompendium.com/',
    },
  ],
  caution:
    'A rough average for adults. Your own energy use during exercise may be noticeably higher or lower.',
  inputs: {
    activity: f.choice({ label: 'Activity', options, default: 'run5' }),
    minutes: f.number({ label: 'Duration', unit: 'min', min: 1, max: 1440 }),
    units: massUnits(),
    weight: weightField(),
    customMet: f.optional(
      f.number({
        label: 'Custom MET value',
        min: 1,
        max: 25,
        step: 0.1,
        advanced: true,
        help: 'Used when “Other” is chosen.',
      }),
    ),
  },
  outputs: {
    calories: f.number({ label: 'Calories burned', unit: 'kcal', decimals: 0 }),
    net: f.number({ label: 'Above resting', unit: 'kcal', decimals: 0 }),
    perHour: f.number({ label: 'Per hour', unit: 'kcal', decimals: 0 }),
    kilojoules: f.number({ label: 'In kilojoules', unit: 'kJ', decimals: 0 }),
    met: f.number({ label: 'Intensity', unit: 'MET', decimals: 1 }),
    reference: f.text({ label: 'Source of MET value' }),
  },
  compute: ({ activity, minutes, units, weight, customMet }) => {
    const kg = bodyKg(weight, units === 'kg');
    let met: number;
    let reference = 'Your own value';
    if (activity === 'custom') {
      check(customMet !== null, 'Enter a MET value.', 'customMet');
      met = customMet;
    } else {
      met = ACTIVITIES[activity][1];
      reference = `Compendium code ${ACTIVITIES[activity][2]}`;
    }
    const hours = minutes / 60;
    const calories = met * kg * hours;
    return {
      calories,
      net: (met - 1) * kg * hours,
      perHour: met * kg,
      kilojoules: calories * KJ_PER_KCAL,
      met,
      reference,
    };
  },
  examples: [
    {
      title: '30-minute run',
      inputs: { minutes: 30, weight: 70 },
      outputs: { calories: 297.5, net: 262.5, perHour: 595, met: 8.5 },
    },
    {
      title: 'An hour of brisk walking',
      inputs: { activity: 'walkBrisk', minutes: 60, weight: 70 },
      outputs: { calories: 336, kilojoules: 1405.824 },
    },
    {
      title: 'Custom MET in pounds',
      inputs: { activity: 'custom', customMet: 5, minutes: 45, units: 'lb', weight: 200 },
      outputs: { calories: 340.194 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { activity: 'custom', minutes: 30, weight: 70 }, message: 'MET value' }],
});
