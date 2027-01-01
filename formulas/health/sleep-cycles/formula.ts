import { defineFormula, f, refuse } from 'formulast';

function readClock(text: string) {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(?:([ap])\.?\s*m?\.?)?$/i.exec(text.trim());
  if (!m) refuse('Write a time such as 07:00 or 7:00 am.', 'time');
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (min > 59 || h > 23 || (m[3] && (h < 1 || h > 12)))
    refuse('Write a time such as 07:00 or 7:00 am.', 'time');
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return { minutes: h * 60 + min, twelve: !!m[3] };
}

const two = (n: number) => String(n).padStart(2, '0');

function show(total: number, twelve: boolean) {
  const t = ((Math.round(total) % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  const m = two(t % 60);
  return twelve ? `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}` : `${two(h)}:${m}`;
}

const span = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

export default defineFormula({
  title: 'Sleep cycles',
  summary: 'Suggests bedtimes or wake-up times that fall at the end of a sleep cycle.',
  about:
    'Sleep runs in cycles that average about 90 minutes in adults, and waking near the end of one can feel easier than waking from deep sleep. This counts whole cycles back from your alarm, or forward from bedtime, and adds time to fall asleep. Real cycles vary from about 70 to 120 minutes between people and through the night, so total sleep matters more than hitting an exact minute. The suggestion is the shortest option that reaches 7 hours.',
  tags: [
    'sleep',
    'bedtime',
    'wake up time',
    'alarm',
    'sleep cycle',
    '90 minutes',
    'nap',
    'when should i go to bed',
  ],
  equation:
    'bedtime = wake time − cycles × cycle length − time to fall asleep\nwake time = bedtime + time to fall asleep + cycles × cycle length',
  sources: [
    {
      title: 'Watson et al. (2015), Recommended amount of sleep for a healthy adult, Sleep 38(6)',
      url: 'https://doi.org/10.5665/sleep.4716',
    },
    {
      title:
        'National Institute of Neurological Disorders and Stroke, Brain Basics: Understanding Sleep',
      url: 'https://www.ninds.nih.gov/health-information/public-education/brain-basics/brain-basics-understanding-sleep',
    },
  ],
  caution:
    'A rough guide for adults. Most adults need at least 7 hours of sleep. See a doctor about ongoing sleep trouble.',
  inputs: {
    plan: f.choice({
      label: 'I want to find',
      default: 'bedtime',
      options: { bedtime: 'A bedtime for my wake-up time', wake: 'A wake-up time for my bedtime' },
    }),
    time: f.text({
      label: 'Wake-up time',
      maxLength: 12,
      help: 'For example 07:00 or 7:00 am.',
      follows: { plan: { wake: { label: 'Bedtime', help: 'For example 22:30 or 10:30 pm.' } } },
    }),
    latency: f.integer({
      label: 'Time to fall asleep',
      unit: 'min',
      min: 0,
      max: 120,
      default: 15,
    }),
    cycle: f.integer({
      label: 'Cycle length',
      unit: 'min',
      min: 60,
      max: 120,
      default: 90,
      advanced: true,
    }),
  },
  outputs: {
    suggested: f.text({
      label: 'Suggested bedtime',
      follows: { plan: { wake: { label: 'Suggested wake-up time' } } },
    }),
    meaning: f.text({ label: 'That means' }),
    options: f.table({
      label: 'Options',
      columns: {
        cycles: f.integer({ label: 'Cycles' }),
        asleep: f.text({ label: 'Sleep' }),
        clock: f.text({ label: 'Bedtime', follows: { plan: { wake: { label: 'Wake-up' } } } }),
      },
    }),
  },
  compute: ({ plan, time, latency, cycle }) => {
    const { minutes, twelve } = readClock(time);
    const back = plan === 'bedtime';
    const at = (n: number) => show(minutes + (back ? -1 : 1) * (n * cycle + latency), twelve);
    const fewest = Math.max(1, Math.ceil(240 / cycle));
    const most = Math.floor(600 / cycle);
    const best = Math.min(most, Math.ceil(420 / cycle));
    const options = [];
    for (let n = most; n >= fewest; n--)
      options.push({ cycles: n, asleep: span(n * cycle), clock: at(n) });
    return {
      suggested: at(best),
      meaning: `${back ? 'Go to bed' : 'Wake up'} then for ${span(best * cycle)} of sleep (${best} cycles)`,
      options,
    };
  },
  examples: [
    {
      title: 'Up at 7:00',
      inputs: { time: '07:00' },
      outputs: {
        suggested: '23:15',
        options: [
          { cycles: 6, asleep: '9 h', clock: '21:45' },
          { cycles: 5, asleep: '7 h 30 min', clock: '23:15' },
          { cycles: 4, clock: '00:45' },
          { cycles: 3, clock: '02:15' },
        ],
      },
    },
    {
      title: 'In bed at 10:30 pm',
      inputs: { plan: 'wake', time: '10:30 pm' },
      outputs: {
        suggested: '6:15 am',
        options: [{ clock: '7:45 am' }, {}, {}, { clock: '3:15 am' }],
      },
    },
    {
      title: 'Falling asleep at once',
      inputs: { time: '6 am', latency: 0 },
      outputs: { suggested: '10:30 pm' },
    },
  ],
  refusals: [{ inputs: { time: '25:00' }, message: 'Write a time' }],
});
