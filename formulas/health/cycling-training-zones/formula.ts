import { check, defineFormula, f } from 'formulast';
import { massField, readSplit, systemField, toKg } from '../_shared/fitness';

// Upper bound of each zone as a share of FTP.
const ZONES: [string, string, number][] = [
  ['1 Active recovery', 'Up to 55%', 0.55],
  ['2 Endurance', '56–75%', 0.75],
  ['3 Tempo', '76–90%', 0.9],
  ['4 Lactate threshold', '91–105%', 1.05],
  ['5 VO₂ max', '106–120%', 1.2],
  ['6 Anaerobic capacity', 'Above 120%', Infinity],
];

// A ride written with one colon is hours and minutes.
function rideSeconds(text: string) {
  const t = text.trim();
  const m = /^(\d{1,4}):([0-5]?\d)$/.exec(t);
  if (m) {
    check(
      +m[1] <= 12,
      'A time with one colon is read as hours and minutes. Write h:mm:ss, such as 0:45:00, or a number of minutes.',
      'duration',
    );
    return readSplit(`${m[1]}:${m[2]}:00`, 'duration');
  }
  check(
    /^(\d{1,3}:\d{1,2}:\d{1,2}(\.\d{1,3})?|\d{1,5}(\.\d{1,3})?)$/.test(t),
    'Write the ride duration as h:mm, h:mm:ss, or a number of minutes, such as 1:30 or 90.',
    'duration',
  );
  return readSplit(t, 'duration');
}

export default defineFormula({
  title: 'Cycling training zones',
  summary:
    'Sets power training zones from functional threshold power and scores the training load of a ride.',
  about:
    'Functional threshold power (FTP) is roughly the power you can hold for an hour. A common field estimate takes 95% of a 20-minute all-out effort. The zones follow Andy Coggan’s levels. His seventh level, short maximal sprints, has no fixed range. Training load scales with duration and the square of intensity, so one hour at FTP scores 100. Use normalized power for a variable ride; average power understates the load. Zones blend into one another, and FTP should be retested as fitness changes.',
  tags: [
    'ftp zones',
    'power zones',
    'cycling zones',
    'training stress score',
    'tss',
    'watts per kg',
    'coggan zones',
    'intensity factor',
    'what are my power zones',
    'cycling',
  ],
  equation:
    'FTP ≈ 0.95 × 20-minute power\nintensity factor = normalized power ÷ FTP\ntraining load = hours × intensity factor² × 100',
  sources: [
    {
      title: 'A. Coggan, Power training levels',
      url: 'https://www.trainingpeaks.com/blog/power-training-levels/',
    },
    {
      title: 'Allen, Coggan, and McGregor, Training and Racing with a Power Meter, 3rd ed. (2019)',
    },
  ],
  caution:
    'General training guidance for healthy adults. Check with a doctor before maximal efforts if you have a heart condition or are new to hard exercise.',
  inputs: {
    power: f.number({ label: 'Power', unit: 'W', min: 50, max: 600 }),
    basis: f.choice({
      label: 'This power is',
      default: 'ftp',
      options: { ftp: 'My FTP', test: 'My 20-minute test average' },
    }),
    units: systemField(),
    weight: massField('Rider weight'),
    duration: f.optional(
      f.text({
        label: 'Ride duration',
        maxLength: 12,
        help: 'Optional, for training load. Write hours and minutes (1:30), h:mm:ss (1:30:00), or minutes (90).',
      }),
    ),
    ridePower: f.optional(
      f.number({ label: 'Normalized power of the ride', unit: 'W', min: 10, max: 1000 }),
    ),
  },
  outputs: {
    ftp: f.number({ label: 'FTP', unit: 'W', decimals: 0 }),
    perKg: f.number({ label: 'FTP per kilogram', unit: 'W/kg', decimals: 2 }),
    rideTime: f.optional(f.text({ label: 'Ride duration used' })),
    load: f.optional(f.number({ label: 'Training load (TSS)', decimals: 0 })),
    intensity: f.optional(f.number({ label: 'Intensity factor', decimals: 2 })),
    rideZone: f.optional(f.text({ label: 'Zone of the ride' })),
    work: f.optional(
      f.number({
        label: 'Work done',
        unit: 'kJ',
        decimals: 0,
        help: 'Approximate when normalized power is used.',
      }),
    ),
    zones: f.table({
      label: 'Power zones',
      columns: {
        zone: f.text({ label: 'Zone' }),
        share: f.text({ label: 'Share of FTP' }),
        low: f.integer({ label: 'From', unit: 'W' }),
        high: f.optional(f.integer({ label: 'To', unit: 'W' })),
      },
    }),
  },
  compute: ({ power, basis, units, weight, duration, ridePower }) => {
    const ftp = basis === 'test' ? power * 0.95 : power;
    const kg = toKg(weight, units);
    let low = 0;
    const zones = ZONES.map(([zone, share, top]) => {
      const high = top === Infinity ? null : Math.round(ftp * top);
      const row = { zone, share, low, high };
      if (high !== null) low = high + 1;
      return row;
    });
    const hasTime = !!duration?.trim();
    check(
      hasTime === (ridePower !== null),
      'Enter both the ride duration and its power, or neither.',
      hasTime ? 'ridePower' : 'duration',
    );
    let rideTime = null;
    let load = null;
    let intensity = null;
    let rideZone = null;
    let work = null;
    if (ridePower !== null) {
      const s = rideSeconds(duration!);
      check(s <= 48 * 3600, 'Enter a ride of 48 hours or less.', 'duration');
      const whole = Math.round(s);
      const two = (n: number) => String(n).padStart(2, '0');
      rideTime = `${Math.floor(whole / 3600)}:${two(Math.floor((whole % 3600) / 60))}:${two(whole % 60)}`;
      intensity = ridePower / ftp;
      load = (s / 3600) * intensity ** 2 * 100;
      rideZone = ZONES.find((z) => intensity! <= z[2])![0];
      work = (ridePower * s) / 1000;
    }
    return { ftp, perKg: ftp / kg, rideTime, load, intensity, rideZone, work, zones };
  },
  examples: [
    {
      title: 'FTP of 250 W and a two-hour ride',
      inputs: { power: 250, weight: 75, duration: '2:00:00', ridePower: 175 },
      outputs: {
        perKg: 3.333333333,
        intensity: 0.7,
        load: 98,
        work: 1260,
        rideZone: '2 Endurance',
        zones: [
          { high: 138 },
          { low: 139, high: 188 },
          { high: 225 },
          { high: 263 },
          { high: 300 },
          { low: 301 },
        ],
      },
    },
    {
      title: 'From a 20-minute test',
      inputs: { power: 300, basis: 'test', weight: 70 },
      outputs: { ftp: 285 },
    },
    {
      title: 'One hour at threshold',
      inputs: { power: 200, units: 'imperial', weight: 150, duration: '60', ridePower: 200 },
      outputs: {
        load: 100,
        perKg: 2.939496829,
        zones: [
          { high: 110 },
          { high: 150 },
          { high: 180 },
          { high: 210 },
          { high: 240 },
          { low: 241 },
        ],
      },
    },
    {
      title: 'Duration in hours and minutes',
      inputs: { power: 250, weight: 75, duration: '2:00', ridePower: 175 },
      outputs: { rideTime: '2:00:00', load: 98, work: 1260 },
    },
  ],
  refusals: [
    { inputs: { power: 250, weight: 75, ridePower: 200 }, message: 'both' },
    { inputs: { power: 250, weight: 75, duration: '45:00', ridePower: 200 }, message: 'h:mm:ss' },
  ],
});
