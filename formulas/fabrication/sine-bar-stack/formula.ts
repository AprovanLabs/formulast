import { check, defineFormula, degrees, f, radians } from 'formulast';
import { given, length, lengthOut, unitsField } from '../_shared/shop';

export default defineFormula({
  title: 'Sine bar stack',
  summary:
    'Finds the gauge block height that sets a sine bar to an angle, or the angle a stack gives.',
  about:
    'A sine bar or sine plate rests on two rollers a known distance apart. Raising one roller on a stack of gauge blocks tilts the bar. Give the angle to find the stack, or the stack to find the angle. The bar length is the center distance between rollers. The sensitivity figure shows how far the angle moves for a small error in stack height. That error grows quickly at steep angles, so sine bars are usually kept below about 45°. The result assumes a flat reference surface and ignores compound angles.',
  tags: [
    'sine bar',
    'sine plate',
    'gauge blocks',
    'gage block stack',
    'angle setup',
    'metrology',
    'inspection',
    'how to set up a sine bar',
  ],
  equation: 'H = L × sin θ\nθ = arcsin(H ÷ L)\nΔθ = ΔH ÷ (L × cos θ)  (radians)',
  sources: [{ title: 'Sine bar, Wikipedia', url: 'https://en.wikipedia.org/wiki/Sine_bar' }],
  inputs: {
    units: unitsField(),
    bar: length('Roller center distance', 10, 2000, { default: 100, us: 5 }),
    angle: f.optional(
      f.number({
        label: 'Angle',
        unit: '°',
        min: 0,
        max: 80,
        help: 'Fill in this or the stack height.',
      }),
    ),
    stack: f.optional(length('Stack height', 0, 2000)),
  },
  solve: { inputs: ['angle', 'stack'], count: 1 },
  headline: 'lead',
  outputs: {
    lead: f.text({ label: 'Solved' }),
    height: lengthOut('Gauge block stack', 4),
    tilt: f.number({ label: 'Angle', unit: '°', decimals: 4 }),
    dms: f.text({ label: 'Angle in degrees, minutes, seconds' }),
    sensitivity: f.number({
      label: 'Angle change per 0.01 mm of stack',
      unit: '″',
      decimals: 1,
      follows: { units: { us: { label: 'Angle change per 0.0001 in of stack' } } },
    }),
  },
  compute: ({ units, bar, angle, stack }) => {
    given(1, [angle, stack], 'Give either an angle or a stack height.');
    let th: number;
    let h: number;
    if (angle !== null) {
      th = radians(angle);
      h = bar * Math.sin(th);
    } else {
      h = stack!;
      check(h <= bar * Math.sin(radians(80)), 'That stack would tilt the bar past 80°.', 'stack');
      th = Math.asin(h / bar);
    }
    const deg = angle ?? degrees(th);
    const secs = Math.round(deg * 3600);
    const step = units === 'us' ? 0.0001 : 0.01;
    return {
      lead: angle !== null ? 'height' : 'tilt',
      height: h,
      tilt: deg,
      dms: `${Math.floor(secs / 3600)}° ${Math.floor((secs % 3600) / 60)}′ ${secs % 60}″`,
      sensitivity: degrees(step / (bar * Math.cos(th))) * 3600,
    };
  },
  examples: [
    {
      title: '30° on a 100 mm bar',
      inputs: { angle: 30 },
      outputs: { height: 50.0, tilt: 30, dms: '30° 0′ 0″', sensitivity: 23.81740828 },
    },
    {
      title: '15.5° on a 5 in bar',
      inputs: { units: 'us', angle: 15.5 },
      outputs: { height: 1.33619188, tilt: 15.5, dms: '15° 30′ 0″', sensitivity: 4.280993934 },
    },
    {
      title: 'Angle from a 25 mm stack',
      inputs: { bar: 200, stack: 25 },
      outputs: { height: 25, tilt: 7.180755781, dms: '7° 10′ 51″', sensitivity: 10.39476917 },
    },
    {
      title: 'Angle on a 10 in bar',
      inputs: { units: 'us', bar: 10, stack: 2.5 },
      outputs: { height: 2.5, tilt: 14.47751219, dms: '14° 28′ 39″', sensitivity: 2.130293759 },
    },
  ],
  refusals: [{ inputs: { stack: 120 }, message: 'past 80°' }],
});
