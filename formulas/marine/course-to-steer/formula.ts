import { check, defineFormula, degrees, f, radians } from 'formulast';
import { BOWDITCH, bearingIn, clean, compass, duration, NAVIGATING } from '../_shared/sea';

export default defineFormula({
  title: 'Course to steer',
  summary:
    'Finds the heading that holds a track across a current, and the speed made good over the ground.',
  about:
    'To stay on a track across a tidal stream or current, steer into it by an angle that cancels the sideways drift. The set of a current is the direction it flows toward, the opposite convention to wind. Keep the track and the set on the same reference, both true or both magnetic. The result assumes a steady current and leaves out leeway from the wind.',
  tags: [
    'set and drift',
    'tidal stream',
    'current triangle',
    'course to make good',
    'speed over ground',
    'navigation',
    'what course should i steer',
  ],
  equation:
    'θ = set − track\ncorrection = −asin(drift × sin θ ÷ boat speed)\ncourse to steer = track + correction\nspeed over ground = boat speed × cos(correction) + drift × cos θ',
  sources: [BOWDITCH],
  caution: NAVIGATING,
  inputs: {
    track: bearingIn('Track to make good'),
    speed: f.number({ label: 'Boat speed through the water', unit: 'kt', min: 0.5, max: 80 }),
    set: bearingIn('Current set', 'The direction the current flows toward.'),
    drift: f.number({
      label: 'Current drift',
      unit: 'kt',
      min: 0,
      max: 20,
      help: 'The speed of the current.',
    }),
    distance: f.optional(f.number({ label: 'Distance', unit: 'nmi', min: 0.1, max: 5000 })),
  },
  outputs: {
    steer: f.number({ label: 'Course to steer', unit: '°', decimals: 0 }),
    sog: f.number({ label: 'Speed over ground', unit: 'kt', decimals: 1 }),
    correction: f.number({
      label: 'Correction',
      unit: '°',
      decimals: 1,
      help: 'Positive is to starboard of the track, negative to port.',
    }),
    toward: f.text({ label: 'Steer' }),
    effect: f.number({
      label: 'Speed gained from the current',
      unit: 'kt',
      decimals: 1,
      help: 'Negative means the current slows you.',
    }),
    time: f.optional(f.text({ label: 'Time for the passage' })),
  },
  compute: ({ track, speed, set, drift, distance }) => {
    const a = radians(set - track);
    const across = (drift * Math.sin(a)) / speed;
    check(
      Math.abs(across) <= 1,
      'The cross current is faster than the boat, so this track can’t be held.',
      'drift',
    );
    const sog = speed * Math.sqrt(1 - across * across) + drift * Math.cos(a);
    check(sog > 1e-9, 'The current cancels all forward progress on this track.', 'drift');
    const correction = clean(-degrees(Math.asin(across)));
    return {
      steer: compass(track + correction),
      sog,
      correction,
      toward:
        correction > 0
          ? 'To starboard of the track'
          : correction < 0
            ? 'To port of the track'
            : 'Straight along the track',
      effect: clean(sog - speed),
      time: distance === null ? null : duration((distance / sog) * 60),
    };
  },
  examples: [
    {
      title: 'Crossing a channel',
      inputs: { track: 90, speed: 6, set: 20, drift: 1.5, distance: 12 },
      outputs: { steer: 103.5870931, sog: 6.345113891, correction: 13.58709308 },
    },
    {
      title: 'Beam current setting east',
      inputs: { track: 0, speed: 6, set: 90, drift: 3 },
      outputs: { steer: 330, correction: -30, sog: 5.196152423, toward: 'To port of the track' },
    },
    {
      title: 'Current dead astern',
      inputs: { track: 180, speed: 5, set: 180, drift: 2, distance: 10.5 },
      outputs: { steer: 180, sog: 7, time: '1 h 30 min' },
    },
    {
      title: 'Foul tide on the bow',
      inputs: { track: 300, speed: 8, set: 150, drift: 2.5 },
      outputs: { steer: 308.9892993, sog: 5.736676805 },
    },
  ],
  refusals: [
    { inputs: { track: 0, speed: 2, set: 90, drift: 3 }, message: 'cross current' },
    { inputs: { track: 0, speed: 2, set: 180, drift: 3 }, message: 'forward progress' },
  ],
});
