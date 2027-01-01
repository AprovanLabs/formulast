import { check, defineFormula, f } from 'formulast';
import { clock, KM_PER_MILE, length, RACES, raceField, raceKm, readTime } from '../_shared/time';

const custom = (label: string, race: string) =>
  f.optional(f.number({ label, ...length, min: 0.8, max: 100, when: { [race]: 'custom' } }));

export default defineFormula({
  title: 'Race time prediction',
  summary: 'Predicts your finish time at another distance from a recent race result.',
  about:
    'Peter Riegel found that endurance times grow a little faster than distance, because runners slow down as races get longer. The usual exponent of 1.06 assumes you have trained properly for the target distance. Predictions from a 5K to a marathon often come out optimistic for recreational runners, and a higher exponent such as 1.08 is more cautious. The method was fitted to efforts of roughly 4 minutes to 4 hours.',
  tags: [
    'riegel',
    'race predictor',
    'marathon',
    'half marathon',
    'running',
    'pace',
    '5k',
    '10k',
    'how fast can i run a marathon',
  ],
  equation: 'T₂ = T₁ × (D₂ ÷ D₁)^1.06',
  sources: [
    {
      title: 'Riegel (1981), Athletic records and human endurance, American Scientist 69:285–290',
      url: 'https://rrtc.net/Articles/ARHE.pdf',
    },
  ],
  caution:
    'A rough guide that assumes adequate training for the distance. Conditions and fitness on the day matter.',
  inputs: {
    known: raceField('Race you ran', 'k10'),
    knownDistance: custom('Distance you ran', 'known'),
    time: f.text({ label: 'Your time', maxLength: 12, help: 'h:mm:ss or mm:ss.' }),
    target: raceField('Race to predict', 'half'),
    targetDistance: custom('Distance to predict', 'target'),
    units: f.choice({
      label: 'Units for pace and other distances',
      default: 'km',
      options: { km: 'Kilometers', mi: 'Miles' },
    }),
    exponent: f.number({
      label: 'Fatigue exponent',
      min: 1,
      max: 1.2,
      step: 0.01,
      default: 1.06,
      advanced: true,
    }),
  },
  outputs: {
    predicted: f.text({ label: 'Predicted time' }),
    predictedPace: f.text({ label: 'Predicted pace' }),
    knownPace: f.text({ label: 'Pace of the race you ran' }),
    predictions: f.table({
      label: 'Other distances',
      columns: {
        race: f.text({ label: 'Race' }),
        finish: f.text({ label: 'Time' }),
        perKm: f.text({ label: 'Per km' }),
        perMile: f.text({ label: 'Per mile' }),
      },
    }),
  },
  compute: ({ known, time, target, units, knownDistance, targetDistance, exponent }) => {
    const k = units === 'km' ? 1 : KM_PER_MILE;
    const d1 = raceKm(known, knownDistance, k, 'knownDistance');
    const d2 = raceKm(target, targetDistance, k, 'targetDistance');
    const t1 = readTime(time, 'time', 'your time');
    check(t1 / d1 >= 120 && t1 / d1 <= 1800, 'That time looks off for the distance.', 'time');
    const at = (d: number) => t1 * (d / d1) ** exponent;
    const t2 = at(d2);
    return {
      predicted: clock(t2),
      predictedPace: `${clock((t2 / d2) * k)} /${units}`,
      knownPace: `${clock((t1 / d1) * k)} /${units}`,
      predictions: Object.values(RACES).map(([race, d]) => ({
        race,
        finish: clock(at(d)),
        perKm: clock(at(d) / d),
        perMile: clock((at(d) / d) * KM_PER_MILE),
      })),
    };
  },
  examples: [
    {
      title: '45-minute 10K to a half',
      inputs: { time: '45:00' },
      outputs: {
        predicted: '1:39:17',
        predictedPace: '4:42 /km',
        knownPace: '4:30 /km',
        predictions: [{}, { finish: '21:35' }, { finish: '45:00' }, {}, {}, { finish: '3:27:01' }],
      },
    },
    {
      title: '20-minute 5K to a marathon',
      inputs: { known: 'k5', time: '20:00', target: 'marathon', units: 'mi' },
      outputs: { predicted: '3:11:49', predictedPace: '7:19 /mi' },
    },
    {
      title: 'Cautious exponent',
      inputs: { known: 'half', time: '1:50:00', target: 'marathon', exponent: 1.08 },
      outputs: { predicted: '3:52:33', predictedPace: '5:31 /km' },
    },
    {
      title: 'From 8 km to 16 km',
      inputs: {
        known: 'custom',
        knownDistance: 8,
        time: '40:00',
        target: 'custom',
        targetDistance: 16,
      },
      outputs: { predicted: '1:23:24', knownPace: '5:00 /km' },
    },
  ],
  refusals: [{ inputs: { time: '45:00', target: 'custom' }, message: 'Enter the distance' }],
});
