import { check, defineFormula, f } from 'formulast';
import { hms, KM_PER_MI, per, readSplit, systemField } from '../_shared/fitness';

// swim m, bike km, run km
const RACES = {
  superSprint: ['Super sprint', 400, 10, 2.5],
  sprint: ['Sprint', 750, 20, 5],
  olympic: ['Olympic (standard)', 1500, 40, 10],
  half: ['Half distance (70.3)', 1900, 90, 21.1],
  full: ['Full distance (140.6)', 3800, 180, 42.2],
} as const;
type R = keyof typeof RACES;

export default defineFormula({
  title: 'Triathlon split times',
  summary: 'Adds up swim, bike, run, and transition times to predict a triathlon finish.',
  about:
    'Each leg is timed from your expected average pace, and the two transitions are added on top. Race courses often differ a little from the nominal distances, so use a custom distance when the organizer publishes exact figures. Open-water swims usually run slower than pool swims, and the run after a long ride is slower than a standalone run. For custom races the swim is in meters, or yards with imperial units.',
  tags: [
    'triathlon',
    'triathlon splits',
    'ironman time',
    '70.3',
    'olympic triathlon',
    'sprint triathlon',
    'finish time',
    'how long will my triathlon take',
    'race splits',
    'pace',
  ],
  equation:
    'swim = distance ÷ 100 × pace per 100\nbike = distance ÷ speed\nrun = distance × pace\nfinish = swim + T1 + bike + T2 + run',
  sources: [
    {
      title: 'World Triathlon, Competition rules',
      url: 'https://triathlon.org/about/downloads/category/competition_rules',
    },
  ],
  inputs: {
    race: f.choice<R | 'custom'>({
      label: 'Race',
      default: 'olympic',
      options: {
        superSprint: 'Super sprint (400 m, 10 km, 2.5 km)',
        sprint: 'Sprint (750 m, 20 km, 5 km)',
        olympic: 'Olympic (1.5, 40, 10 km)',
        half: 'Half, 70.3 (1.9, 90, 21.1 km)',
        full: 'Full, 140.6 (3.8, 180, 42.2 km)',
        custom: 'Custom',
      },
    }),
    units: systemField(),
    swimDist: f.number({
      label: 'Swim distance',
      ...per('m', 'yd'),
      min: 50,
      max: 20000,
      default: 1000,
      when: { race: 'custom' },
    }),
    bikeDist: f.number({
      label: 'Bike distance',
      ...per('km', 'mi'),
      min: 1,
      max: 500,
      default: 30,
      when: { race: 'custom' },
    }),
    runDist: f.number({
      label: 'Run distance',
      ...per('km', 'mi'),
      min: 0.5,
      max: 100,
      default: 8,
      when: { race: 'custom' },
    }),
    swimPace: f.text({
      label: 'Swim pace per 100 m',
      maxLength: 10,
      follows: { units: { imperial: { label: 'Swim pace per 100 yd' } } },
      help: 'm:ss',
    }),
    bikeSpeed: f.number({ label: 'Bike speed', ...per('km/h', 'mph'), min: 5, max: 70 }),
    runPace: f.text({
      label: 'Run pace per km',
      maxLength: 10,
      follows: { units: { imperial: { label: 'Run pace per mile' } } },
      help: 'm:ss',
    }),
    t1: f.text({ label: 'T1, swim to bike', maxLength: 10, default: '3:00' }),
    t2: f.text({ label: 'T2, bike to run', maxLength: 10, default: '2:00' }),
  },
  outputs: {
    finish: f.text({ label: 'Finish time' }),
    swim: f.text({ label: 'Swim' }),
    bike: f.text({ label: 'Bike' }),
    run: f.text({ label: 'Run' }),
    transitions: f.text({ label: 'Transitions' }),
    hours: f.number({ label: 'Finish time in hours', unit: 'h', decimals: 2 }),
    splits: f.table({
      label: 'Splits',
      columns: {
        leg: f.text({ label: 'Leg' }),
        split: f.text({ label: 'Split' }),
        elapsed: f.text({ label: 'Elapsed' }),
        share: f.percent({ label: 'Share', decimals: 0 }),
      },
    }),
  },
  compute: (i) => {
    const metric = i.units === 'metric';
    const dU = metric ? 1 : KM_PER_MI;
    const sU = metric ? 100 : 91.44;
    const [sm, bk, rn] =
      i.race === 'custom'
        ? [(i.swimDist * sU) / 100, i.bikeDist * dU, i.runDist * dU]
        : [RACES[i.race][1], RACES[i.race][2], RACES[i.race][3]];
    const sp = readSplit(i.swimPace, 'swimPace');
    const rp = readSplit(i.runPace, 'runPace');
    check(sp >= 40 && sp <= 600, 'Enter a swim pace between 0:40 and 10:00 per 100.', 'swimPace');
    check(rp >= 120 && rp <= 2400, 'Enter a run pace between 2:00 and 40:00.', 'runPace');
    const t1 = readSplit(i.t1, 't1', 60, true);
    const t2 = readSplit(i.t2, 't2', 60, true);
    check(t1 <= 3600, 'Enter a transition under an hour.', 't1');
    check(t2 <= 3600, 'Enter a transition under an hour.', 't2');
    const swim = (sm / sU) * sp;
    const bike = (bk / (i.bikeSpeed * dU)) * 3600;
    const run = (rn / dU) * rp;
    const total = swim + t1 + bike + t2 + run;
    let acc = 0;
    const legs: [string, number][] = [
      ['Swim', swim],
      ['T1', t1],
      ['Bike', bike],
      ['T2', t2],
      ['Run', run],
    ];
    return {
      finish: hms(total),
      swim: hms(swim),
      bike: hms(bike),
      run: hms(run),
      transitions: hms(t1 + t2),
      hours: total / 3600,
      splits: legs.map(([leg, s]) => {
        acc += s;
        return { leg, split: hms(s), elapsed: hms(acc), share: (s / total) * 100 };
      }),
    };
  },
  examples: [
    {
      title: 'Olympic distance',
      inputs: { swimPace: '2:00', bikeSpeed: 30, runPace: '5:30' },
      outputs: {
        swim: '30:00',
        bike: '1:20:00',
        run: '55:00',
        finish: '2:50:00',
        splits: [{}, { elapsed: '33:00' }, { elapsed: '1:53:00' }, {}, { elapsed: '2:50:00' }],
      },
    },
    {
      title: 'Sprint in imperial units',
      inputs: {
        race: 'sprint',
        units: 'imperial',
        swimPace: '1:50',
        bikeSpeed: 18,
        runPace: '9:30',
      },
      outputs: { swim: '15:02', bike: '41:25', run: '29:31', finish: '1:30:59' },
    },
    {
      title: 'Half distance',
      inputs: {
        race: 'half',
        swimPace: '1:50',
        bikeSpeed: 32,
        runPace: '5:15',
        t1: '5:00',
        t2: '3:00',
      },
      outputs: { finish: '5:22:22' },
    },
    {
      title: 'Custom race',
      inputs: {
        race: 'custom',
        swimDist: 1000,
        bikeDist: 30,
        runDist: 8,
        swimPace: '2:00',
        bikeSpeed: 30,
        runPace: '5:00',
        t1: '0',
        t2: '0',
      },
      outputs: { finish: '2:00:00', hours: 2 },
    },
  ],
});
