import { check, defineFormula, f, formatNumber, round } from 'formulast';
import { exactRate, RATE_HELP, span } from '../_shared/media-expansion';

export default defineFormula({
  title: 'Slow motion conform',
  summary:
    'Gives the playback speed and clip length when footage is conformed to another frame rate.',
  about:
    'Conforming plays every recorded frame once at the timeline’s frame rate, so nothing is dropped, repeated, or blended. Footage shot faster than the timeline becomes slow motion, and footage shot slower speeds up. Enter the speed percentage in your editor, or reinterpret the clip at the timeline rate. Give either the length you recorded or the length you need on the timeline. Lengths are rounded to whole frames.',
  tags: [
    'slow motion',
    'conform frame rate',
    'playback speed',
    'overcranking',
    'high frame rate',
    'interpret footage',
    'retime',
    'video editing',
    'what speed for 60 fps on 24',
  ],
  equation:
    'speed = timeline fps ÷ recording fps × 100%\nframes = recorded length × recording fps\ntimeline length = frames ÷ timeline fps',
  sources: [
    {
      title: 'Sony Alpha Universe, Working With Slow Motion Video In Post',
      url: 'https://alphauniverse.com/stories/working-with-slow-motion-video-in-post/',
    },
  ],
  inputs: {
    recorded: f.number({
      label: 'Recording frame rate',
      unit: 'fps',
      min: 1,
      max: 100000,
      help: RATE_HELP,
    }),
    timeline: f.number({
      label: 'Timeline frame rate',
      unit: 'fps',
      min: 1,
      max: 240,
      default: 24,
    }),
    known: f.choice({
      label: 'Length you know',
      options: { recorded: 'Recorded length', timeline: 'Wanted timeline length' },
      default: 'recorded',
    }),
    length: f.number({
      label: 'Recorded length',
      unit: 's',
      min: 0.01,
      max: 360000,
      follows: { known: { timeline: { label: 'Wanted timeline length' } } },
    }),
  },
  outputs: {
    speed: f.percent({ label: 'Playback speed', decimals: 2 }),
    effect: f.text({ label: 'Effect' }),
    timelineOut: f.number({ label: 'Length on timeline', unit: 's', decimals: 2 }),
    recordedOut: f.number({
      label: 'Recorded length',
      unit: 's',
      decimals: 2,
      follows: { known: { timeline: { label: 'Length to record' } } },
    }),
    resultText: f.text({
      label: 'Timeline length in words',
      follows: { known: { timeline: { label: 'Length to record in words' } } },
    }),
    frames: f.integer({ label: 'Frames' }),
  },
  compute: ({ recorded, timeline, known, length }) => {
    const src = exactRate(recorded);
    const dst = exactRate(timeline);
    const frames = Math.round(length * (known === 'recorded' ? src : dst));
    check(frames >= 1, 'That length rounds to zero frames.', 'length');
    const ratio = src / dst;
    const x = (v: number) => `${formatNumber(round(v, v < 1.1 ? 4 : 2))}×`;
    const rec = frames / src;
    const out = frames / dst;
    return {
      speed: (dst / src) * 100,
      effect:
        Math.abs(ratio - 1) < 1e-9
          ? 'Real time'
          : ratio > 1
            ? `Slow motion, ${x(ratio)} the recorded length`
            : `Fast motion, ${x(1 / ratio)} real-time speed`,
      timelineOut: out,
      recordedOut: rec,
      resultText: span(known === 'recorded' ? out : rec),
      frames,
    };
  },
  examples: [
    {
      title: '60 fps on a 24 fps timeline',
      inputs: { recorded: 60, length: 10 },
      outputs: {
        speed: 40,
        effect: 'Slow motion, 2.5× the recorded length',
        timelineOut: 25,
        frames: 600,
      },
    },
    {
      title: '120 fps to fill 20 seconds at 30 fps',
      inputs: { recorded: 120, timeline: 30, known: 'timeline', length: 20 },
      outputs: { speed: 25, recordedOut: 5, resultText: '5 s', frames: 600 },
    },
    {
      title: '119.88 fps on 23.976',
      inputs: { recorded: 119.88, timeline: 23.976, length: 4 },
      // 4 × 119.88 = 479.52, so 480 frames.
      outputs: { speed: 20, frames: 480, timelineOut: 20.02 },
    },
    {
      title: 'An hour of 25 fps conformed to 24',
      inputs: { recorded: 25, length: 3600 },
      outputs: { speed: 96, timelineOut: 3750, resultText: '1 h 2 min 30 s', frames: 90000 },
    },
  ],
  refusals: [{ inputs: { recorded: 24, length: 0.01 }, message: 'zero frames' }],
});
