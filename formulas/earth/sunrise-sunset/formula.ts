import { defineFormula, f } from 'formulast';
import { clock, compass, julian, latitude, longitude, span, utcOffset } from '../_shared/common';
import { dayEvents, NOAA, position } from '../_shared/sun';

type Event = number | 'above' | 'below';
const show = (e: Event) => (typeof e === 'number' ? clock(e) : null);
const length = (a: Event, b: Event) =>
  typeof a === 'number' && typeof b === 'number'
    ? b - a
    : a === 'above' || b === 'above'
      ? 1440
      : 0;

export default defineFormula({
  title: 'Sunrise and sunset',
  summary: 'Finds sunrise, sunset, solar noon, twilight, and day length for any place and date.',
  about:
    'Times follow the method behind NOAA’s solar calculator and mark when the sun’s upper edge meets a flat horizon at sea level. They are usually within a minute or two of almanac tables. Hills, elevation, and unusual air refraction can shift what you actually see. Civil twilight lasts while the sun is less than 6° below the horizon. Enter the UTC offset in effect on that date.',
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
    const len = length(d.rise, d.set);
    const at = (m: number) => position(jd + (m - off * 60) / 1440, lat, lon);
    const bearing = (e: Event) => {
      if (typeof e !== 'number') return null;
      const az = at(e).azimuth;
      return `${Math.round(az) % 360}° ${compass(az)}`;
    };
    const both = typeof d.rise === 'number' && typeof d.set === 'number';
    return {
      times: both
        ? `${clock(d.rise as number)} – ${clock(d.set as number)}`
        : len
          ? 'Sun up all day'
          : 'Sun down all day',
      sunrise: show(d.rise),
      sunset: show(d.set),
      noon: clock(d.noon),
      daylight: span(len),
      daylightHours: len / 60,
      change: len - length(prev.rise, prev.set),
      dawn: show(d.dawn),
      dusk: show(d.dusk),
      riseBearing: bearing(d.rise),
      setBearing: bearing(d.set),
      noonHeight: at(d.noon).elevation,
      sunriseMinutes: typeof d.rise === 'number' ? d.rise : null,
      sunsetMinutes: typeof d.set === 'number' ? d.set : null,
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
  ],
});
