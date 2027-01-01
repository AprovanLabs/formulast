import { check, defineFormula, f } from 'formulast';
import { clock, readElapsed, spelled } from '../_shared/elapsed';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const signed = (s: number) => (Math.round(s) < 0 ? `+${clock(-s)} longer` : clock(s));

export default defineFormula({
  title: 'Playback speed',
  summary: 'Works out how long a video, podcast, or audiobook takes at a faster or slower speed.',
  about:
    'Enter the length of the recording and the speed you play it at. If you are partway through, add your current position to see only the time left. For a course or series, give the number of episodes of that length. Write lengths as hours, minutes, and seconds (1:20:00), minutes and seconds (45:30), or with units (9h 15m). A bare number counts as minutes.',
  tags: [
    'playback speed',
    'audiobook speed',
    'podcast speed',
    'video speed',
    '2x speed',
    '1.5x',
    'listening time',
    'time saved',
    'how long at 1.5x speed',
    'lecture recording',
  ],
  equation: 'time = remaining length ÷ speed\ntime saved = remaining length − time',
  inputs: {
    length: f.text({
      label: 'Length at normal speed',
      maxLength: 40,
      help: 'h:mm:ss, mm:ss, or 2h 15m. A bare number is minutes.',
    }),
    speed: f.number({
      label: 'Playback speed',
      unit: '×',
      min: 0.1,
      max: 16,
      step: 0.05,
      default: 1.5,
    }),
    position: f.optional(
      f.text({
        label: 'Current position',
        maxLength: 40,
        help: 'Leave blank to start from the beginning.',
      }),
    ),
    episodes: f.integer({
      label: 'Number of episodes this long',
      min: 1,
      max: 10000,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    time: f.text({ label: 'Time to finish' }),
    inWords: f.text({ label: 'In words' }),
    saved: f.text({ label: 'Time saved' }),
    minutes: f.number({ label: 'Time in minutes', unit: 'min', decimals: 2 }),
    savedMinutes: f.number({ label: 'Minutes saved', unit: 'min', decimals: 2 }),
    speeds: f.table({
      label: 'At other speeds',
      columns: {
        speed: f.number({ label: 'Speed', unit: '×' }),
        time: f.text({ label: 'Time' }),
        saved: f.text({ label: 'Saved' }),
      },
    }),
  },
  compute: ({ length, speed, position, episodes }) => {
    const full = readElapsed(length, 'length', 60, true);
    check(full > 0, 'Enter a length longer than zero.', 'length');
    const at = position?.trim() ? readElapsed(position, 'position', 60, true) : 0;
    check(at <= full, 'The current position is past the end.', 'position');
    const left = full * episodes - at;
    check(left <= 1e10, 'That is too much to play.', 'episodes');
    const t = left / speed;
    return {
      time: clock(t),
      inWords: spelled(t),
      saved: signed(left - t),
      minutes: t / 60,
      savedMinutes: (left - t) / 60,
      speeds: SPEEDS.map((s) => ({
        speed: s,
        time: clock(left / s),
        saved: signed(left - left / s),
      })),
    };
  },
  examples: [
    {
      title: 'A podcast at 1.5×',
      inputs: { length: '1:12:00', speed: 1.5 },
      outputs: { time: '48:00', saved: '24:00', minutes: 48 },
    },
    {
      title: 'Partway through an audiobook',
      inputs: { length: '10h', position: '4h', speed: 1.25 },
      outputs: { time: '4:48:00', saved: '1:12:00' },
    },
    {
      title: 'Slowing down a clip',
      inputs: { length: '3:00', speed: 0.75 },
      outputs: { time: '4:00', saved: '+1:00 longer', savedMinutes: -1 },
    },
    {
      title: 'A course of 12 lectures',
      inputs: { length: '50', speed: 2, episodes: 12 },
      outputs: { time: '5:00:00', inWords: '5 h' },
    },
  ],
  refusals: [{ inputs: { length: '10:00', position: '12:00' }, message: 'past the end' }],
});
