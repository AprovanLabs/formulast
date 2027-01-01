import { check, clamp, dayOfYear, defineFormula, f, radians } from 'formulast';
import { vaporPressure as e0, need } from '../_shared/common';

export default defineFormula({
  title: 'Reference evapotranspiration',
  summary:
    'Estimates daily water demand of a reference grass crop from weather data with the FAO-56 Penman-Monteith method.',
  about:
    'Combines the energy from sunlight with the drying power of warm, windy air to find how much water a well-watered grass surface loses in a day. Multiply by a crop coefficient, often 0.3 to 0.5 early in the season and 1.0 to 1.2 at full cover, to get crop water use for irrigation planning. When humidity is unknown, the dew point is taken as the day’s low temperature, which overstates humidity in dry climates. Without radiation data, sunlight is estimated from the daily temperature range. Wind is adjusted to 2 m and held at 0.5 m/s or more, and soil heat flux is ignored.',
  tags: [
    'evapotranspiration',
    'eto',
    'et0',
    'penman monteith',
    'fao 56',
    'crop water use',
    'irrigation',
    'how much water does my crop need',
  ],
  equation:
    'ETo = [0.408 Δ Rn + γ (900 ÷ (T + 273)) u₂ (es − ea)] ÷ [Δ + γ (1 + 0.34 u₂)]\nRn = 0.77 Rs − Rnl\nETc = Kc × ETo',
  sources: [
    {
      title: 'FAO Irrigation and Drainage Paper 56, Chapter 3: Meteorological data',
      url: 'https://www.fao.org/4/x0490e/x0490e07.htm',
    },
    {
      title: 'FAO Irrigation and Drainage Paper 56, Chapter 4: Determination of ETo',
      url: 'https://www.fao.org/4/x0490e/x0490e08.htm',
    },
  ],
  inputs: {
    date: f.date({ label: 'Date', help: 'For monthly averages, use the 15th of the month.' }),
    latitude: f.number({
      label: 'Latitude',
      unit: '°',
      min: -66,
      max: 66,
      help: 'Negative south of the equator.',
    }),
    elevation: f.number({ label: 'Elevation', unit: 'm', min: -400, max: 5000, default: 0 }),
    tMax: f.number({ label: 'High temperature', unit: '°C', min: -30, max: 55 }),
    tMin: f.number({ label: 'Low temperature', unit: '°C', min: -40, max: 45 }),
    humidity: f.choice({
      label: 'Humidity data',
      default: 'range',
      options: {
        range: 'High and low relative humidity',
        mean: 'Mean relative humidity',
        dew: 'Dew point',
        none: 'Unknown',
      },
    }),
    rhMax: f.optional(
      f.percent({ label: 'High relative humidity', min: 1, max: 100, when: { humidity: 'range' } }),
    ),
    rhMin: f.optional(
      f.percent({ label: 'Low relative humidity', min: 1, max: 100, when: { humidity: 'range' } }),
    ),
    rhMean: f.optional(
      f.percent({ label: 'Mean relative humidity', min: 1, max: 100, when: { humidity: 'mean' } }),
    ),
    dewPoint: f.optional(
      f.number({ label: 'Dew point', unit: '°C', min: -50, max: 40, when: { humidity: 'dew' } }),
    ),
    wind: f.number({
      label: 'Average wind speed',
      unit: 'm/s',
      min: 0,
      max: 30,
      default: 2,
      help: 'Use 2 m/s when unknown.',
    }),
    windHeight: f.number({
      label: 'Height of wind measurement',
      unit: 'm',
      min: 0.5,
      max: 30,
      default: 2,
      advanced: true,
    }),
    sunlight: f.choice({
      label: 'Sunlight data',
      default: 'hours',
      options: {
        hours: 'Hours of bright sunshine',
        measured: 'Measured solar radiation',
        inland: 'Estimate, inland site',
        coastal: 'Estimate, coastal site',
      },
    }),
    sunshine: f.optional(
      f.number({
        label: 'Hours of bright sunshine',
        unit: 'h',
        min: 0,
        max: 24,
        when: { sunlight: 'hours' },
      }),
    ),
    solar: f.optional(
      f.number({
        label: 'Solar radiation',
        unit: 'MJ/m²/day',
        min: 0,
        max: 45,
        when: { sunlight: 'measured' },
      }),
    ),
    kc: f.number({ label: 'Crop coefficient', min: 0.1, max: 1.5, default: 1, step: 0.05 }),
  },
  outputs: {
    eto: f.number({ label: 'Reference evapotranspiration', unit: 'mm/day', decimals: 2 }),
    etc: f.number({ label: 'Crop evapotranspiration', unit: 'mm/day', decimals: 2 }),
    etcInches: f.number({
      label: 'Crop evapotranspiration in inches',
      unit: 'in/day',
      decimals: 3,
    }),
    vpd: f.number({ label: 'Vapor pressure deficit', unit: 'kPa', decimals: 2 }),
    rn: f.number({ label: 'Net radiation', unit: 'MJ/m²/day', decimals: 2 }),
    rs: f.number({ label: 'Solar radiation at the ground', unit: 'MJ/m²/day', decimals: 2 }),
    ra: f.number({ label: 'Radiation above the atmosphere', unit: 'MJ/m²/day', decimals: 2 }),
    daylight: f.number({ label: 'Day length', unit: 'h', decimals: 1 }),
    u2: f.number({ label: 'Wind speed at 2 m', unit: 'm/s', decimals: 2 }),
  },
  compute: (i) => {
    const { tMax, tMin, elevation } = i;
    check(tMax >= tMin, 'The high temperature must be at least the low.', 'tMax');
    const t = (tMax + tMin) / 2;
    const p = 101.3 * ((293 - 0.0065 * elevation) / 293) ** 5.26;
    const gamma = 0.665e-3 * p;
    const slope = (4098 * e0(t)) / (t + 237.3) ** 2;
    const es = (e0(tMax) + e0(tMin)) / 2;

    let ea: number;
    if (i.humidity === 'range') {
      const hi = need(i.rhMax, 'the high relative humidity', 'rhMax');
      const lo = need(i.rhMin, 'the low relative humidity', 'rhMin');
      check(hi >= lo, 'The high humidity must be at least the low.', 'rhMax');
      ea = (e0(tMin) * hi + e0(tMax) * lo) / 200;
    } else if (i.humidity === 'mean') {
      ea = (need(i.rhMean, 'the mean relative humidity', 'rhMean') / 100) * es;
    } else if (i.humidity === 'dew') {
      ea = e0(need(i.dewPoint, 'the dew point', 'dewPoint'));
      check(ea <= es + 1e-9, 'The dew point is too high for these temperatures.', 'dewPoint');
    } else ea = e0(tMin);

    const u2 = Math.max(0.5, (i.wind * 4.87) / Math.log(67.8 * i.windHeight - 5.42));

    const j = dayOfYear(i.date);
    const phi = radians(i.latitude);
    const dr = 1 + 0.033 * Math.cos((2 * Math.PI * j) / 365);
    const dec = 0.409 * Math.sin((2 * Math.PI * j) / 365 - 1.39);
    const ws = Math.acos(clamp(-Math.tan(phi) * Math.tan(dec), -1, 1));
    const ra =
      ((24 * 60) / Math.PI) *
      0.082 *
      dr *
      (ws * Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.sin(ws));
    const daylight = (24 / Math.PI) * ws;
    const rso = (0.75 + 2e-5 * elevation) * ra;

    let rs: number;
    if (i.sunlight === 'hours') {
      const n = need(i.sunshine, 'the hours of sunshine', 'sunshine');
      check(
        n <= daylight + 0.5,
        `Sunshine can’t exceed the ${daylight.toFixed(1)} hours of daylight.`,
        'sunshine',
      );
      rs = (0.25 + 0.5 * Math.min(1, n / daylight)) * ra;
    } else if (i.sunlight === 'measured') rs = need(i.solar, 'the solar radiation', 'solar');
    else rs = Math.min(rso, (i.sunlight === 'coastal' ? 0.19 : 0.16) * Math.sqrt(tMax - tMin) * ra);

    const black = (4.903e-9 * ((tMax + 273.16) ** 4 + (tMin + 273.16) ** 4)) / 2;
    const rnl = black * (0.34 - 0.14 * Math.sqrt(ea)) * (1.35 * Math.min(1, rs / rso) - 0.35);
    const rn = 0.77 * rs - rnl;
    const vpd = es - ea;
    const eto =
      (0.408 * slope * rn + ((gamma * 900) / (t + 273)) * u2 * vpd) /
      (slope + gamma * (1 + 0.34 * u2));
    const etc = eto * i.kc;
    return { eto, etc, etcInches: etc / 25.4, vpd, rn, rs, ra, daylight, u2 };
  },
  examples: [
    {
      title: 'July day near Brussels (FAO-56)',
      inputs: {
        date: '2026-07-06',
        latitude: 50.8,
        elevation: 100,
        tMax: 21.5,
        tMin: 12.3,
        rhMax: 84,
        rhMin: 63,
        wind: 2.78,
        windHeight: 10,
        sunshine: 9.25,
      },
      outputs: { eto: 3.88, ra: 41.09, rs: 22.07, rn: 13.28, vpd: 0.589, u2: 2.078 },
      tolerance: 0.03,
    },
    {
      title: 'Temperature only near Lyon (FAO-56)',
      inputs: {
        date: '2026-07-15',
        latitude: 45.72,
        elevation: 200,
        tMax: 26.6,
        tMin: 14.8,
        humidity: 'none',
        sunlight: 'inland',
      },
      outputs: { eto: 4.56, ra: 40.55, rs: 22.29, rn: 13.48, vpd: 0.9 },
      tolerance: 0.05,
    },
    {
      title: 'Summer corn with measured radiation',
      inputs: {
        date: '2026-07-20',
        latitude: 41,
        elevation: 350,
        tMax: 31,
        tMin: 18,
        humidity: 'mean',
        rhMean: 65,
        wind: 3,
        sunlight: 'measured',
        solar: 25,
        kc: 1.2,
      },
      outputs: {
        eto: 5.788433707,
        etc: 6.946120448,
        ra: 40.29179224,
        rs: 25,
        rn: 15.2892542,
        vpd: 1.147401754,
        daylight: 14.53913193,
        u2: 3.000666611,
      },
    },
    {
      title: 'Southern summer from dew point',
      inputs: {
        date: '2026-01-15',
        latitude: -34.6,
        elevation: 25,
        tMax: 30,
        tMin: 20,
        humidity: 'dew',
        dewPoint: 17,
        wind: 0.2,
        sunlight: 'coastal',
      },
      outputs: {
        eto: 5.104883776,
        etc: 5.104883776,
        ra: 43.35295114,
        rs: 26.04787309,
        rn: 15.94067832,
        vpd: 1.352943813,
        daylight: 14.07064503,
        u2: 0.5,
      },
    },
  ],
  refusals: [
    {
      inputs: {
        date: '2026-07-06',
        latitude: 40,
        tMax: 10,
        tMin: 15,
        humidity: 'none',
        sunlight: 'inland',
      },
      message: 'high temperature',
    },
  ],
});
