import { check, defineFormula, f, formatNumber, refuse, round } from 'formulast';
import { exactRate, RATE_HELP } from '../_shared/media-expansion';

function readSpeed(text: string) {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/\s*(s|sec|secs|seconds?)$/, '');
  const m = /^(\d*\.?\d+)(?:\s*\/\s*(\d*\.?\d+))?$/.exec(t);
  const v = m ? (m[2] === undefined ? +m[1] : +m[1] / +m[2]) : NaN;
  if (!(v >= 1e-7 && v <= 10))
    refuse('Enter a shutter speed from 1/10000000 to 10 seconds, such as 1/50 or 0.02.', 'speed');
  return v;
}

const writeSpeed = (t: number) =>
  t >= 1 ? `${formatNumber(round(t, 2))} s` : `1/${formatNumber(round(1 / t, 2))} s`;

export default defineFormula({
  title: 'Shutter angle',
  summary: 'Converts between shutter angle and shutter speed at a given frame rate.',
  about:
    'Shutter angle describes exposure time as a share of one frame, a holdover from rotating film shutters. 180° exposes each frame for half its duration and is the usual cinema look; smaller angles freeze motion and larger ones smear it. At 360° the exposure fills the whole frame, which is the limit for a normal shutter. Use the frame rate the camera records at, including for slow motion.',
  tags: [
    '180 degree shutter',
    'shutter speed',
    'shutter angle to shutter speed',
    'motion blur',
    'frame rate',
    'cinematography',
    'video',
    'what shutter speed for 24 fps',
  ],
  equation:
    'exposure time = angle ÷ (360 × frame rate)\nangle = exposure time × frame rate × 360\nstops from 180° = log₂(angle ÷ 180)',
  sources: [
    {
      title: 'RED Digital Cinema, Shutter Angles & Creative Control',
      url: 'https://www.reddigitalcinema.com/red-101/shutter-angle-tutorial',
    },
    {
      title: 'RED V-RAPTOR XE Operation Guide, Shutter',
      url: 'https://docs.reddigitalcinema.com/955-0233/955-0233_V2.1%20Rev-B%20RED%20PS%2C%20V-RAPTOR%20XE%20Operation%20Guide/Content/4_Menus/a_Image_LUT/03_Shutter.htm',
    },
  ],
  inputs: {
    from: f.choice({
      label: 'Convert from',
      options: { angle: 'Shutter angle', speed: 'Shutter speed' },
      default: 'angle',
    }),
    angle: f.optional(
      f.number({ label: 'Shutter angle', unit: '°', min: 0.1, max: 360, when: { from: 'angle' } }),
    ),
    speed: f.optional(
      f.text({
        label: 'Shutter speed',
        maxLength: 20,
        help: 'In seconds, such as 1/50 or 0.02.',
        when: { from: 'speed' },
      }),
    ),
    frameRate: f.number({
      label: 'Recording frame rate',
      unit: 'fps',
      min: 1,
      max: 10000,
      default: 24,
      help: RATE_HELP,
    }),
  },
  headline: { from: { speed: 'angleOut' } },
  outputs: {
    speedOut: f.text({ label: 'Shutter speed' }),
    angleOut: f.number({ label: 'Shutter angle', unit: '°', decimals: 1 }),
    milliseconds: f.number({ label: 'Exposure time', unit: 'ms' }),
    stops: f.number({
      label: 'Exposure compared with 180°',
      unit: 'stops',
      decimals: 2,
      help: 'Negative is darker than a 180° shutter at the same frame rate.',
    }),
    common: f.table({
      label: 'Common angles at this frame rate',
      columns: {
        at: f.number({ label: 'Angle', unit: '°' }),
        time: f.text({ label: 'Shutter speed' }),
      },
    }),
  },
  compute: ({ from, angle, speed, frameRate }) => {
    const fps = exactRate(frameRate);
    let a: number;
    let t: number;
    if (from === 'angle') {
      check(angle !== null, 'Enter a shutter angle.', 'angle');
      a = angle;
      t = a / (360 * fps);
    } else {
      check(speed !== null, 'Enter a shutter speed.', 'speed');
      t = readSpeed(speed);
      a = t * fps * 360;
      check(
        a <= 360 * (1 + 1e-9),
        `That exposure is longer than one frame. Use 1/${formatNumber(Math.ceil(fps * 100 - 1e-6) / 100)} s or faster.`,
        'speed',
      );
      a = Math.min(a, 360);
    }
    return {
      speedOut: writeSpeed(t),
      angleOut: a,
      milliseconds: t * 1000,
      stops: Math.log2(a / 180),
      common: [45, 90, 144, 172.8, 180, 270, 360].map((at) => ({
        at,
        time: writeSpeed(at / (360 * fps)),
      })),
    };
  },
  examples: [
    {
      title: '180° at 24 fps',
      inputs: { angle: 180 },
      outputs: { speedOut: '1/48 s', milliseconds: 20.833333, stops: 0 },
    },
    {
      title: '180° at 23.976 fps',
      inputs: { angle: 180, frameRate: 23.976 },
      outputs: { speedOut: '1/47.95 s', milliseconds: 20.854167 },
    },
    {
      title: '1/50 s at 24 fps',
      inputs: { from: 'speed', speed: '1/50' },
      outputs: { angleOut: 172.8, stops: -0.058894 },
      tolerance: 0.000001,
    },
    {
      title: '1/100 s at 25 fps',
      inputs: { from: 'speed', speed: '1/100', frameRate: 25 },
      outputs: { angleOut: 90, milliseconds: 10, stops: -1 },
    },
  ],
  refusals: [{ inputs: { from: 'speed', speed: '1/15' }, message: 'longer than one frame' }],
});
