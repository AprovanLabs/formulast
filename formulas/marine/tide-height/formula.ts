import { check, defineFormula, f, refuse } from 'formulast';
import { duration, NAVIGATING, unitsIn, us } from '../_shared/sea';

const CUM = [0, 1, 3, 6, 9, 11, 12];
const len = { unit: 'm', follows: us('ft') };

/** Minutes after midnight. */
function clock(s: string, field: string): number {
  const m = /^(\d{1,2})(?::?(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/i.exec(s.trim());
  if (!m || (!m[2] && !m[3])) return refuse('Enter a time such as 14:30 or 2:30 pm.', field);
  let h = +m[1];
  const min = +(m[2] ?? 0);
  check(min < 60, 'Minutes must be below 60.', field);
  if (m[3]) {
    check(h >= 1 && h <= 12, 'With am or pm, use an hour from 1 to 12.', field);
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  }
  check(h < 24, 'Use an hour from 0 to 23.', field);
  return h * 60 + min;
}
const show = (t: number) => {
  const r = Math.round(t) % 1440;
  return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
};
/** Share of the range covered after a share `x` of the time. */
function share(x: number, method: string) {
  if (method === 'cosine') return (1 - Math.cos(Math.PI * x)) / 2;
  const s = Math.min(5, Math.floor(x * 6));
  return (CUM[s] + (CUM[s + 1] - CUM[s]) * (x * 6 - s)) / 12;
}
const time = (label: string, help?: string) => f.text({ label, maxLength: 12, help });

export default defineFormula({
  title: 'Tide height',
  summary: 'Estimates the height of tide at any time between a high and a low water.',
  about:
    'The rule of twelfths splits the time between two turns of the tide into six equal parts, in which the water moves 1, 2, 3, 3, 2, and 1 twelfths of its range. The cosine curve is the smooth version of the same idea. Both assume a regular semidiurnal tide. Where the tide is mixed or distorted, as with double high waters or long stands, use the local tidal curve. Wind and air pressure can also shift the real height.',
  tags: [
    'rule of twelfths',
    'tidal height',
    'tide table',
    'high tide',
    'low tide',
    'tidal range',
    'how high is the tide',
  ],
  equation:
    'range = high water − low water\ntwelfths moved in each sixth of the time: 1, 2, 3, 3, 2, 1\ncosine: share = (1 − cos(π × t ÷ T)) ÷ 2',
  sources: [{ title: 'NOAA Tides and Currents', url: 'https://tidesandcurrents.noaa.gov/' }],
  caution: NAVIGATING,
  chart: {
    type: 'line',
    table: 'curve',
    x: 'at',
    y: ['level'],
    title: 'Height of tide',
    scale: 'fit',
  },
  inputs: {
    units: unitsIn(),
    startTime: time('Time of first tide', 'Such as 14:30 or 2:30 pm.'),
    startHeight: f.number({ label: 'Height of first tide', ...len, min: -20, max: 80 }),
    endTime: time('Time of next tide'),
    endHeight: f.number({ label: 'Height of next tide', ...len, min: -20, max: 80 }),
    atTime: time('Time wanted'),
    charted: f.optional(
      f.number({
        label: 'Charted depth',
        ...len,
        min: -30,
        max: 1000,
        help: 'Negative for a drying height.',
      }),
    ),
    method: f.choice({
      label: 'Method',
      default: 'twelfths',
      advanced: true,
      options: { twelfths: 'Rule of twelfths', cosine: 'Cosine curve' },
    }),
  },
  outputs: {
    height: f.number({ label: 'Height of tide', ...len, decimals: 2 }),
    depth: f.optional(
      f.number({
        label: 'Depth of water',
        ...len,
        decimals: 2,
        help: 'Negative means the spot is dry.',
      }),
    ),
    trend: f.text({ label: 'Tide is' }),
    range: f.number({ label: 'Tidal range', ...len, decimals: 2 }),
    progress: f.percent({ label: 'Share of the range covered', decimals: 0 }),
    since: f.text({ label: 'Time since the first tide' }),
    until: f.text({ label: 'Time until the next tide' }),
    curve: f.table({
      label: 'Tide curve',
      columns: {
        at: f.text({ label: 'Time' }),
        level: f.number({ label: 'Height', ...len, decimals: 2 }),
      },
    }),
  },
  compute: (i) => {
    const t0 = clock(i.startTime, 'startTime');
    const span = (clock(i.endTime, 'endTime') - t0 + 1440) % 1440;
    check(span >= 30, 'The two tides must be at least 30 minutes apart.', 'endTime');
    const t = (clock(i.atTime, 'atTime') - t0 + 1440) % 1440;
    check(t <= span, 'Choose a time between the two tides.', 'when');
    const diff = i.endHeight - i.startHeight;
    check(diff !== 0, 'The two heights must differ.', 'endHeight');
    const s = share(t / span, i.method);
    const height = i.startHeight + diff * s;
    return {
      height,
      depth: i.charted === null ? null : i.charted + height,
      trend: diff > 0 ? 'Rising' : 'Falling',
      range: Math.abs(diff),
      progress: s * 100,
      since: duration(t),
      until: duration(span - t),
      curve: Array.from({ length: 13 }, (_, n) => ({
        at: show(t0 + (span * n) / 12),
        level: i.startHeight + diff * share(n / 12, i.method),
      })),
    };
  },
  examples: [
    {
      title: 'Two hours into a rising tide',
      inputs: {
        startTime: '06:00',
        startHeight: 0.8,
        endTime: '12:00',
        endHeight: 5.6,
        atTime: '08:00',
        charted: 1.2,
      },
      outputs: {
        height: 2,
        depth: 3.2,
        range: 4.8,
        trend: 'Rising',
        progress: 25,
        until: '4 h 00 min',
      },
    },
    {
      title: 'Falling tide past midnight',
      inputs: {
        units: 'us',
        startTime: '10:00 pm',
        startHeight: 11,
        endTime: '4:00 am',
        endHeight: -1,
        atTime: '0130',
      },
      outputs: { height: 3.5, trend: 'Falling' },
    },
    {
      title: 'Uneven interval',
      inputs: {
        startTime: '09:10',
        startHeight: 1,
        endTime: '15:40',
        endHeight: 4.6,
        atTime: '13:30',
      },
      outputs: { height: 3.7, progress: 75 },
    },
    {
      title: 'Cosine curve',
      inputs: {
        startTime: '06:00',
        startHeight: 0,
        endTime: '12:00',
        endHeight: 4,
        atTime: '07:00',
        method: 'cosine',
      },
      outputs: { height: 0.2679491924 },
    },
  ],
  refusals: [
    {
      inputs: {
        startTime: '06:00',
        startHeight: 1,
        endTime: '12:00',
        endHeight: 4,
        atTime: '13:00',
      },
      message: 'between',
    },
    {
      inputs: {
        startTime: 'noon',
        startHeight: 1,
        endTime: '12:00',
        endHeight: 4,
        atTime: '10:00',
      },
      message: 'Enter a time',
    },
  ],
});
