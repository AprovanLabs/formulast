import { defineFormula, f, radians } from 'formulast';
import {
  clock,
  compass,
  julian,
  latitude,
  longitude,
  readClock,
  utcOffset,
} from '../_shared/common';
import { NOAA, position } from '../_shared/sun';

export default defineFormula({
  title: 'Solar position',
  summary: 'Finds the sun’s height and compass direction for a place, date, and time.',
  about:
    'Elevation is the angle above the horizon, and azimuth is the compass bearing clockwise from true north. The calculation follows NOAA’s solar method and includes typical atmospheric refraction near the horizon. Use it to plan photographs, check shading, or orient a window or panel. The shadow length is for an upright object on level ground.',
  tags: [
    'solar position',
    'sun position',
    'sun angle',
    'solar azimuth',
    'solar elevation',
    'shadow length',
    'sun path',
    'sun',
    'where is the sun',
  ],
  equation:
    'cos z = sin φ·sin δ + cos φ·cos δ·cos H\nelevation = 90° − z\nshadow = height ÷ tan(elevation)',
  sources: [NOAA],
  inputs: {
    date: f.date({ label: 'Date' }),
    time: f.text({
      label: 'Local time',
      maxLength: 5,
      default: '12:00',
      help: '24-hour clock, such as 15:30.',
    }),
    latitude: latitude(),
    longitude: longitude(),
    utcOffset: utcOffset(),
    height: f.number({
      label: 'Height of object casting shadow',
      unit: 'm',
      min: 0,
      max: 10000,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    elevation: f.number({ label: 'Elevation above horizon', unit: '°', decimals: 1 }),
    azimuth: f.number({ label: 'Azimuth from north', unit: '°', decimals: 1 }),
    direction: f.text({ label: 'Direction' }),
    sky: f.text({ label: 'Sky' }),
    shadow: f.optional(f.number({ label: 'Shadow length', unit: 'm', decimals: 2 })),
    shadowDirection: f.optional(f.text({ label: 'Shadow points' })),
    declination: f.number({ label: 'Solar declination', unit: '°', decimals: 2 }),
    solarTime: f.text({ label: 'Apparent solar time' }),
    path: f.table({
      label: 'Sun through the day',
      columns: {
        hour: f.number({ label: 'Hour', decimals: 1 }),
        elevation: f.number({ label: 'Elevation', unit: '°', decimals: 1 }),
        azimuth: f.number({ label: 'Azimuth', unit: '°', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'path',
    x: 'hour',
    y: ['elevation'],
    title: 'Sun height through the day',
  },
  compute: ({ date, time, latitude: lat, longitude: lon, utcOffset: off, height }) => {
    const jd0 = julian(date) - off / 24;
    const p = position(jd0 + readClock(time) / 1440, lat, lon);
    const up = p.elevation > 0.5;
    const g = p.geometric;
    return {
      elevation: p.elevation,
      azimuth: p.azimuth,
      direction: compass(p.azimuth),
      sky:
        g > -0.833
          ? 'Daylight'
          : g > -6
            ? 'Civil twilight'
            : g > -12
              ? 'Nautical twilight'
              : g > -18
                ? 'Astronomical twilight'
                : 'Night',
      shadow: up ? height / Math.tan(radians(p.elevation)) : null,
      shadowDirection: up ? compass(p.azimuth + 180) : null,
      declination: p.declination,
      solarTime: clock(p.solar),
      path: Array.from({ length: 49 }, (_, i) => {
        const q = position(jd0 + i / 48, lat, lon);
        return { hour: i / 2, elevation: q.elevation, azimuth: q.azimuth };
      }),
    };
  },
  examples: [
    {
      title: 'Summer morning in Chicago',
      inputs: {
        date: '2026-06-21',
        time: '10:00',
        latitude: 41.88,
        longitude: -87.63,
        utcOffset: -5,
      },
      outputs: { elevation: 49.86, azimuth: 103.56, declination: 23.44 },
      tolerance: 0.1,
    },
    {
      title: 'December afternoon in Sydney',
      inputs: {
        date: '2026-12-21',
        time: '15:00',
        latitude: -33.87,
        longitude: 151.21,
        utcOffset: 11,
      },
      outputs: { elevation: 60.42, azimuth: 282.24, declination: -23.43 },
      tolerance: 0.1,
    },
    {
      title: 'Early morning in New York',
      inputs: { date: '2026-09-01', time: '07:30', latitude: 40.71, longitude: -74, utcOffset: -4 },
      outputs: { elevation: 11.82, azimuth: 89.27, direction: 'E' },
      tolerance: 0.15,
    },
    {
      title: 'Midnight at Greenwich',
      inputs: { date: '2026-03-20', time: '00:00', latitude: 51.48, longitude: 0, utcOffset: 0 },
      outputs: { sky: 'Night', shadow: null },
    },
  ],
  refusals: [
    {
      inputs: { date: '2026-03-20', time: '25:00', latitude: 0, longitude: 0 },
      message: '24-hour',
    },
  ],
});
