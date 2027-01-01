import { check, defineFormula, f } from 'formulast';
import { qty, span, unitOf, unitSystem } from '../_shared/units';

export default defineFormula({
  title: 'Hiking time',
  summary: 'Estimates walking time for a hike from its distance and climb using Naismith’s rule.',
  about:
    'Naismith’s rule allows an hour for every 5 km (3 miles) on the flat and another hour for every 600 m (2,000 ft) of climb. It suits a fit walker in fair conditions and is best read as a minimum. Aitken’s slower pace covers rough ground off paths. Langmuir’s optional correction subtracts 10 minutes per 300 m of gentle descent (5–12°) and adds the same for steep descent. Add time for breaks, and expect heavy packs, mud, or large groups to slow you further.',
  tags: [
    'naismith',
    'hiking',
    'walking time',
    'trekking',
    'hillwalking',
    'elevation gain',
    'langmuir',
    'backpacking',
    'trail',
    'how long will my hike take',
  ],
  equation:
    'time = distance ÷ pace + climb ÷ 600 m (or 2,000 ft) × 1 h\ngentle descent: −10 min per 300 m\nsteep descent: +10 min per 300 m',
  sources: [
    {
      title:
        'W. W. Naismith (1892), Excursions: Cruach Ardran, Stobinian, and Ben More, Scottish Mountaineering Club Journal 2(3)',
    },
    { title: 'R. Aitken (1977), Wilderness Areas in Scotland, PhD thesis, University of Aberdeen' },
    { title: 'E. Langmuir (1984), Mountaincraft and Leadership, Scottish Sports Council' },
  ],
  caution:
    'A planning estimate only. Check the weather and route, and carry what you need for delays.',
  inputs: {
    units: unitSystem('km, m', 'mi, ft'),
    distance: f.number({ label: 'Distance', ...unitOf('km', 'mi'), min: 0.1, max: 200 }),
    ascent: f.number({
      label: 'Total climb',
      min: 0,
      max: 30000,
      default: 0,
      ...unitOf('m', 'ft'),
    }),
    terrain: f.choice({
      label: 'Terrain',
      default: 'path',
      options: { path: 'Paths and tracks (5 km/h, 3 mph)', rough: 'Off path (4 km/h, 2.5 mph)' },
    }),
    breaks: f.number({ label: 'Breaks', unit: 'min', min: 0, max: 1440, default: 0 }),
    start: f.optional(
      f.text({ label: 'Start time', maxLength: 5, help: '24-hour clock, such as 08:30.' }),
    ),
    pace: f.optional(
      f.number({
        label: 'Your own pace on the flat',
        min: 1,
        max: 20,
        advanced: true,
        ...unitOf('km/h', 'mph'),
        help: 'Replaces the terrain pace.',
      }),
    ),
    gentleDescent: f.number({
      label: 'Gentle descent (5–12°)',
      min: 0,
      max: 30000,
      default: 0,
      advanced: true,
      ...unitOf('m', 'ft'),
    }),
    steepDescent: f.number({
      label: 'Steep descent (over 12°)',
      min: 0,
      max: 30000,
      default: 0,
      advanced: true,
      ...unitOf('m', 'ft'),
    }),
  },
  outputs: {
    total: f.text({ label: 'Estimated time' }),
    finish: f.optional(f.text({ label: 'Finish time' })),
    flatTime: f.text({ label: 'For the distance' }),
    climbTime: f.text({ label: 'For the climb' }),
    descentTime: f.optional(f.text({ label: 'Descent adjustment' })),
    averageSpeed: f.text({ label: 'Average moving speed' }),
    totalMinutes: f.number({ label: 'Total minutes', unit: 'min', decimals: 0 }),
  },
  compute: ({
    units,
    distance,
    ascent,
    terrain,
    breaks,
    start,
    pace,
    gentleDescent,
    steepDescent,
  }) => {
    const metric = units === 'metric';
    const speed = pace ?? (metric ? (terrain === 'path' ? 5 : 4) : terrain === 'path' ? 3 : 2.5);
    const flat = (distance / speed) * 60;
    const climb = (ascent / (metric ? 600 : 2000)) * 60;
    const per = metric ? 300 : 1000;
    const adj = ((steepDescent - gentleDescent) / per) * 10;
    const moving = flat + climb + adj;
    check(
      moving > 0 && gentleDescent <= distance * (metric ? 1000 : 5280) * 0.22,
      'That is too much gentle descent for this distance.',
      'gentleDescent',
    );
    const total = moving + breaks;
    let finish: string | null = null;
    if (start?.trim()) {
      const m = /^(\d{1,2}):(\d{2})$/.exec(start.trim());
      check(
        m && +m[1] < 24 && +m[2] < 60,
        'Enter the start time as hh:mm, such as 08:30.',
        'start',
      );
      const end = +m[1] * 60 + +m[2] + Math.round(total);
      const day = Math.floor(end / 1440);
      const pad = (n: number) => String(n).padStart(2, '0');
      finish = `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}${day ? ` (+${day} ${day === 1 ? 'day' : 'days'})` : ''}`;
    }
    return {
      total: span(total),
      finish,
      flatTime: span(flat),
      climbTime: span(climb),
      descentTime:
        gentleDescent || steepDescent ? `${adj < 0 ? '−' : '+'}${span(Math.abs(adj))}` : null,
      averageSpeed: qty(distance / (moving / 60), metric ? 'km/h' : 'mph'),
      totalMinutes: total,
    };
  },
  examples: [
    {
      title: '12 km with 600 m of climb',
      inputs: { distance: 12, ascent: 600, breaks: 30, start: '09:00' },
      outputs: {
        total: '3 h 54 min',
        flatTime: '2 h 24 min',
        climbTime: '1 h',
        finish: '12:54',
        totalMinutes: 234,
      },
    },
    {
      title: '6 miles with 2,000 ft of climb',
      inputs: { units: 'imperial', distance: 6, ascent: 2000 },
      outputs: { total: '3 h', averageSpeed: '2 mph' },
    },
    {
      title: 'Off path with steep descent',
      inputs: { distance: 10, ascent: 800, terrain: 'rough', steepDescent: 600 },
      outputs: { totalMinutes: 250, descentTime: '+20 min' },
    },
    {
      title: 'Gentle descent finishing after midnight',
      inputs: { distance: 10, gentleDescent: 600, start: '23:00' },
      outputs: { totalMinutes: 100, descentTime: '−20 min', finish: '00:40 (+1 day)' },
    },
  ],
  refusals: [{ inputs: { distance: 10, start: '25:00' }, message: 'hh:mm' }],
});
