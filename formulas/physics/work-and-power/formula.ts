import { check, defineFormula, f, radians } from 'formulast';
import { clean, textbook } from '../_shared/mechanics';

export default defineFormula({
  title: 'Work and power',
  summary:
    'Works out the work done by a force over a distance, the power it takes, and the input needed after losses.',
  about:
    'Work is the part of a force along the direction of motion times the distance moved. A force at right angles to the motion does no work, and one that opposes it does negative work. Add the time taken to get average power. Efficiency below 100% shows how much energy and power a machine must take in to deliver that work. The force and its angle are assumed constant along the path.',
  tags: [
    'work',
    'power',
    'mechanical work',
    'efficiency',
    'watts',
    'joules',
    'horsepower',
    'how much power',
    'work done by a force',
  ],
  equation: 'W = F·d·cos θ\nP = W ÷ t\ninput = W ÷ efficiency',
  sources: [textbook(1, '7-1-work', 'Work'), textbook(1, '7-4-power', 'Power')],
  inputs: {
    force: f.number({ label: 'Force', unit: 'N', min: 0, max: 1e15 }),
    distance: f.number({ label: 'Distance moved', unit: 'm', min: 0, max: 1e12 }),
    angle: f.number({
      label: 'Angle between force and motion',
      unit: '°',
      min: 0,
      max: 180,
      default: 0,
      help: '0° when pushing straight along the path.',
    }),
    time: f.optional(f.number({ label: 'Time taken', unit: 's', min: 1e-9, max: 1e12 })),
    efficiency: f.percent({
      label: 'Efficiency',
      min: 0.1,
      max: 100,
      default: 100,
      help: 'Share of the input energy that becomes this work.',
    }),
  },
  outputs: {
    work: f.number({ label: 'Work', unit: 'J' }),
    power: f.optional(f.number({ label: 'Average power', unit: 'W' })),
    horsepower: f.optional(f.number({ label: 'Average power in horsepower', unit: 'hp' })),
    speed: f.optional(f.number({ label: 'Average speed', unit: 'm/s' })),
    along: f.number({ label: 'Force along the motion', unit: 'N' }),
    kwh: f.number({ label: 'Work in kilowatt-hours', unit: 'kWh' }),
    inputEnergy: f.optional(f.number({ label: 'Energy input needed', unit: 'J' })),
    inputPower: f.optional(f.number({ label: 'Power input needed', unit: 'W' })),
    lost: f.optional(f.number({ label: 'Energy lost', unit: 'J' })),
  },
  compute: ({ force, distance, angle, time, efficiency }) => {
    const along = clean(force * Math.cos(radians(angle)), force);
    const work = along * distance;
    const lossy = efficiency < 100;
    check(
      !lossy || along >= 0,
      'Efficiency applies only when the force acts with the motion. Use an angle up to 90°.',
      'angle',
    );
    const power = time === null ? null : work / time;
    const input = work / (efficiency / 100);
    return {
      work,
      power,
      horsepower: power === null ? null : power / 745.69987158227,
      speed: time === null ? null : distance / time,
      along,
      kwh: work / 3.6e6,
      inputEnergy: lossy ? input : null,
      inputPower: lossy && time !== null ? input / time : null,
      lost: lossy ? input - work : null,
    };
  },
  examples: [
    {
      title: 'Hoist lifting a load',
      inputs: { force: 2000, distance: 6, time: 10, efficiency: 80 },
      outputs: {
        work: 12000,
        power: 1200,
        inputPower: 1500,
        inputEnergy: 15000,
        lost: 3000,
        horsepower: 1.60922651,
      },
    },
    {
      title: 'Pulling a sled at an angle',
      inputs: { force: 100, distance: 20, angle: 30 },
      outputs: { work: 1732.05081, power: null },
    },
    {
      title: 'Friction opposing motion',
      inputs: { force: 40, distance: 5, angle: 180 },
      outputs: { work: -200 },
    },
    {
      title: 'Carrying a bag level',
      inputs: { force: 50, distance: 10, angle: 90 },
      outputs: { work: 0 },
    },
  ],
  refusals: [
    { inputs: { force: 10, distance: 2, angle: 120, efficiency: 50 }, message: 'Efficiency' },
  ],
});
