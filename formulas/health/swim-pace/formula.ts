import { check, defineFormula, f } from 'formulast';
import { hms, readSplit, tenths } from '../_shared/fitness';

const len = { unit: 'm', follows: { units: { yd: { unit: 'yd' } } } };

export default defineFormula({
  title: 'Swim pace',
  summary: 'Works out swim pace per 100, SWOLF, or critical swim speed from two time trials.',
  about:
    'Swimmers measure pace as time per 100 meters or yards. SWOLF adds the seconds and the strokes taken for one pool length, and a lower score means a more efficient swim. Compare SWOLF only within the same stroke and pool length. Critical swim speed estimates a sustainable threshold pace from two all-out efforts, usually 400 and 200. Swim both fully rested in the same pool. It is a guide for training sets and tends to be optimistic over very long swims.',
  tags: [
    'swim pace',
    'pace per 100',
    'swolf',
    'critical swim speed',
    'css',
    'swimming',
    'what is my swim pace',
    'pool swimming',
    'swim speed',
    'threshold pace',
  ],
  equation:
    'pace per 100 = time ÷ distance × 100\nSWOLF = seconds per length + strokes per length\nCSS = (longer distance − shorter distance) ÷ (longer time − shorter time)',
  sources: [
    {
      title:
        'Wakayoshi et al. (1992), Determination and validity of critical velocity as an index of swimming performance in the competitive swimmer',
      url: 'https://doi.org/10.1007/BF00717953',
    },
  ],
  headline: { mode: { swolf: 'swolf' } },
  inputs: {
    mode: f.choice({
      label: 'Work out',
      default: 'pace',
      options: { pace: 'Pace per 100', swolf: 'SWOLF', css: 'Critical swim speed' },
    }),
    units: f.choice({ label: 'Pool units', default: 'm', options: { m: 'Meters', yd: 'Yards' } }),
    distance: f.number({
      label: 'Distance',
      ...len,
      min: 10,
      max: 50000,
      default: 1500,
      when: { mode: 'pace' },
    }),
    time: f.text({
      label: 'Time',
      maxLength: 12,
      default: '30:00',
      when: { mode: 'pace' },
      help: 'm:ss or h:mm:ss',
    }),
    pool: f.number({
      label: 'Pool length',
      ...len,
      min: 10,
      max: 100,
      default: 25,
      when: { mode: 'swolf' },
    }),
    lengths: f.integer({
      label: 'Lengths swum',
      min: 1,
      max: 400,
      default: 4,
      when: { mode: 'swolf' },
    }),
    swolfTime: f.text({
      label: 'Total time',
      maxLength: 12,
      default: '1:52',
      when: { mode: 'swolf' },
    }),
    strokes: f.number({
      label: 'Total strokes',
      min: 1,
      max: 40000,
      default: 72,
      when: { mode: 'swolf' },
      help: 'Count each arm pull, the way your watch does.',
    }),
    longDist: f.number({
      label: 'Longer trial distance',
      ...len,
      min: 50,
      max: 5000,
      default: 400,
      when: { mode: 'css' },
    }),
    longTime: f.text({
      label: 'Longer trial time',
      maxLength: 12,
      default: '6:40',
      when: { mode: 'css' },
    }),
    shortDist: f.number({
      label: 'Shorter trial distance',
      ...len,
      min: 25,
      max: 4000,
      default: 200,
      when: { mode: 'css' },
    }),
    shortTime: f.text({
      label: 'Shorter trial time',
      maxLength: 12,
      default: '3:10',
      when: { mode: 'css' },
    }),
  },
  outputs: {
    pace: f.text({
      label: 'Pace per 100 m',
      follows: { units: { yd: { label: 'Pace per 100 yd' } } },
    }),
    swolf: f.optional(f.number({ label: 'SWOLF', decimals: 1 })),
    paceSeconds: f.number({ label: 'Seconds per 100', unit: 's', decimals: 1 }),
    speed: f.number({ label: 'Speed', unit: 'm/s', decimals: 2 }),
    otherPace: f.text({
      label: 'Pace per 100 yd',
      follows: { units: { yd: { label: 'Pace per 100 m' } } },
    }),
    perLength: f.optional(f.number({ label: 'Seconds per length', unit: 's', decimals: 1 })),
    strokesPerLength: f.optional(f.number({ label: 'Strokes per length', decimals: 1 })),
    perStroke: f.optional(f.number({ label: 'Distance per stroke', ...len, decimals: 2 })),
    targets: f.table({
      label: 'Times at this pace',
      columns: { dist: f.integer({ label: 'Distance', ...len }), at: f.text({ label: 'Time' }) },
    }),
  },
  compute: (i) => {
    let per100: number;
    let swolf = null;
    let perLength = null;
    let strokesPerLength = null;
    let perStroke = null;
    if (i.mode === 'pace') per100 = (readSplit(i.time, 'time') / i.distance) * 100;
    else if (i.mode === 'swolf') {
      const t = readSplit(i.swolfTime, 'swolfTime');
      perLength = t / i.lengths;
      strokesPerLength = i.strokes / i.lengths;
      swolf = perLength + strokesPerLength;
      perStroke = (i.pool * i.lengths) / i.strokes;
      per100 = (perLength / i.pool) * 100;
    } else {
      const a = readSplit(i.longTime, 'longTime');
      const b = readSplit(i.shortTime, 'shortTime');
      check(
        i.longDist > i.shortDist,
        'The longer trial must cover more distance than the shorter one.',
        'longDist',
      );
      check(a > b, 'The longer trial must take more time than the shorter one.', 'longTime');
      per100 = ((a - b) / (i.longDist - i.shortDist)) * 100;
    }
    const field = i.mode === 'pace' ? 'time' : i.mode === 'swolf' ? 'swolfTime' : 'longTime';
    check(
      per100 >= 35 && per100 <= 900,
      'That works out to a pace outside 0:35 to 15:00 per 100. Check the times and distances.',
      field,
    );
    const m = i.units === 'm' ? 1 : 0.9144;
    const speed = (100 * m) / per100;
    return {
      pace: tenths(per100),
      swolf,
      paceSeconds: per100,
      speed,
      otherPace: tenths((i.units === 'm' ? 91.44 : 100) / speed),
      perLength,
      strokesPerLength,
      perStroke,
      targets: [50, 100, 200, 400, 500, 800, 1000, 1500, 1650].map((d) => ({
        dist: d,
        at: hms((per100 * d) / 100),
      })),
    };
  },
  examples: [
    {
      title: '1,500 m in 27 minutes',
      inputs: { distance: 1500, time: '27:00' },
      outputs: { pace: '1:48.0', paceSeconds: 108, speed: 0.9259259259, otherPace: '1:38.8' },
    },
    {
      title: 'A mile in a yard pool',
      inputs: { units: 'yd', distance: 1650, time: '33:00' },
      outputs: { pace: '2:00.0', speed: 0.762, otherPace: '2:11.2' },
    },
    {
      title: 'SWOLF over four lengths',
      inputs: { mode: 'swolf', pool: 25, lengths: 4, swolfTime: '1:52', strokes: 72 },
      outputs: { swolf: 46, perLength: 28, strokesPerLength: 18, paceSeconds: 112 },
    },
    {
      title: 'Critical swim speed',
      inputs: { mode: 'css', longTime: '6:00', shortTime: '2:50' },
      outputs: { pace: '1:35.0', paceSeconds: 95 },
    },
    {
      title: 'Critical swim speed in yards',
      inputs: {
        mode: 'css',
        units: 'yd',
        longDist: 500,
        longTime: '7:30',
        shortDist: 200,
        shortTime: '2:45',
      },
      outputs: { paceSeconds: 95 },
    },
  ],
  refusals: [
    { inputs: { mode: 'css', longTime: '3:00', shortTime: '3:10' }, message: 'more time' },
  ],
});
