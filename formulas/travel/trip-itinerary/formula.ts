import { check, defineFormula, f, HOUR, MINUTE, MONTHS, parseDate, plural } from 'formulast';
import {
  dateAt,
  dateTimeSeconds,
  ics,
  timeSeconds,
  weekdayOf,
  writeDateTime,
  writeDuration,
  writeTime,
} from 'formulast/lib/clock';
import { departureFor, type Kind, layout, MIN_NIGHT, PER_DAY, schedule, wake } from './plan';

const mins = (s: number) => Math.round(s / MINUTE);
const at = (m: number) => writeDateTime(m * MINUTE, 'time');
const dayOf = (m: number) => Math.floor(m / PER_DAY);
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayName = (d: number) => {
  const { month, day } = parseDate(dateAt(d, 'time'));
  return `${DAYS[weekdayOf(d)]} ${MONTHS[month - 1].slice(0, 3)} ${day}`;
};
const clock = (m: number) => `${dayName(dayOf(m))}, ${writeTime((m - dayOf(m) * PER_DAY) * 60)}`;
const span = (m: number) => writeDuration(m * MINUTE);
const compact = (m: number) =>
  [m >= 60 ? `${Math.floor(m / 60)}h` : '', m % 60 ? `${m % 60}m` : ''].join(' ').trim();

const KINDS = { drive: 'Driving', break: 'Break', stay: 'Stop', night: 'Overnight' };
const SHORT: Record<Kind, string> = {
  drive: 'Drive',
  break: 'Break',
  stay: 'Stop',
  night: 'Night',
};
const m = (n: number) => n * MINUTE;

