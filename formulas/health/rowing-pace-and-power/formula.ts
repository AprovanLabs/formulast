import { check, defineFormula, f } from 'formulast';
import { hms, readSplit, tenths } from '../_shared/fitness';

const watts = (split: number) => 2.8 / (split / 500) ** 3;
const splitFor = (w: number) => 500 * Math.cbrt(2.8 / w);
const DISTANCES = [500, 1000, 2000, 5000, 6000, 10000, 21097, 42195];

export default defineFormula({
  title: 'Rowing pace and power',
  summary: 'Converts between 500 m split, total time, and watts on an indoor rower.',
  about:
    'Indoor rowing monitors convert power to pace with a cube law that mimics a racing shell on the water. Power rises with the cube of speed, so doubling your watts cuts the split by only about a fifth. The projected times hold the same pace over every distance, which overstates what most rowers can sustain on longer pieces. The constant comes from Concept2, and other machines may use a different one.',
  tags: [
    'rowing',
    'erg',
    'watts to split',
    'split to watts',
    '500m split',
    '2k time',
    'rowing machine',
    'concept2',
    'how many watts is my split',
    'pace',
  ],
  equation: 'watts = 2.80 ÷ (seconds per meter)³\nseconds per meter = ∛(2.80 ÷ watts)',
  sources: [
    {
      title: 'Concept2, Watts calculator',
      url: 'https://www.concept2.com/indoor-rowers/training/calculators/watts-calculator',
    },
  ],
  headline: { mode: { watts: 'splitOut' } },
  inputs: {
    mode: f.choice({
      label: 'I know my',
      default: 'split',
      options: { split: '500 m split', watts: 'Watts', piece: 'Time for a distance' },
    }),
    split: f.text({
      label: 'Split per 500 m',
      maxLength: 10,
      default: '2:00',
      when: { mode: 'split' },
      help: 'm:ss.s',
    }),
    power: f.number({
      label: 'Power',
      unit: 'W',
      min: 20,
      max: 1500,
      default: 200,
      when: { mode: 'watts' },
    }),
    time: f.text({
      label: 'Total time',
      maxLength: 12,
      default: '8:00',
      when: { mode: 'piece' },
      help: 'm:ss or h:mm:ss',
    }),
    distance: f.number({ label: 'Distance', unit: 'm', min: 100, max: 100000, default: 2000 }),
  },
  outputs: {
    powerOut: f.number({ label: 'Power', unit: 'W', decimals: 1 }),
    splitOut: f.text({ label: 'Split per 500 m' }),
    splitSeconds: f.number({ label: 'Split in seconds', unit: 's', decimals: 1 }),
    timeOut: f.text({ label: 'Time for the distance' }),
    speed: f.number({ label: 'Speed', unit: 'm/s', decimals: 2 }),
    work: f.number({ label: 'Mechanical work', unit: 'kJ', decimals: 0 }),
    projections: f.table({
      label: 'Same pace over other distances',
      columns: {
        meters: f.integer({ label: 'Distance', unit: 'm' }),
        projected: f.text({ label: 'Time' }),
      },
    }),
  },
  compute: ({ mode, split, power, time, distance }) => {
    let s: number;
    if (mode === 'watts') s = splitFor(power);
    else if (mode === 'split') s = readSplit(split, 'split');
    else s = (readSplit(time, 'time') / distance) * 500;
    check(
      s >= 50 && s <= 360,
      'That pace is outside 0:50 to 6:00 per 500 m.',
      mode === 'piece' ? 'time' : 'split',
    );
    const w = mode === 'watts' ? power : watts(s);
    const total = (s * distance) / 500;
    return {
      powerOut: w,
      splitOut: tenths(s),
      splitSeconds: s,
      timeOut: hms(total),
      speed: 500 / s,
      work: (w * total) / 1000,
      projections: DISTANCES.map((m) => ({ meters: m, projected: hms((s * m) / 500) })),
    };
  },
  examples: [
    {
      title: '2:00 split',
      inputs: { split: '2:00' },
      outputs: { powerOut: 202.5, timeOut: '8:00', work: 97.2 },
      tolerance: 0.05,
    },
    {
      title: '2:05 split',
      inputs: { split: '2:05' },
      outputs: { powerOut: 179.2 },
      tolerance: 0.05,
    },
    {
      title: '350 watts',
      inputs: { mode: 'watts', power: 350 },
      outputs: { splitOut: '1:40.0', timeOut: '6:40' },
    },
    {
      title: '250 watts over 5,000 m',
      inputs: { mode: 'watts', power: 250, distance: 5000 },
      outputs: { splitSeconds: 111.8688942, splitOut: '1:51.9', timeOut: '18:39' },
    },
    {
      title: 'A 7:30 2k',
      inputs: { mode: 'piece', time: '7:30' },
      outputs: { splitOut: '1:52.5', powerOut: 245.8161866 },
    },
  ],
});
