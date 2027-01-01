import { check, defineFormula, f } from 'formulast';
import { exactRate, needTwo, RATE_HELP, span } from '../_shared/media-expansion';

export default defineFormula({
  title: 'Time-lapse plan',
  summary: 'Works out the interval, shot count, clip length, or shooting time for a time-lapse.',
  about:
    'Fill in any two of shooting time, interval, and clip length. Each photo becomes one frame of the finished clip, and each photo is given one full interval, so shooting time equals interval times shot count. Shots are whole numbers: a clip length you enter is rounded to the nearest frame, and when you give both shooting time and interval only the shots that fit are counted. The other results follow from that whole number. Keep each exposure shorter than the interval so the camera can save the file.',
  tags: [
    'timelapse',
    'time lapse',
    'intervalometer',
    'interval shooting',
    'hyperlapse',
    'photography',
    'video',
    'what interval for a time lapse',
  ],
  equation:
    'shots = clip length × frame rate\nshooting time = interval × shots\nspeed-up = interval × frame rate',
  sources: [
    {
      title: 'Nikon Digitutor, Things to Know About Time-Lapse Movies',
      url: 'https://imaging.nikon.com/imaging/support/digitutor/d850/techniques/201703_20_03_sl.html',
    },
  ],
  inputs: {
    shootTime: f.optional(
      f.number({
        label: 'Shooting time',
        unit: 'min',
        min: 0.1,
        max: 525600,
        help: 'How long the camera records, in minutes. 90 means 1.5 hours.',
      }),
    ),
    interval: f.optional(
      f.number({
        label: 'Interval between shots',
        unit: 's',
        min: 0.1,
        max: 86400,
        help: 'From the start of one shot to the start of the next.',
      }),
    ),
    clipLength: f.optional(
      f.number({ label: 'Finished clip length', unit: 's', min: 0.1, max: 86400 }),
    ),
    frameRate: f.number({
      label: 'Playback frame rate',
      unit: 'fps',
      min: 1,
      max: 240,
      default: 30,
      help: RATE_HELP,
    }),
    photoSize: f.optional(
      f.number({
        label: 'Size of each photo',
        unit: 'MB',
        min: 0.1,
        max: 2000,
        advanced: true,
        help: 'Optional, to estimate storage.',
      }),
    ),
  },
  solve: { inputs: ['shootTime', 'interval', 'clipLength'], count: 2 },
  headline: 'solved',
  outputs: {
    solved: f.text({ label: 'Solved for' }),
    intervalOut: f.number({ label: 'Interval between shots', unit: 's' }),
    shots: f.integer({ label: 'Shots to take' }),
    clipOut: f.number({ label: 'Finished clip length', unit: 's', decimals: 2 }),
    shootOut: f.number({ label: 'Shooting time', unit: 'min', decimals: 2 }),
    shootText: f.text({ label: 'Shooting time in words' }),
    speedUp: f.number({ label: 'Speed-up over real time', unit: '×' }),
    storage: f.optional(f.number({ label: 'Storage needed', unit: 'GB', decimals: 2 })),
  },
  compute: ({ shootTime, interval, clipLength, frameRate, photoSize }) => {
    needTwo([shootTime, interval, clipLength], 'shooting time, interval, and clip length');
    const fps = exactRate(frameRate);
    let shots: number;
    if (clipLength !== null) {
      shots = Math.round(clipLength * fps);
      check(shots >= 1, 'That clip rounds to zero frames.', 'clipLength');
    } else {
      shots = Math.floor((shootTime! * 60) / interval! + 1e-9);
      check(shots >= 1, 'The interval is longer than the shooting time.', 'interval');
    }
    const gap = interval ?? (shootTime! * 60) / shots;
    const shoot = gap * shots;
    return {
      solved: interval === null ? 'intervalOut' : clipLength === null ? 'clipOut' : 'shootOut',
      intervalOut: gap,
      shots,
      clipOut: shots / fps,
      shootOut: shoot / 60,
      shootText: span(shoot),
      speedUp: gap * fps,
      storage: photoSize === null ? null : (shots * photoSize) / 1000,
    };
  },
  examples: [
    {
      title: 'One hour into a 30-second clip',
      inputs: { shootTime: 60, clipLength: 30 },
      outputs: { solved: 'intervalOut', intervalOut: 4, shots: 900, speedUp: 120 },
    },
    {
      title: 'Clouds, one shot per second',
      inputs: { interval: 1, clipLength: 60 },
      outputs: { solved: 'shootOut', shots: 1800, shootOut: 30, shootText: '30 min' },
    },
    {
      title: 'Sunset with storage estimate',
      inputs: { shootTime: 45, interval: 7, frameRate: 25, photoSize: 25 },
      // 2700 ÷ 7 = 385.7, so 385 shots over 2695 s.
      outputs: { shots: 385, clipOut: 15.4, shootText: '44 min 55 s', storage: 9.625 },
    },
    {
      title: 'Night sky at 24 fps',
      inputs: { shootTime: 150, interval: 25, frameRate: 24 },
      outputs: {
        solved: 'clipOut',
        shots: 360,
        clipOut: 15,
        speedUp: 600,
        shootText: '2 h 30 min',
      },
    },
  ],
  refusals: [
    { inputs: { shootTime: 60 }, message: 'exactly two' },
    { inputs: { shootTime: 1, interval: 120 }, message: 'longer than' },
  ],
});
