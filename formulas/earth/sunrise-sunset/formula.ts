import { defineFormula, f } from 'formulast';
import { clock, compass, julian, latitude, longitude, span, utcOffset } from '../_shared/common';
import { dayEvents, NOAA, position, scanDay } from '../_shared/sun';

type Event = number | 'above' | 'below';
const show = (e: Event) => (typeof e === 'number' ? clock(e) : null);

/** A pair of crossings and the minutes spent above them. */
function pair(rise: Event, set: Event, scan: () => ReturnType<typeof scanDay>) {
  if (typeof rise === 'number' && typeof set === 'number')
    return { rise: rise as Event, set: set as Event, up: set - rise };
  // Near the edge of polar day or night, use what happens within the calendar day.
  const { events, up, start } = scan();
  const none: Event = start ? 'above' : 'below';
  return {
    rise: events.find((e) => e.rising)?.at ?? none,
    set: events.find((e) => !e.rising)?.at ?? none,
    up,
  };
}

function headline(rise: Event, set: Event, up: number) {
  if (typeof rise === 'number' && typeof set === 'number')
    return rise < set
      ? `${clock(rise)} – ${clock(set)}`
      : `Sets ${clock(set)}, rises ${clock(rise)}`;
  if (typeof rise === 'number') return `Rises ${clock(rise)} and stays up`;
  if (typeof set === 'number') return `Up until ${clock(set)}`;
  return up ? 'Sun up all day' : 'Sun down all day';
}

export default defineFormula({
  title: 'Sunrise and sunset',
  summary: 'Finds sunrise, sunset, solar noon, twilight, and day length for any place and date.',
  about:
    'Times follow the method behind NOAA’s solar calculator and mark when the sun’s upper edge meets a flat horizon at sea level. They are usually within a minute or two of almanac tables. Hills, elevation, and unusual air refraction can shift what you actually see. Civil twilight lasts while the sun is less than 6° below the horizon. When polar day begins or ends, only the events within that calendar day are listed. Enter the UTC offset in effect on that date.',
  tags: [
    'sunrise',
    'sunset',
    'day length',
    'daylight',
    'solar noon',
    'twilight',
    'dawn',
    'dusk',
    'sun',
    'when is sunset',
  ],
  equation:
    'cos H = (cos 90.833° − sin φ·sin δ) ÷ (cos φ·cos δ)\nsolar noon (UTC min) = 720 − 4·λ − EoT\nsunrise, sunset = noon ∓ 4·H',
  sources: [NOAA],
  inputs: {
    date: f.date({ label: 'Date' }),
    latitude: latitude(),
    longitude: longitude(),
    utcOffset: utcOffset(),
  },
  outputs: {
    times: f.text({ label: 'Sunrise and sunset' }),
    sunrise: f.optional(f.text({ label: 'Sunrise' })),
    sunset: f.optional(f.text({ label: 'Sunset' })),
    noon: f.text({ label: 'Solar noon' }),
    daylight: f.text({ label: 'Daylight' }),
    daylightHours: f.number({ label: 'Hours of daylight', unit: 'h', decimals: 2 }),
    change: f.number({ label: 'Change from the day before', unit: 'min', decimals: 1 }),
    dawn: f.optional(f.text({ label: 'Civil dawn' })),
    dusk: f.optional(f.text({ label: 'Civil dusk' })),
    riseBearing: f.optional(f.text({ label: 'Sunrise direction' })),
    setBearing: f.optional(f.text({ label: 'Sunset direction' })),
    noonHeight: f.number({ label: 'Sun height at noon', unit: '°', decimals: 1 }),
    sunriseMinutes: f.optional(
      f.number({
        label: 'Sunrise in minutes after midnight',
        decimals: 0,
        help: 'For calculations.',
      }),
    ),
    sunsetMinutes: f.optional(
      f.number({
        label: 'Sunset in minutes after midnight',
        decimals: 0,
        help: 'For calculations.',
      }),
    ),
  },
  compute: ({ date, latitude: lat, longitude: lon, utcOffset: off }) => {
    const jd = julian(date);
    const d = dayEvents(jd, lat, lon, off);
    const prev = dayEvents(jd - 1, lat, lon, off);
    const scan = (j: number, noon: number, zenith: number) => () =>
      scanDay(j, noon, lat, lon, off, zenith);
    const day = pair(d.rise, d.set, scan(jd, d.noon, 90.833));
    const before = pair(prev.rise, prev.set, scan(jd - 1, prev.noon, 90.833));
    const twilight = pair(d.dawn, d.dusk, scan(jd, d.noon, 96));
    const len = day.up;
    const at = (m: number) => position(jd + (m - off * 60) / 1440, lat, lon);
    const bearing = (e: Event) => {
      if (typeof e !== 'number') return null;
      const az = at(e).azimuth;
      return `${Math.round(az) % 360}° ${compass(az)}`;
    };
    return {
      times: headline(day.rise, day.set, len),
      sunrise: show(day.rise),
      sunset: show(day.set),
      noon: clock(d.noon),
      daylight: span(len),
      daylightHours: len / 60,
      change: len - before.up,
      dawn: show(twilight.rise),
      dusk: show(twilight.set),
      riseBearing: bearing(day.rise),
      setBearing: bearing(day.set),
      noonHeight: at(d.noon).elevation,
      sunriseMinutes: typeof day.rise === 'number' ? day.rise : null,
      sunsetMinutes: typeof day.set === 'number' ? day.set : null,
    };
  },
  examples: [
    {
      title: 'Chicago, June solstice',
      inputs: { date: '2026-06-21', latitude: 41.88, longitude: -87.63, utcOffset: -5 },
      outputs: { times: '05:16 – 20:29', daylightHours: 15.22 },
      tolerance: 0.05,
    },
    {
      title: 'Sydney, December solstice',
      inputs: { date: '2026-12-21', latitude: -33.87, longitude: 151.21, utcOffset: 11 },
      outputs: { times: '05:41 – 20:05', daylightHours: 14.4 },
      tolerance: 0.05,
    },
    {
      title: 'Greenwich, March equinox',
      inputs: { date: '2026-03-20', latitude: 51.48, longitude: 0, utcOffset: 0 },
      outputs: { times: '06:03 – 18:13', daylightHours: 12.17 },
      tolerance: 0.05,
    },
    {
      title: 'Midnight sun in Tromsø',
      inputs: { date: '2026-06-21', latitude: 69.65, longitude: 18.96, utcOffset: 2 },
      outputs: { times: 'Sun up all day', daylightHours: 24 },
    },
    {
      title: 'Polar night in Tromsø',
      inputs: { date: '2026-12-21', latitude: 69.65, longitude: 18.96, utcOffset: 1 },
      outputs: { times: 'Sun down all day', daylightHours: 0 },
    },
    {
      title: 'Last night before polar day, Utqiaġvik',
      inputs: { date: '2026-05-10', latitude: 71.29, longitude: -156.79, utcOffset: -9 },
      outputs: { daylightHours: 22.83 },
      tolerance: 0.07,
    },
    {
      title: 'Polar day ends in Svalbard',
      inputs: { date: '2026-08-24', latitude: 78.2, longitude: 15.6, utcOffset: 1 },
      outputs: { sunrise: null, times: 'Up until 23:26', daylightHours: 23.43 },
      tolerance: 0.07,
    },
  ],
});
