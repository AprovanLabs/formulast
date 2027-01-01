import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Overall equipment effectiveness',
  summary: 'Scores a production run by availability, performance, and quality.',
  about:
    'Overall equipment effectiveness is the share of planned production time that made good parts at full speed. It splits losses three ways: stops hurt availability, slow running hurts performance, and rejects hurt quality. Planned time excludes breaks and unscheduled hours. Around 85% is often quoted as world class for discrete manufacturing. Performance over 100% means the ideal cycle time is set too slow.',
  tags: [
    'oee',
    'overall equipment effectiveness',
    'manufacturing',
    'lean',
    'availability',
    'downtime',
    'production',
    'six sigma',
    'what is my oee',
  ],
  equation:
    'availability = run time ÷ planned time\nperformance = ideal cycle time × total count ÷ run time\nquality = good count ÷ total count\nOEE = availability × performance × quality',
  sources: [{ title: 'Vorne, Calculating OEE', url: 'https://www.oee.com/calculating-oee/' }],
  inputs: {
    planned: f.number({ label: 'Planned production time', unit: 'min', min: 1, max: 1e6 }),
    downtime: f.number({ label: 'Stop time', unit: 'min', min: 0, max: 1e6 }),
    cycle: f.number({ label: 'Ideal cycle time', unit: 's/part', min: 0.001, max: 1e6, step: 0.1 }),
    total: f.integer({ label: 'Total parts made', min: 1, max: 1e10 }),
    rejects: f.integer({ label: 'Rejected parts', min: 0, max: 1e10, default: 0 }),
  },
  outputs: {
    oee: f.percent({ label: 'OEE', decimals: 2 }),
    availability: f.percent({ label: 'Availability', decimals: 2 }),
    performance: f.percent({ label: 'Performance', decimals: 2 }),
    quality: f.percent({ label: 'Quality', decimals: 2 }),
    runTime: f.number({ label: 'Run time', unit: 'min', decimals: 1 }),
    productive: f.number({ label: 'Fully productive time', unit: 'min', decimals: 1 }),
    good: f.integer({ label: 'Good parts' }),
  },
  compute: ({ planned, downtime, cycle, total, rejects }) => {
    check(downtime < planned, 'Stop time must be less than planned time.', 'downtime');
    check(rejects <= total, 'Rejects can’t exceed the total count.', 'rejects');
    const runTime = planned - downtime;
    const good = total - rejects;
    const a = runTime / planned;
    const p = (cycle * total) / (runTime * 60);
    const q = good / total;
    return {
      oee: a * p * q * 100,
      availability: a * 100,
      performance: p * 100,
      quality: q * 100,
      runTime,
      productive: (good * cycle) / 60,
      good,
    };
  },
  examples: [
    {
      title: 'One shift on a packaging line',
      inputs: { planned: 420, downtime: 47, cycle: 1, total: 19271, rejects: 423 },
      outputs: { availability: 88.81, performance: 86.11, quality: 97.8, oee: 74.79, good: 18848 },
      tolerance: 0.01,
    },
    {
      title: 'World-class benchmark',
      inputs: { planned: 1000, downtime: 100, cycle: 60, total: 855, rejects: 9 },
      outputs: { availability: 90, performance: 95, quality: 98.9473684, oee: 84.6 },
    },
  ],
  refusals: [{ inputs: { planned: 60, downtime: 60, cycle: 1, total: 10 }, message: 'Stop time' }],
});
