import { check, defineFormula, degrees, f, formatNumber, radians } from 'formulast';

export default defineFormula({
  title: 'Roof pitch',
  summary:
    'Converts roof pitch between rise over 12, degrees, and percent, and gives rafter length.',
  about:
    'Roof pitch is the rise over a horizontal run. North America writes it as inches of rise per 12 inches of run, and most other places use degrees or percent. Enter whichever you know. Add the horizontal run from wall to ridge to get the rafter length and ridge height. The area factor turns a flat footprint into sloped roof area.',
  tags: [
    'roof pitch',
    'roof slope',
    'rafter length',
    'pitch to degrees',
    'slope',
    'roofing',
    'carpentry',
    'angle',
    'what is my roof pitch',
  ],
  equation:
    'slope = rise ÷ run\nangle = atan(slope)\narea factor = √(1 + slope²)\nrafter = run × area factor',
  inputs: {
    given: f.choice({
      label: 'I know the',
      default: 'x12',
      options: {
        x12: 'Rise per 12 of run',
        angle: 'Angle in degrees',
        percent: 'Slope in percent',
        measured: 'Measured rise and run',
      },
    }),
    value: f.number({
      label: 'Rise per 12 of run',
      min: 0,
      max: 240,
      step: 0.5,
      follows: {
        given: {
          angle: { label: 'Angle', unit: '°', max: 87.13 },
          percent: { label: 'Slope in percent', max: 2000 },
          measured: { label: 'Measured rise', max: 100000 },
        },
      },
    }),
    run: f.optional(
      f.number({
        when: { given: 'measured' },
        label: 'Measured run',
        min: 0.001,
        max: 100000,
        help: 'Same unit as the rise. ',
      }),
    ),
    span: f.optional(
      f.number({
        label: 'Horizontal run to the ridge',
        min: 0.001,
        max: 100000,
        help: 'Optional, in any unit. Adds rafter length in that unit.',
      }),
    ),
  },
  outputs: {
    angle: f.number({ label: 'Roof angle', unit: '°', decimals: 2 }),
    pitch: f.text({ label: 'Pitch (rise : 12)' }),
    per12: f.number({ label: 'Rise per 12', decimals: 2 }),
    percent: f.percent({ label: 'Slope', decimals: 1 }),
    factor: f.number({ label: 'Roof area factor', decimals: 4 }),
    rafter: f.optional(f.number({ label: 'Rafter length', decimals: 2 })),
    height: f.optional(f.number({ label: 'Ridge height', decimals: 2 })),
  },
  headline: { given: { angle: 'pitch' } },
  compute: ({ given, value, run, span }) => {
    let slope: number;
    if (given === 'x12') slope = value / 12;
    else if (given === 'percent') slope = value / 100;
    else if (given === 'angle') {
      slope = Math.tan(radians(value));
    } else {
      check(run !== null, 'Enter the measured run.', 'run');
      slope = value / run;
    }
    check(
      slope <= 20,
      'That slope is nearly vertical. Check the value and what it measures.',
      'value',
    );
    const factor = Math.hypot(1, slope);
    return {
      angle: degrees(Math.atan(slope)),
      pitch: `${formatNumber(Number((slope * 12).toFixed(2)))} : 12`,
      per12: slope * 12,
      percent: slope * 100,
      factor,
      rafter: span === null ? null : span * factor,
      height: span === null ? null : span * slope,
    };
  },
  examples: [
    {
      title: '6:12 pitch over a 12 ft run',
      inputs: { value: 6, span: 12 },
      outputs: { angle: 26.57, percent: 50, factor: 1.118, rafter: 13.42, height: 6 },
      tolerance: 0.005,
    },
    {
      title: '45 degrees',
      inputs: { given: 'angle', value: 45 },
      outputs: { per12: 12, pitch: '12 : 12', factor: Math.SQRT2 },
    },
    {
      title: '30% slope',
      inputs: { given: 'percent', value: 30 },
      outputs: { angle: 16.6992442, per12: 3.6 },
    },
    {
      title: 'Measured 3 over 4',
      inputs: { given: 'measured', value: 3, run: 4, span: 8 },
      outputs: { per12: 9, factor: 1.25, rafter: 10 },
    },
  ],
  refusals: [{ inputs: { given: 'angle', value: 95 }, message: 'at most 87.13' }],
});
