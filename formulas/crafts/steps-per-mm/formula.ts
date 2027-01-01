import { check, defineFormula, f, round } from 'formulast';
import { need } from '../_shared/common';

const CAL = ['calSteps', 'calRotation'];
const MICRO = {
  m1: '1 (full steps)',
  m2: '2',
  m4: '4',
  m8: '8',
  m16: '16',
  m32: '32',
  m64: '64',
  m128: '128',
  m256: '256',
};

const steps = (label: string, mode: string) =>
  f.optional(f.number({ label, unit: 'steps/mm', min: 0.1, max: 1000000, when: { mode } }));
const rotation = (label: string, mode: string) =>
  f.optional(f.number({ label, unit: 'mm', min: 0.01, max: 10000, when: { mode } }));

export default defineFormula({
  title: 'Steps per mm',
  summary:
    'Works out stepper motor steps per mm and Klipper rotation distance for belts, screws, and extruders.',
  about:
    'Firmware such as Marlin counts microsteps per millimetre. Klipper instead stores the distance moved in one full turn. Both follow from the same hardware. When you set a gear ratio, the rotation distance is per turn of the final gear and belongs in the config together with that gear_ratio, while steps per mm already includes the gearing. An extruder value from the gear diameter is only a starting point, so calibrate it by extruding slowly and measuring. Klipper advises against calibrating X, Y, and Z this way, since the hardware figures are more accurate.',
  tags: [
    'rotation distance',
    'klipper',
    'e-steps',
    'extruder calibration',
    '3d printing',
    'marlin',
    'stepper motor',
    'lead screw',
    'how to calibrate e-steps',
  ],
  equation:
    'belt rotation distance = pitch × pulley teeth\nscrew rotation distance = pitch × thread starts\nextruder rotation distance = π × drive gear diameter\ngear ratio = driven teeth ÷ driving teeth\nsteps per mm = full steps × microsteps × gear ratio ÷ rotation distance\ncalibrated steps = old steps × requested ÷ actual\ncalibrated rotation distance = old distance × actual ÷ requested',
  sources: [
    {
      title: 'Klipper documentation, Rotation distance',
      url: 'https://www.klipper3d.org/Rotation_Distance.html',
    },
    {
      title: 'Ellis’ Print Tuning Guide, Extruder Calibration',
      url: 'https://ellis3dp.com/Print-Tuning-Guide/articles/extruder_calibration.html',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Start from',
      default: 'belt',
      options: {
        belt: 'Belt and pulley',
        screw: 'Lead screw',
        extruder: 'Extruder drive gear',
        fromSteps: 'Known steps per mm',
        fromRotation: 'Known rotation distance',
        calSteps: 'Calibration of steps per mm',
        calRotation: 'Calibration of rotation distance',
      },
    }),
    beltPitch: f.number({
      label: 'Belt pitch',
      unit: 'mm',
      min: 0.5,
      max: 50,
      default: 2,
      when: { mode: 'belt' },
      help: 'Distance between teeth. GT2 belts are 2 mm.',
    }),
    teeth: f.optional(
      f.integer({ label: 'Pulley teeth', min: 6, max: 500, when: { mode: 'belt' } }),
    ),
    screwPitch: f.number({
      label: 'Thread pitch',
      unit: 'mm',
      min: 0.2,
      max: 100,
      default: 2,
      when: { mode: 'screw' },
      help: 'Distance between neighboring grooves. M6 rod is 1 mm, M8 is 1.25 mm, T8 is 2 mm.',
    }),
    starts: f.optional(
      f.integer({
        label: 'Thread starts',
        min: 1,
        max: 20,
        when: { mode: 'screw' },
        help: 'Number of separate threads. Common T8 screws have 4, threaded rod has 1. If you know the lead, enter it as the pitch with 1 start.',
      }),
    ),
    gearDiameter: f.optional(
      f.number({
        label: 'Drive gear diameter',
        unit: 'mm',
        min: 2,
        max: 100,
        when: { mode: 'extruder' },
        help: 'Effective diameter where the gear grips the filament.',
      }),
    ),
    knownSteps: steps('Known steps per mm', 'fromSteps'),
    knownRotation: rotation('Known rotation distance', 'fromRotation'),
    oldSteps: steps('Current steps per mm', 'calSteps'),
    oldRotation: rotation('Current rotation distance', 'calRotation'),
    requested: f.optional(
      f.number({
        label: 'Distance requested',
        unit: 'mm',
        min: 1,
        max: 10000,
        when: { mode: CAL },
      }),
    ),
    actual: f.optional(
      f.number({
        label: 'Distance actually moved',
        unit: 'mm',
        min: 0.1,
        max: 20000,
        when: { mode: CAL },
        help: 'For an extruder, the mark distance before minus the mark distance after.',
      }),
    ),
    motor: f.choice({
      label: 'Motor step angle',
      default: 's200',
      options: { s200: '1.8° (200 full steps)', s400: '0.9° (400 full steps)' },
    }),
    microsteps: f.choice({ label: 'Microsteps', default: 'm16', options: MICRO }),
    driven: f.number({
      label: 'Gear ratio, driven teeth',
      min: 0.1,
      max: 10000,
      default: 1,
      help: 'The first number of a ratio such as 50:17. Leave both at 1 without gearing.',
    }),
    driving: f.number({
      label: 'Gear ratio, driving teeth',
      min: 0.1,
      max: 10000,
      default: 1,
      help: 'The second number of a ratio such as 50:17.',
    }),
  },
  outputs: {
    stepsPerMm: f.number({ label: 'Steps per mm', unit: 'steps/mm', decimals: 2 }),
    rotationDistance: f.number({
      label: 'Klipper rotation distance',
      unit: 'mm',
      decimals: 3,
      help: 'Per turn of the final gear when a gear ratio is set, otherwise per motor turn.',
    }),
    gearRatio: f.optional(f.text({ label: 'Klipper gear_ratio to set with it' })),
    perMotorTurn: f.optional(
      f.number({
        label: 'Distance per motor turn',
        unit: 'mm',
        decimals: 3,
        help: 'The rotation distance to use if gear_ratio is left out of the config.',
      }),
    ),
    error: f.optional(f.percent({ label: 'Measured error', decimals: 2 })),
    note: f.optional(f.text({ label: 'Note' })),
    resolution: f.number({ label: 'Travel per microstep', unit: 'µm', decimals: 2 }),
    stepsPerTurn: f.integer({ label: 'Microsteps per motor turn' }),
  },
  headline: { mode: { fromSteps: 'rotationDistance', calRotation: 'rotationDistance' } },
  compute: (i) => {
    const perTurn = Number(i.motor.slice(1)) * Number(i.microsteps.slice(1));
    const ratio = i.driven / i.driving;
    check(ratio >= 0.01 && ratio <= 1000, 'Use a gear ratio between 1:100 and 1000:1.', 'driven');
    const k = perTurn * ratio;
    let rd: number;
    let error: number | null = null;
    let note: string | null = null;
    if (i.mode === 'belt') rd = i.beltPitch * need(i.teeth, 'teeth', 'number of pulley teeth');
    else if (i.mode === 'screw')
      rd = i.screwPitch * need(i.starts, 'starts', 'number of thread starts');
    else if (i.mode === 'extruder') {
      rd = Math.PI * need(i.gearDiameter, 'gearDiameter', 'drive gear diameter');
      note = 'This is a starting estimate. Calibrate it by measuring an extrusion.';
    } else if (i.mode === 'fromSteps') rd = k / need(i.knownSteps, 'knownSteps', 'steps per mm');
    else if (i.mode === 'fromRotation')
      rd = need(i.knownRotation, 'knownRotation', 'rotation distance');
    else {
      const old =
        i.mode === 'calSteps'
          ? k / need(i.oldSteps, 'oldSteps', 'current steps per mm')
          : need(i.oldRotation, 'oldRotation', 'current rotation distance');
      const want = need(i.requested, 'requested', 'distance requested');
      const got = need(i.actual, 'actual', 'distance actually moved');
      rd = (old * got) / want;
      error = (got / want - 1) * 100;
      if (Math.abs(got - want) > 2)
        note = 'The error is over 2 mm. Apply the new value and measure again.';
    }
    const geared = ratio !== 1;
    return {
      stepsPerMm: k / rd,
      rotationDistance: rd,
      gearRatio: geared ? `${i.driven}:${i.driving}` : null,
      perMotorTurn: geared ? rd / ratio : null,
      error: error === null ? null : round(error, 9),
      note,
      resolution: (rd / k) * 1000,
      stepsPerTurn: perTurn,
    };
  },
  examples: [
    {
      title: 'GT2 belt on a 20-tooth pulley',
      inputs: { teeth: 20 },
      outputs: { stepsPerMm: 80, rotationDistance: 40, resolution: 12.5 },
    },
    {
      title: 'T8 lead screw',
      inputs: { mode: 'screw', starts: 4 },
      outputs: { stepsPerMm: 400, rotationDistance: 8 },
    },
    {
      title: '16-tooth pulley on a 0.9° motor',
      inputs: { teeth: 16, motor: 's400' },
      outputs: { stepsPerMm: 200, rotationDistance: 32 },
    },
    {
      title: 'Geared extruder estimate',
      inputs: { mode: 'extruder', gearDiameter: 7.3, driven: 50, driving: 17 },
      outputs: {
        stepsPerMm: 410.391473,
        rotationDistance: 22.933626,
        perMotorTurn: 7.797433,
        gearRatio: '50:17',
      },
      tolerance: 0.00001,
    },
    {
      title: '415 e-steps to rotation distance',
      inputs: { mode: 'fromSteps', knownSteps: 415 },
      outputs: { rotationDistance: 7.710843 },
      tolerance: 0.00001,
    },
    {
      title: 'Rotation distance 8 at 32 microsteps',
      inputs: { mode: 'fromRotation', knownRotation: 8, microsteps: 'm32' },
      outputs: { stepsPerMm: 800 },
    },
    {
      title: 'E-steps calibration',
      inputs: { mode: 'calSteps', oldSteps: 93, requested: 100, actual: 96 },
      outputs: { stepsPerMm: 96.875, rotationDistance: 33.032258, error: -4 },
      tolerance: 0.00001,
    },
    {
      title: 'Klipper extruder calibration',
      inputs: {
        mode: 'calRotation',
        oldRotation: 22.6789,
        requested: 50,
        actual: 49,
        driven: 50,
        driving: 17,
      },
      outputs: { rotationDistance: 22.225322, stepsPerMm: 423.470342 },
      tolerance: 0.00001,
    },
  ],
  refusals: [
    { inputs: {}, message: 'pulley teeth' },
    { inputs: { mode: 'calSteps', oldSteps: 93, requested: 100 }, message: 'actually moved' },
  ],
});
