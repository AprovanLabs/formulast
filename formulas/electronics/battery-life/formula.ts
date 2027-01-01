import { check, defineFormula, f } from 'formulast';

function duration(hours: number) {
  const say = (v: number, u: string) => {
    const n = v >= 100 ? Math.round(v) : Number(v.toFixed(1));
    return `${n} ${u}${n === 1 ? '' : 's'}`;
  };
  if (hours < 1) return say(hours * 60, 'minute');
  if (hours < 48) return say(hours, 'hour');
  if (hours < 24 * 730) return say(hours / 24, 'day');
  return say(hours / 8766, 'year');
}

export default defineFormula({
  title: 'Battery life',
  summary:
    'Estimates battery runtime from capacity and the current a device draws awake and asleep.',
  about:
    'Runtime is the usable charge divided by the average current. For devices that sleep between bursts, give the sleep current and the share of time spent awake. Usable capacity allows for the charge you can’t reach before the device cuts out. Heavy loads, cold, and age all reduce capacity, and self-discharge limits estimates that run into years.',
  tags: [
    'battery',
    'runtime',
    'mah',
    'battery life',
    'sleep current',
    'duty cycle',
    'iot',
    'power',
    'how long will my battery last',
  ],
  equation:
    'I avg = I awake × duty + I asleep × (1 − duty) + self-discharge\nruntime = capacity × usable share ÷ I avg',
  inputs: {
    capacity: f.number({ label: 'Battery capacity', unit: 'mAh', min: 1, max: 1e7 }),
    active: f.number({ label: 'Current when awake', unit: 'mA', min: 0.0001, max: 1e6 }),
    duty: f.percent({ label: 'Time spent awake', min: 0, max: 100, default: 100, step: 1 }),
    sleep: f.number({
      label: 'Current when asleep',
      unit: 'mA',
      min: 0,
      max: 1e6,
      default: 0,
      step: 0.01,
    }),
    usable: f.percent({
      label: 'Usable capacity',
      min: 1,
      max: 100,
      default: 85,
      help: 'Allows for cutoff voltage, temperature, and aging.',
    }),
    selfDischarge: f.percent({
      label: 'Self-discharge per month',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
      help: 'Roughly 2–3% for lithium-ion and under 1% for alkaline.',
    }),
  },
  outputs: {
    runtime: f.text({ label: 'Estimated runtime' }),
    hours: f.number({ label: 'Runtime in hours', unit: 'h', decimals: 1 }),
    days: f.number({ label: 'Runtime in days', unit: 'days', decimals: 1 }),
    average: f.number({ label: 'Average current', unit: 'mA' }),
    charge: f.number({ label: 'Usable charge', unit: 'mAh' }),
  },
  compute: ({ capacity, active, duty, sleep, usable, selfDischarge }) => {
    const d = duty / 100;
    const average = active * d + sleep * (1 - d) + (capacity * selfDischarge) / 100 / 730.5;
    const charge = (capacity * usable) / 100;
    check(average > 0, 'The device draws no current. Add sleep current or time awake.', 'duty');
    const hours = charge / average;
    return { runtime: duration(hours), hours, days: hours / 24, average, charge };
  },
  examples: [
    {
      title: 'Sensor that wakes briefly',
      inputs: { capacity: 2000, active: 80, duty: 1, sleep: 0.05 },
      outputs: { average: 0.8495, charge: 1700, hours: 2001.17716, runtime: '83.4 days' },
    },
    {
      title: 'Steady load',
      inputs: { capacity: 2500, active: 250, usable: 100 },
      outputs: { hours: 10, runtime: '10 hours' },
    },
    {
      title: 'With self-discharge',
      inputs: { capacity: 730.5, active: 0.9, usable: 100, selfDischarge: 10 },
      outputs: { average: 1, hours: 730.5 },
    },
  ],
  refusals: [{ inputs: { capacity: 100, active: 1, duty: 0 }, message: 'no current' }],
});
