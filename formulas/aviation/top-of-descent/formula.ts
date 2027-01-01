import { check, defineFormula, degrees, f, radians } from 'formulast';
import { duration, NM_FT, need, PLANNING } from '../_shared/flight';

export default defineFormula({
  title: 'Top of descent',
  summary:
    'Finds where to begin a descent and the vertical speed to fly, or the climb rate a gradient demands.',
  about:
    'Pick what you know: a path angle, a vertical speed, a gradient in feet per nautical mile, or the distance available. The rest follow from your ground speed. A 3° path loses about 318 ft per nautical mile, close to the pilot’s rule of 3 miles per 1,000 ft. The same geometry serves climbs, such as turning a published departure gradient into feet per minute. It assumes a steady ground speed along the whole path.',
  tags: [
    'descent planning',
    'vertical speed',
    'climb gradient',
    'ft per nm',
    '3 degree glidepath',
    'rate of descent',
    'when to start descent',
  ],
  equation:
    'gradient (ft/nmi) = 6,076.1 × tan(angle)\ndistance = height change ÷ gradient\nvertical speed = gradient × ground speed ÷ 60',
  sources: [
    {
      title: 'FAA, Instrument Procedures Handbook (FAA-H-8083-16)',
      url: 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/instrument_procedures_handbook',
    },
  ],
  caution: PLANNING,
  inputs: {
    from: f.number({ label: 'Starting altitude', unit: 'ft', min: -1500, max: 60000 }),
    to: f.number({ label: 'Target altitude', unit: 'ft', min: -1500, max: 60000 }),
    groundSpeed: f.number({ label: 'Ground speed', unit: 'kt', min: 20, max: 1000 }),
    by: f.choice({
      label: 'Plan by',
      default: 'angle',
      options: {
        angle: 'Path angle',
        rate: 'Vertical speed',
        gradient: 'Gradient',
        distance: 'Distance available',
      },
    }),
    angle: f.number({
      label: 'Path angle',
      unit: '°',
      min: 0.5,
      max: 20,
      default: 3,
      when: { by: 'angle' },
    }),
    rate: f.number({
      label: 'Vertical speed',
      unit: 'ft/min',
      min: 50,
      max: 10000,
      default: 500,
      when: { by: 'rate' },
    }),
    gradient: f.number({
      label: 'Gradient',
      unit: 'ft/nmi',
      min: 20,
      max: 3000,
      default: 200,
      when: { by: 'gradient' },
    }),
    available: f.optional(
      f.number({
        label: 'Distance available',
        unit: 'nmi',
        min: 0.1,
        max: 1000,
        when: { by: 'distance' },
      }),
    ),
  },
  outputs: {
    distance: f.number({ label: 'Distance needed', unit: 'nmi', decimals: 1 }),
    verticalSpeed: f.number({ label: 'Vertical speed', unit: 'ft/min', decimals: 0 }),
    phase: f.text({ label: 'Phase' }),
    slope: f.number({ label: 'Gradient', unit: 'ft/nmi', decimals: 0 }),
    pathAngle: f.number({ label: 'Path angle', unit: '°', decimals: 2 }),
    grade: f.percent({ label: 'Gradient as a percentage', decimals: 1 }),
    time: f.text({ label: 'Time taken' }),
  },
  headline: { by: { gradient: 'verticalSpeed', distance: 'verticalSpeed' } },
  compute: (i) => {
    const h = Math.abs(i.from - i.to);
    check(h > 0, 'The target altitude must differ from the starting altitude.', 'to');
    const perMin = i.groundSpeed / 60;
    const slope =
      i.by === 'angle'
        ? NM_FT * Math.tan(radians(i.angle))
        : i.by === 'rate'
          ? i.rate / perMin
          : i.by === 'gradient'
            ? i.gradient
            : h / need(i.available, 'available', 'the distance available');
    const distance = h / slope;
    const verticalSpeed = slope * perMin;
    return {
      distance,
      verticalSpeed,
      phase: i.to < i.from ? 'Descent' : 'Climb',
      slope,
      pathAngle: degrees(Math.atan(slope / NM_FT)),
      grade: (slope / NM_FT) * 100,
      time: duration(h / verticalSpeed),
    };
  },
  examples: [
    {
      title: '3° descent from cruise',
      inputs: { from: 9500, to: 1500, groundSpeed: 140 },
      outputs: { distance: 25.12280977, verticalSpeed: 743.0166783, phase: 'Descent' },
    },
    {
      title: 'Descent at 500 ft/min',
      inputs: { from: 7000, to: 2000, groundSpeed: 120, by: 'rate', rate: 500 },
      outputs: { distance: 20, slope: 250, time: '10 min' },
    },
    {
      title: 'Departure climb gradient',
      inputs: { from: 500, to: 3500, groundSpeed: 90, by: 'gradient', gradient: 300 },
      outputs: { verticalSpeed: 450, distance: 10, phase: 'Climb' },
    },
    {
      title: 'Crossing restriction 30 nmi ahead',
      inputs: { from: 24000, to: 12000, groundSpeed: 300, by: 'distance', available: 30 },
      outputs: { verticalSpeed: 2000, slope: 400, time: '6 min' },
    },
  ],
  refusals: [{ inputs: { from: 3000, to: 3000, groundSpeed: 100 }, message: 'differ' }],
});
