import { check, defineFormula, f, round } from 'formulast';
import { clock, KM_PER_MILE, length, readTime } from '../_shared/time';

export default defineFormula({
  title: 'Running pace',
  summary: 'Finds running pace, finish time, or distance when you know the other two.',
  about:
    'Fill in any two of distance, time, and pace, and leave the third blank. Use it to read your pace after a run, to plan the pace a goal time needs, or to see how far an hour at an easy pace takes you. Splits assume you hold the same pace throughout.',
  tags: [
    'pace',
    'running',
    'min per km',
    'min per mile',
    'splits',
    'marathon',
    '5k',
    '10k',
    'jogging',
    'what is my running pace',
  ],
  equation: 'pace = time ÷ distance\nspeed = distance ÷ time',
  caution: 'A planning aid for training. Build up distance and speed gradually.',
  inputs: {
    units: f.choice({
      label: 'Distance unit',
      default: 'km',
      options: { km: 'Kilometers', mi: 'Miles' },
    }),
    distance: f.optional(f.number({ label: 'Distance', ...length, min: 0.1, max: 500 })),
    time: f.optional(f.text({ label: 'Time', maxLength: 12, help: 'h:mm:ss or mm:ss.' })),
    pace: f.optional(
      f.text({
        label: 'Pace per km',
        maxLength: 12,
        help: 'mm:ss.',
        follows: { units: { mi: { label: 'Pace per mile' } } },
      }),
    ),
  },
  outputs: {
    solved: f.text({ label: 'Solved for', help: 'The name of the output worked out.' }),
    pacePerKm: f.text({ label: 'Pace per km' }),
    pacePerMile: f.text({ label: 'Pace per mile' }),
    finishTime: f.text({ label: 'Time' }),
    distanceKm: f.number({ label: 'Distance in km', unit: 'km', decimals: 2 }),
    distanceMiles: f.number({ label: 'Distance in miles', unit: 'mi', decimals: 2 }),
    kmh: f.number({ label: 'Speed', unit: 'km/h', decimals: 2 }),
    mph: f.number({ label: 'Speed in mph', unit: 'mph', decimals: 2 }),
    splits: f.table({
      label: 'Even splits',
      columns: {
        at: f.text({ label: 'At' }),
        elapsed: f.text({ label: 'Elapsed' }),
      },
    }),
  },
  headline: 'solved',
  solve: { inputs: ['distance', 'time', 'pace'], count: 2 },
  compute: ({ units, distance, time, pace }) => {
    const t = time?.trim() ? readTime(time, 'time', 'the time') : null;
    const p = pace?.trim() ? readTime(pace, 'pace', 'the pace') : null;
    const given = [distance, t, p].filter((v) => v !== null).length;
    check(given >= 2, 'Fill in two of distance, time, and pace.');
    check(given === 2, 'Clear one of distance, time, or pace so it can be worked out.');
    const k = units === 'km' ? 1 : KM_PER_MILE;
    const d = distance ?? t! / p!;
    const secs = t ?? d * p!;
    const per = p ?? secs / d;
    check(secs <= 100 * 3600 && d <= 1000, 'That run is too long to chart. Check the values.');
    const km = d * k;
    const perKm = per / k;
    const step = [0.1, 0.2, 0.4, 1, 2, 5, 10, 20, 50, 100].find(
      (s) => d / s <= 25 && (s >= 1 || d < 3),
    )!;
    const splits = [];
    for (let i = 1; i * step < d - 1e-9; i++)
      splits.push({ at: `${round(i * step, 2)} ${units}`, elapsed: clock(i * step * per) });
    splits.push({ at: `${round(d, 2)} ${units}`, elapsed: clock(secs) });
    return {
      solved:
        p === null
          ? units === 'km'
            ? 'pacePerKm'
            : 'pacePerMile'
          : t === null
            ? 'finishTime'
            : units === 'km'
              ? 'distanceKm'
              : 'distanceMiles',
      pacePerKm: clock(perKm),
      pacePerMile: clock(perKm * KM_PER_MILE),
      finishTime: clock(secs),
      distanceKm: km,
      distanceMiles: km / KM_PER_MILE,
      kmh: 3600 / perKm,
      mph: 3600 / perKm / KM_PER_MILE,
      splits,
    };
  },
  examples: [
    {
      title: '5K in 25 minutes',
      inputs: { distance: 5, time: '25:00' },
      outputs: {
        solved: 'pacePerKm',
        pacePerKm: '5:00',
        pacePerMile: '8:03',
        kmh: 12,
        mph: 7.456,
        splits: [{}, {}, {}, {}, { at: '5 km', elapsed: '25:00' }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Marathon at 8:00 per mile',
      inputs: { units: 'mi', distance: 26.2188, pace: '8:00' },
      outputs: { solved: 'finishTime', finishTime: '3:29:45', pacePerKm: '4:58', mph: 7.5 },
      tolerance: 0.001,
    },
    {
      title: 'One hour at 5:30 per km',
      inputs: { time: '1:00:00', pace: '5:30' },
      outputs: { solved: 'distanceKm', distanceKm: 10.909 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { distance: 5, time: '25:00', pace: '5:00' }, message: 'Clear one' },
    { inputs: { distance: 5, time: 'soon' }, message: 'mm:ss' },
  ],
});
