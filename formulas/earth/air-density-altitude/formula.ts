import { check, defineFormula, f } from 'formulast';
import { densityAltitude, ISA, pressureAltitude, pressureAt, R_AIR, RHO0 } from '../_shared/air';
import { dewPoint, toC, vaporPressure } from '../_shared/common';

export default defineFormula({
  title: 'Air density and density altitude',
  summary:
    'Finds how dense the air is and the standard altitude at which it would be equally thin.',
  about:
    'Warm, high, or humid air is thinner, which saps engine power and wing lift and lets balls carry farther. Density altitude expresses that as the height in the standard atmosphere with the same density. Enter the altimeter setting or sea-level pressure from a weather report; it is converted to the pressure at your elevation. Humidity is optional and usually adds only a little.',
  tags: [
    'density altitude',
    'air density',
    'pressure altitude',
    'altimeter',
    'aviation',
    'altitude',
    'atmosphere',
    'how thin is the air',
  ],
  equation:
    'ρ = (P − e) ÷ (287.05·T) + e ÷ (461.5·T)\npressure altitude = 44330.8·(1 − (P ÷ 1013.25)^0.190263) m\ndensity altitude = 44330.8·(1 − (ρ ÷ 1.225)^0.234969) m',
  sources: [
    ISA,
    {
      title: 'National Weather Service El Paso, Density Altitude',
      url: 'https://www.weather.gov/media/epz/wxcalc/densityAltitude.pdf',
    },
  ],
  caution:
    'For learning and rough planning. Pilots should use approved performance charts and official weather.',
  headline: { units: { us: 'densityAltFt' } },
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric (m, °C, hPa)', us: 'US (ft, °F, inHg)' },
    }),
    elevation: f.number({
      label: 'Elevation',
      unit: 'm',
      follows: { units: { us: { unit: 'ft' } } },
      min: -1500,
      max: 30000,
    }),
    temperature: f.number({
      label: 'Air temperature',
      unit: '°C',
      follows: { units: { us: { unit: '°F' } } },
      min: -80,
      max: 140,
    }),
    setting: f.optional(
      f.number({
        label: 'Altimeter setting',
        unit: 'hPa',
        follows: {
          units: {
            us: { unit: 'inHg', help: 'Sea-level pressure. Blank means standard: 29.92 inHg.' },
          },
        },
        min: 25,
        max: 1100,
        help: 'Sea-level pressure. Blank means standard: 1013.25 hPa.',
      }),
    ),
    humidity: f.percent({ label: 'Relative humidity', min: 0, max: 100, default: 0 }),
  },
  outputs: {
    densityAltM: f.number({ label: 'Density altitude', unit: 'm', decimals: 0 }),
    densityAltFt: f.number({ label: 'Density altitude', unit: 'ft', decimals: 0 }),
    density: f.number({ label: 'Air density', unit: 'kg/m³', decimals: 3 }),
    relative: f.percent({ label: 'Compared with standard sea level', decimals: 1 }),
    pressureAltM: f.number({ label: 'Pressure altitude', unit: 'm', decimals: 0 }),
    pressureAltFt: f.number({ label: 'Pressure altitude', unit: 'ft', decimals: 0 }),
    station: f.number({ label: 'Station pressure', unit: 'hPa', decimals: 1 }),
    dew: f.optional(f.number({ label: 'Dew point', unit: '°C', decimals: 1 })),
  },
  compute: ({ units, elevation, temperature, setting, humidity }) => {
    const us = units === 'us';
    const h = us ? elevation * 0.3048 : elevation;
    const c = us ? toC(temperature) : temperature;
    const p0 = setting === null ? 1013.25 : us ? setting * 33.86389 : setting;
    check(
      h >= -500 && h <= 9000,
      `Enter an elevation up to ${us ? '29,500 ft' : '9,000 m'}.`,
      'elevation',
    );
    check(
      c >= -60 && c <= 60,
      `Enter a temperature between ${us ? '−76 and 140 °F' : '−60 and 60 °C'}.`,
      'temperature',
    );
    check(
      p0 >= 870 && p0 <= 1085,
      `Enter an altimeter setting near ${us ? '29.92 inHg' : '1013 hPa'}.`,
      'setting',
    );
    const p = pressureAt(h, p0 * 100);
    const e = vaporPressure(c) * humidity;
    const T = c + 273.15;
    const rho = (p - e) / (R_AIR * T) + e / (461.5 * T);
    const da = densityAltitude(rho);
    const pa = pressureAltitude(p);
    return {
      densityAltM: da,
      densityAltFt: da / 0.3048,
      density: rho,
      relative: (100 * rho) / RHO0,
      pressureAltM: pa,
      pressureAltFt: pa / 0.3048,
      station: p / 100,
      dew: humidity > 0 ? dewPoint(c, humidity) : null,
    };
  },
  examples: [
    {
      title: 'Hot day in Denver',
      inputs: { elevation: 1609, temperature: 30 },
      outputs: { densityAltFt: 8149, pressureAltFt: 5279 },
      tolerance: 30,
    },
    {
      title: 'Standard day at sea level',
      inputs: { elevation: 0, temperature: 15 },
      outputs: { densityAltM: 0, pressureAltM: 0, density: 1.225 },
      tolerance: 0.5,
    },
    {
      title: 'Humid coast',
      inputs: { elevation: 0, temperature: 30, humidity: 70.3 },
      outputs: { densityAltFt: 2117 },
      tolerance: 30,
    },
    {
      title: 'Mountain airport in US units',
      inputs: { units: 'us', elevation: 4921.26, temperature: 95, setting: 29.825 },
      outputs: { densityAltFt: 8352, pressureAltFt: 5007 },
      tolerance: 30,
    },
  ],
});