export default defineFormula({
  title: 'Trip itinerary',
  summary:
    'Works out arrival and departure times at every stop of a drive, adding rest breaks along the way.',
  about:
    'List the stops in order with the driving time to each. A break goes in after every two hours at the wheel by default, as the UK Highway Code advises, or the same number of breaks can be spread evenly. Driving adds up across stops shorter than a break, and longer stops count as one. No break is added when the next rest is only minutes away. Times roll past midnight onto the right date. An overnight stop, or reaching a daily driving limit, holds the trip until the next morning start at least six hours later, or until a longer stay there ends. When you plan backward from an arrival time over such a night, you leave at that morning start on the latest day that works. All times share one clock, with no time zone or daylight saving changes, and are rounded to the minute.',
  tags: [
    'road trip planner',
    'when will i arrive',
    'what time should i leave',
    'driving itinerary',
    'arrival time',
    'rest stops',
    'multi-stop trip',
    'eta',
    'travel schedule',
  ],
  equation:
    'arrival = departure + driving × (1 + extra time) + breaks + time at stops\nbreaks on a stretch = ⌈(driving − grace) ÷ driving between breaks⌉ − 1',
  sources: [
    {
      title: 'The Highway Code (UK), rule 91: fitness to drive',
      url: 'https://www.gov.uk/guidance/the-highway-code/rules-for-drivers-and-motorcyclists-89-to-102',
    },
  ],
  caution:
    'Stop sooner whenever you feel tired. This plan is a guide and does not check legal driving-hour limits.',
  headline: { plan: { arrive: 'departure' } },
  chart: {
    type: 'timeline',
    title: 'Timeline',
    table: 'timeline',
    label: 'activity',
    start: 'start',
    end: 'end',
    lane: 'leg',
    group: 'kind',
    lines: [{ x: 'midnight', label: 'Midnight' }],
  },
  inputs: {
    plan: f.choice({
      label: 'Plan from',
      options: { leave: 'When I leave', arrive: 'When I need to arrive' },
      default: 'leave',
    }),
    time: f.datetime({
      label: 'Leave at',
      follows: { plan: { arrive: { label: 'Arrive by' } } },
    }),
    stops: f.table({
      label: 'Stops in order',
      min: 1,
      max: 25,
      columns: {
        place: f.text({ label: 'Stop', maxLength: 40 }),
        drive: f.duration({
          label: 'Drive',
          min: MINUTE,
          max: 24 * HOUR,
          help: 'Driving time from the previous stop, such as 2h 15m.',
        }),
        stay: f.optional(
          f.duration({
            label: 'Stay',
            min: 0,
            max: 72 * HOUR,
            help: 'Time spent there. On an overnight stop you leave then or at the morning start, whichever is later. Ignored at the final stop.',
          }),
        ),
        overnight: f.boolean({
          label: 'Overnight',
          default: false,
          help: 'Rest here until the morning start time.',
        }),
      },
    }),
    breaks: f.choice({
      label: 'Rest breaks',
      options: { fixed: 'At fixed intervals', even: 'Spread evenly', none: 'None' },
      default: 'fixed',
    }),
    every: f.duration({
      label: 'Drive at most',
      unit: 'h',
      min: 30 * MINUTE,
      max: 12 * HOUR,
      default: 2 * HOUR,
      when: { breaks: { not: 'none' } },
      help: 'Driving between breaks.',
    }),
    pause: f.duration({
      label: 'Break length',
      min: 5 * MINUTE,
      max: 3 * HOUR,
      default: 15 * MINUTE,
      when: { breaks: { not: 'none' } },
    }),
    extra: f.percent({
      label: 'Extra time for traffic',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
      help: 'Added to every driving time.',
    }),
    perDay: f.optional(
      f.duration({
        label: 'Most driving per day',
        unit: 'h',
        min: 2 * HOUR,
        max: 16 * HOUR,
        help: 'Adds an overnight rest wherever this is reached. Leave blank to drive through.',
      }),
    ),
    resume: f.time({
      label: 'Set off after a night at',
      default: '08:00',
    }),
    grace: f.duration({
      label: 'Push on when this close',
      min: 0,
      max: 30 * MINUTE,
      default: 15 * MINUTE,
      advanced: true,
      help: 'Skips a break or a forced night when the next rest is no farther away than this.',
    }),
  },
  outputs: {
    arrival: f.datetime({ label: 'Arrival' }),
    departure: f.datetime({ label: 'Departure' }),
    total: f.duration({ label: 'Total trip time' }),
    driving: f.duration({ label: 'Time driving' }),
    breakCount: f.integer({ label: 'Breaks' }),
    breakTime: f.optional(f.duration({ label: 'Time on breaks' })),
    stopTime: f.optional(f.duration({ label: 'Time stopped' })),
    daysLater: f.hidden(
      f.integer({
        label: 'Midnights crossed',
        help: 'Calendar days between departure and arrival.',
      }),
    ),
    notes: f.optional(f.text({ label: 'Notes', multiline: true })),
    schedule: f.table({
      label: 'Itinerary',
      columns: {
        stop: f.text({ label: 'Stop' }),
        arrive: f.text({ label: 'Arrive' }),
        leave: f.optional(f.text({ label: 'Leave' })),
        drive: f.text({ label: 'Drive' }),
      },
    }),
    itinerary: f.hidden(
      f.table({
        label: 'Itinerary details',
        columns: {
          stop: f.text({ label: 'Stop' }),
          arrive: f.datetime({ label: 'Arrive' }),
          leave: f.optional(f.datetime({ label: 'Leave' })),
          drive: f.duration({ label: 'Drive' }),
          breaks: f.integer({ label: 'Breaks' }),
          day: f.integer({ label: 'Trip day' }),
        },
      }),
    ),
    timeline: f.hidden(
      f.table({
        label: 'Every step',
        max: 600,
        columns: {
          leg: f.text({ label: 'Leg' }),
          activity: f.text({ label: 'Bar label' }),
          kind: f.choice({ label: 'Kind', options: KINDS }),
          start: f.datetime({ label: 'Start' }),
          end: f.datetime({ label: 'End' }),
        },
      }),
    ),
    midnight: f.hidden(f.optional(f.datetime({ label: 'First midnight' }))),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
  },
  compute: (i) => {
    check(
      i.time >= '1000-01-01' && i.time < '9000-01-01',
      'Choose a date between the years 1000 and 8999.',
      'time',
    );
    const names = i.stops.map((s, k) => {
      const name = s.place
        // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters break calendar files
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      check(name, `Give stop ${k + 1} a name.`, 'stops');
      return name;
    });
    const legs = i.stops.map((s) => ({
      drive: Math.max(1, Math.round((s.drive * (1 + i.extra / 100)) / MINUTE)),
      stay: mins(s.stay ?? 0),
      night: s.overnight,
    }));
    const driving = legs.reduce((t, l) => t + l.drive, 0);
    check(driving <= 120 * 60, 'Keep the trip under 120 hours of driving.', 'stops');
    const resume = Math.floor(timeSeconds(i.resume) / MINUTE);
    const on = i.breaks !== 'none';
    const pieces = layout(legs, {
      every: on ? mins(i.every) : 0,
      pause: on ? mins(i.pause) : 0,
      even: i.breaks === 'even',
      grace: mins(i.grace),
      perDay: i.perDay ? mins(i.perDay) : 0,
      resume,
    });
    const given = Math.round(dateTimeSeconds(i.time) / MINUTE);
    const start = i.plan === 'arrive' ? departureFor(pieces, given, resume) : given;
    const timed = schedule(pieces, start, resume);
    const end = timed[timed.length - 1].end;

    const rows = legs.map((l, k) => ({
      stop: names[k],
      begin: 0,
      arrive: 0,
      leave: 0,
      drive: l.drive,
      breaks: 0,
    }));
    const sums = { drive: 0, break: 0, stay: 0, night: 0 };
    const nights: string[] = [];
    let count = 0;
    rows[0].begin = start;
    for (const p of timed) {
      const r = rows[p.leg];
      sums[p.kind] += p.length;
      if (p.kind === 'drive') r.arrive = r.leave = p.end;
      else if (p.kind === 'break') {
        r.breaks++;
        count++;
      } else if (!p.midway) r.leave = p.end;
      if (p.kind === 'night')
        nights.push(
          p.midway
            ? `Overnight rest on the way to ${r.stop}, from ${clock(p.start)} to ${clock(p.end)}.`
            : p.end > wake(p.start, MIN_NIGHT, resume)
              ? `Overnight at ${r.stop} until ${clock(p.end)}, when your ${span(p.length)} stay ends.`
              : `Overnight at ${r.stop} until ${clock(p.end)}.`,
        );
      if (p.leg + 1 < rows.length) rows[p.leg + 1].begin = p.end;
    }

    const daysLater = dayOf(end) - dayOf(start);
    const brief = (t: number) => {
      const hm = writeTime((t - dayOf(t) * PER_DAY) * 60);
      if (!daysLater) return hm;
      return daysLater < 7 ? `${DAYS[weekdayOf(dayOf(t))]} ${hm}` : clock(t);
    };
    const notes: string[] = [];
    if (daysLater > 0)
      notes.push(
        `You arrive on ${clock(end)}, ${plural(daysLater, 'day')} after leaving on ${clock(start)}.`,
      );
    if (i.plan === 'arrive' && end < given)
      notes.push(
        `That is ${span(given - end)} early, because overnight stops set the timing of the rest of the trip.`,
      );
    notes.push(...nights);
    const last = legs[legs.length - 1];
    if (last.stay || last.night)
      notes.push(
        `The trip ends on arrival at ${names[names.length - 1]}, so the stay there is left out.`,
      );
    let text = notes.join('\n');
    if (text.length > 2000) text = `${text.slice(0, 1990)}…`;

    const seen = new Set<string>();
    const lanes = names.map((n, k) => {
      let lane = n;
      if (seen.has(n.toLowerCase())) lane = `${n} (stop ${k + 1})`;
      while (seen.has(lane.toLowerCase())) lane += '*';
      seen.add(lane.toLowerCase());
      return lane;
    });

    return {
      arrival: at(end),
      departure: at(start),
      total: m(end - start),
      driving: m(driving),
      breakCount: count,
      breakTime: m(sums.break) || null,
      stopTime: m(sums.stay + sums.night) || null,
      daysLater,
      notes: text || null,
      schedule: rows.map((r, k) => ({
        stop: r.stop,
        arrive: brief(r.arrive),
        leave: k === rows.length - 1 ? null : brief(r.leave),
        drive: `${compact(r.drive)}${r.breaks ? ` + ${plural(r.breaks, 'break')}` : ''}`,
      })),
      itinerary: rows.map((r, k) => ({
        stop: r.stop,
        arrive: at(r.arrive),
        leave: k === rows.length - 1 ? null : at(r.leave),
        drive: m(r.drive),
        breaks: r.breaks,
        day: dayOf(r.arrive) - dayOf(start) + 1,
      })),
      timeline: timed.map((p) => ({
        leg: lanes[p.leg],
        // Label only bars wide enough to hold the word on a phone.
        activity:
          (p.length / (end - start)) * 340 >= SHORT[p.kind].length * 7 + 12 ? SHORT[p.kind] : '',
        kind: p.kind,
        start: at(p.start),
        end: at(p.end),
      })),
      midnight: daysLater > 0 && daysLater <= 2 ? at((dayOf(start) + 1) * PER_DAY) : null,
      calendar: ics(
        rows.flatMap((r) => {
          const ev = [
            {
              title: `Drive to ${r.stop}`,
              start: at(r.begin),
              end: at(r.arrive),
              location: r.stop,
              description: r.breaks ? `Includes ${plural(r.breaks, 'break')}.` : undefined,
            },
          ];
          if (r.leave > r.arrive)
            ev.push({
              title: `Stop at ${r.stop}`,
              start: at(r.arrive),
              end: at(r.leave),
              location: r.stop,
              description: undefined,
            });
          return ev;
        }),
        { name: `Trip to ${names[names.length - 1]}` },
      ),
    };
  },
  checks: {
    'The parts add up to the total': (o) =>
      o.driving + (o.breakTime ?? 0) + (o.stopTime ?? 0) === o.total,
    'Steps run back to back': (o) =>
      o.timeline[0].start === o.departure &&
      o.timeline[o.timeline.length - 1].end === o.arrival &&
      o.timeline.every((s, k) => s.end > s.start && (!k || s.start === o.timeline[k - 1].end)),
    'Arrives in time': (o, i) =>
      i.plan !== 'arrive' || dateTimeSeconds(o.arrival) <= dateTimeSeconds(i.time) + 30,
  },
  probes: [
    {
      stops: Array.from({ length: 25 }, (_, k) => ({
        place: `${';'.repeat(36)}${k}`,
        drive: 4 * HOUR,
        stay: m(10),
        overnight: k % 5 === 0,
      })),
      every: m(30),
      pause: m(15),
      perDay: 2 * HOUR,
      plan: 'arrive',
    },
  ],
  examples: [
    {
      title: 'Chicago to Tulsa on Route 66',
      inputs: {
        time: '2027-06-12T06:30',
        stops: [
          { place: 'St. Louis', drive: m(270), stay: m(75) },
          { place: 'Springfield, MO', drive: m(200), stay: m(45) },
          { place: 'Tulsa', drive: m(170) },
        ],
      },
      outputs: {
        arrival: '2027-06-12T20:10',
        total: m(820),
        driving: m(640),
        breakCount: 4,
        breakTime: m(60),
        stopTime: m(120),
        daysLater: 0,
        itinerary: [
          { arrive: '2027-06-12T11:30', leave: '2027-06-12T12:45', breaks: 2 },
          { arrive: '2027-06-12T16:20', leave: '2027-06-12T17:05', breaks: 1 },
          { arrive: '2027-06-12T20:10', leave: null, breaks: 1 },
        ],
      },
    },
    {
      title: 'Driving through the night',
      inputs: {
        time: '2027-08-20T19:00',
        stops: [
          { place: 'Dinner stop', drive: m(150), stay: m(30) },
          { place: 'Cabin', drive: m(270) },
        ],
      },
      outputs: {
        arrival: '2027-08-21T03:15',
        breakCount: 3,
        daysLater: 1,
        itinerary: [
          { arrive: '2027-08-20T21:45', leave: '2027-08-20T22:15', day: 1 },
          { arrive: '2027-08-21T03:15', day: 2 },
        ],
      },
    },
    {
      title: 'Leaving in time for dinner',
      inputs: {
        plan: 'arrive',
        time: '2027-12-24T16:00',
        stops: [
          { place: 'Lunch', drive: m(200), stay: m(40) },
          { place: 'Family home', drive: m(100) },
        ],
      },
      outputs: { departure: '2027-12-24T10:05', arrival: '2027-12-24T16:00', breakCount: 1 },
    },
    {
      title: 'Three days with a daily limit',
      inputs: {
        time: '2027-07-02T08:00',
        stops: [
          { place: 'North Platte', drive: m(270), stay: m(60) },
          { place: 'Denver', drive: m(300), overnight: true },
          { place: 'Moab', drive: m(330), stay: m(45) },
          { place: 'Las Vegas', drive: m(390) },
        ],
        breaks: 'even',
        perDay: 10 * HOUR,
      },
      outputs: {
        arrival: '2027-07-04T10:00',
        breakCount: 8,
        daysLater: 2,
        itinerary: [
          { arrive: '2027-07-02T13:00', leave: '2027-07-02T14:00' },
          { arrive: '2027-07-02T19:30', leave: '2027-07-03T08:00' },
          { arrive: '2027-07-03T14:00', leave: '2027-07-03T14:45' },
          { arrive: '2027-07-04T10:00', day: 3 },
        ],
      },
    },
    {
      title: 'Two-day drive to a wedding',
      inputs: {
        plan: 'arrive',
        time: '2027-09-10T14:00',
        stops: [
          { place: 'Hotel', drive: m(300), overnight: true },
          { place: 'Venue', drive: m(180) },
        ],
      },
      outputs: { departure: '2027-09-09T08:00', arrival: '2027-09-10T11:15', breakCount: 3 },
    },
    {
      title: 'Short stops carry driving over',
      inputs: {
        time: '2027-05-01T09:00',
        stops: [
          { place: 'Pickup', drive: m(90), stay: m(5) },
          { place: 'Trailhead', drive: m(90) },
        ],
      },
      outputs: { arrival: '2027-05-01T12:20', breakCount: 1 },
    },
    {
      title: 'New Year’s Eve with traffic, no breaks',
      inputs: {
        time: '2027-12-31T22:00',
        stops: [
          { place: 'Drop-off', drive: m(80), stay: m(10) },
          { place: 'Home', drive: m(80) },
        ],
        breaks: 'none',
        extra: 25,
      },
      outputs: { arrival: '2028-01-01T01:30', driving: m(200), breakCount: 0, daysLater: 1 },
    },
  ],
  refusals: [
    {
      inputs: { time: '2027-06-12T08:00', stops: [{ place: ' ', drive: m(60) }] },
      message: 'name',
    },
  ],
});
