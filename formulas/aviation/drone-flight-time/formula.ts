import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Drone flight time',
  summary:
    'Estimates how long a multirotor can hover on its battery and how much spare thrust it has.',
  about:
    'Size a battery or check a build. Hover power comes from the all-up weight divided by the efficiency of the motor and propeller at hover thrust, which makers list in their thrust tables. Small fast propellers give around 3 to 5 g/W and large slow ones 8 to 12 g/W. Or enter a measured average current. A thrust-to-weight ratio of 2 is the usual minimum for steady control. Wind, hard maneuvering, cold, and aged cells all shorten real flights.',
  tags: [
    'quadcopter',
    'multirotor',
    'fpv',
    'thrust to weight',
    'hover time',
    'lipo',
    'endurance',
    'how long will my drone fly',
  ],
  equation:
    'power = weight ÷ efficiency + electronics\ncurrent = power ÷ voltage\nflight time = capacity × usable share ÷ current\nthrust-to-weight = motors × thrust per motor ÷ weight',
  inputs: {
    weight: f.number({
      label: 'All-up weight',
      unit: 'g',
      min: 5,
      max: 500000,
      help: 'Including the battery and payload.',
    }),
    capacity: f.number({ label: 'Battery capacity', unit: 'mAh', min: 50, max: 500000 }),
    cells: f.integer({ label: 'Battery cells in series', min: 1, max: 24, default: 4 }),
    cellVoltage: f.number({
      label: 'Nominal cell voltage',
      unit: 'V',
      min: 2,
      max: 4.5,
      default: 3.7,
      advanced: true,
    }),
    usable: f.percent({ label: 'Usable share of capacity', min: 10, max: 100, default: 80 }),
    motors: f.integer({ label: 'Number of motors', min: 1, max: 24, default: 4 }),
    thrust: f.number({ label: 'Maximum thrust per motor', unit: 'g', min: 1, max: 200000 }),
    by: f.choice({
      label: 'Estimate draw from',
      default: 'efficiency',
      options: { efficiency: 'Motor efficiency', current: 'Measured current' },
    }),
    efficiency: f.number({
      label: 'Efficiency at hover',
      unit: 'g/W',
      min: 1,
      max: 30,
      default: 7,
      when: { by: 'efficiency' },
    }),
    electronics: f.number({
      label: 'Electronics and payload draw',
      unit: 'W',
      min: 0,
      max: 10000,
      default: 5,
      advanced: true,
      when: { by: 'efficiency' },
    }),
    current: f.optional(
      f.number({
        label: 'Average current',
        unit: 'A',
        min: 0.05,
        max: 2000,
        when: { by: 'current' },
      }),
    ),
  },
  outputs: {
    flightTime: f.number({ label: 'Flight time', unit: 'min', decimals: 1 }),
    ratio: f.number({ label: 'Thrust-to-weight ratio', decimals: 2 }),
    verdict: f.text({ label: 'Thrust margin' }),
    hoverShare: f.percent({ label: 'Share of thrust used to hover', decimals: 0 }),
    draw: f.number({ label: 'Current draw', unit: 'A', decimals: 1 }),
    power: f.number({ label: 'Power draw', unit: 'W', decimals: 0 }),
    energy: f.number({ label: 'Usable energy', unit: 'Wh', decimals: 1 }),
    cRate: f.number({ label: 'Average discharge rate', unit: 'C', decimals: 1 }),
  },
  compute: (i) => {
    const v = i.cells * i.cellVoltage;
    let power: number;
    if (i.by === 'current') {
      check(i.current !== null, 'Enter the average current.', 'current');
      power = i.current * v;
    } else power = i.weight / i.efficiency + i.electronics;
    const draw = power / v;
    const ah = i.capacity / 1000;
    const used = (ah * i.usable) / 100;
    const ratio = (i.motors * i.thrust) / i.weight;
    check(ratio > 1, 'The motors can’t lift this weight. Add thrust or cut weight.', 'thrust');
    return {
      flightTime: (used / draw) * 60,
      ratio,
      verdict:
        ratio < 1.5
          ? 'Barely enough to control'
          : ratio < 2
            ? 'Sluggish'
            : ratio < 4
              ? 'Comfortable'
              : 'Very agile',
      hoverShare: 100 / ratio,
      draw,
      power,
      energy: used * v,
      cRate: draw / ah,
    };
  },
  examples: [
    {
      title: 'Camera quadcopter',
      inputs: {
        weight: 1600,
        capacity: 5000,
        cells: 4,
        thrust: 1000,
        efficiency: 8,
        electronics: 22,
      },
      outputs: {
        power: 222,
        draw: 15,
        flightTime: 16,
        ratio: 2.5,
        hoverShare: 40,
        energy: 59.2,
        cRate: 3,
      },
    },
    {
      title: 'Racing quad from measured current',
      inputs: { weight: 650, capacity: 1300, cells: 6, thrust: 1600, by: 'current', current: 20.8 },
      outputs: { flightTime: 3, cRate: 16, ratio: 9.846154, verdict: 'Very agile' },
    },
    {
      title: 'Heavily loaded hexacopter',
      inputs: {
        weight: 6000,
        capacity: 10000,
        cells: 6,
        motors: 6,
        thrust: 1250,
        efficiency: 10,
        electronics: 0,
        usable: 100,
      },
      outputs: { ratio: 1.25, verdict: 'Barely enough to control', flightTime: 22.2 },
    },
  ],
  refusals: [
    { inputs: { weight: 6000, capacity: 10000, motors: 6, thrust: 900 }, message: 'lift' },
  ],
});
