import { defineFormula, f, sum } from 'formulast';
import { perDay, RATES, readTerms, readTimecode, seconds, writeTimecode } from './timecode';

export default defineFormula({
  title: 'Timecode arithmetic',
  summary: 'Converts between SMPTE timecode and frame counts and adds or subtracts durations.',
  about:
    'Enter a timecode to get its frame number, or a frame number to get its timecode, and optionally add or subtract more values. Arithmetic happens in whole frames. Drop-frame timecode at 29.97, 59.94, and 119.88 fps skips the first 2, 4, or 8 frame numbers of every minute except each tenth, so it stays close to clock time; no pictures are lost. Above 30 fps every frame gets its own number, as editing software shows it. Totals keep counting past 24 hours and may go negative, with the matching position on a 24-hour clock shown alongside. Elapsed time uses the exact frame rate.',
  tags: [
    'smpte timecode',
    'drop frame',
    'timecode to frames',
    'frames to timecode',
    'add timecode',
    'non-drop frame',
    '29.97',
    'video editing',
    'how many frames in a timecode',
  ],
  equation:
    'frames = (3600h + 60m + s) × nominal fps + f\ndrop frame: frames −= d × (total minutes − floor(total minutes ÷ 10)), d = nominal fps ÷ 15\nseconds = frames ÷ exact fps',
  sources: [
    {
      title: 'SMPTE ST 12-1:2014, Time and Control Code',
      url: 'https://pub.smpte.org/doc/st12-1/20140220-pub/',
    },
    {
      title: 'SMPTE ST 12-3:2016, Time Code for High Frame Rate Signals',
      url: 'https://pub.smpte.org/pub/st12-3/st0012-3-2016.pdf',
    },
  ],
  inputs: {
    start: f.text({
      label: 'Timecode or frames',
      maxLength: 20,
      help: 'HH:MM:SS:FF, a shorter form such as SS:FF, or a whole number of frames.',
    }),
    adjust: f.text({
      label: 'Add or subtract',
      maxLength: 500,
      default: '',
      help: 'Optional. For example +00:05:00:00 -120. Values without a sign are added.',
    }),
    rate: f.choice({
      label: 'Frame rate',
      options: Object.fromEntries(Object.entries(RATES).map(([k, v]) => [k, v[0]])),
      default: 'r2997df',
    }),
  },
  outputs: {
    timecode: f.text({ label: 'Timecode' }),
    frames: f.integer({ label: 'Frames' }),
    elapsed: f.number({ label: 'Elapsed real time', unit: 's', decimals: 3 }),
    change: f.optional(f.integer({ label: 'Net change', unit: 'frames' })),
    clock: f.optional(
      f.text({
        label: 'Position on a 24-hour clock',
        help: 'The result wrapped into a single 24-hour day.',
      }),
    ),
  },
  compute: ({ start, adjust, rate }) => {
    const r = RATES[rate][1];
    const first = readTimecode(start, r, 'start');
    const terms = readTerms(adjust, r, 'adjust');
    const change = sum(terms);
    const total = first + change;
    const day = perDay(r);
    return {
      timecode: writeTimecode(total, r),
      frames: total,
      elapsed: seconds(total, r),
      change: terms.length ? change : null,
      clock: total < 0 || total >= day ? writeTimecode(((total % day) + day) % day, r) : null,
    };
  },
  examples: [
    {
      title: 'Add and trim at 29.97 drop frame',
      inputs: { start: '01:00:00:00', adjust: '+00:12:30:15 -90' },
      outputs: { timecode: '01:12:27;15', frames: 130295, elapsed: 4347.509833, change: 22403 },
      tolerance: 0.000001,
    },
    {
      title: 'One hour of non-drop timecode',
      inputs: { start: '01:00:00:00', rate: 'r2997ndf' },
      outputs: { frames: 108000, elapsed: 3603.6, change: null },
    },
    {
      title: 'Length between two points at 25 fps',
      inputs: { start: '00:05:20:12', adjust: '-00:01:10:20', rate: 'r25' },
      outputs: { timecode: '00:04:09:17', frames: 6242, elapsed: 249.68 },
    },
    {
      title: 'Frame 3600 at 59.94 drop frame',
      inputs: { start: '3600', rate: 'r5994df' },
      outputs: { timecode: '00:01:00;04', elapsed: 60.06 },
    },
  ],
  refusals: [
    { inputs: { start: '00:01:00;00' }, message: '00:01:00;02' },
    { inputs: { start: '00:00:00:25', rate: 'r25' }, message: '0 to 24' },
  ],
});
