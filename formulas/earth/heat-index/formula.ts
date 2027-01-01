import { check, defineFormula, f } from 'formulast';
import { tempUnits, toC, toF } from '../_shared/common';

/** NWS heat index in °F. */
function heatIndex(t: number, rh: number) {
  const simple = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094);
  if ((simple + t) / 2 < 80) return simple;
  let hi =
    -42.379 +
    2.04901523 * t +
    10.14333127 * rh -
    0.22475541 * t * rh -
    0.00683783 * t * t -
    0.05481717 * rh * rh +
    0.00122874 * t * t * rh +
    0.00085282 * t * rh * rh -
    0.00000199 * t * t * rh * rh;
  if (rh < 13 && t >= 80 && t <= 112)
    hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(t - 95)) / 17);
  else if (rh > 85 && t >= 80 && t <= 87) hi += ((rh - 85) / 10) * ((87 - t) / 5);
  return hi;
}

export default defineFormula({
  title: 'Heat index',
  summary: 'Works out the heat index from air temperature and relative humidity.',
  about:
    'Humid air slows the evaporation of sweat, so it feels hotter than dry air at the same temperature. This follows the US National Weather Service method, including its adjustments for very dry and very humid air. The index assumes shade and a light wind; full sunshine can add up to 8 °C (15 °F). It is unreliable for extreme combinations far beyond ordinary weather.',
  tags: [
    'heat index',
    'feels like',
    'apparent temperature',
    'humidity',
    'humidex',
    'weather',
    'heat',
    'how hot does it feel',
  ],
  equation:
    'HI = −42.379 + 2.04901523T + 10.14333127RH − 0.22475541T·RH − 0.00683783T² − 0.05481717RH² + 0.00122874T²RH + 0.00085282T·RH² − 0.00000199T²RH²\nBelow 80 °F: HI = 0.5·(T + 61 + 1.2·(T − 68) + 0.094·RH)\nT in °F, RH in %',
  sources: [
    {
      title: 'NOAA Weather Prediction Center, The Heat Index Equation',
      url: 'https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml',
    },
    {
      title: 'National Weather Service Amarillo, What is the heat index?',
      url: 'https://www.weather.gov/ama/heatindex',
    },
  ],
  caution:
    'General guidance. Follow local heat warnings, and seek medical help for signs of heat illness.',
  headline: { units: { us: 'indexF' } },
  inputs: {
    units: tempUnits(),
    temperature: f.number({
      label: 'Air temperature',
      unit: '°C',
      follows: { units: { us: { unit: '°F' } } },
      min: 0,
      max: 135,
    }),
    humidity: f.percent({ label: 'Relative humidity', min: 0, max: 100 }),
  },
  outputs: {
    indexC: f.number({ label: 'Heat index', unit: '°C', decimals: 1 }),
    indexF: f.number({ label: 'Heat index', unit: '°F', decimals: 1 }),
    level: f.text({ label: 'Risk level' }),
    effect: f.text({ label: 'With long exposure or exertion' }),
  },
  compute: ({ units, temperature, humidity }) => {
    const t = units === 'us' ? temperature : toF(temperature);
    check(
      t >= 40 && t <= 135,
      `Enter a temperature between ${units === 'us' ? '40 and 135 °F' : '5 and 57 °C'}.`,
      'temperature',
    );
    const hi = heatIndex(t, humidity);
    check(hi <= 160, 'This mix of heat and humidity is beyond the range the index covers.');
    const r = Math.round(hi);
    const [level, effect] =
      r < 80
        ? ['Low', 'Little added risk from heat']
        : r < 90
          ? ['Caution', 'Fatigue possible']
          : r < 103
            ? ['Extreme caution', 'Heat cramps or heat exhaustion possible']
            : r < 125
              ? ['Danger', 'Heat exhaustion likely, heat stroke possible']
              : ['Extreme danger', 'Heat stroke highly likely'];
    return { indexC: toC(hi), indexF: hi, level, effect };
  },
  examples: [
    {
      title: 'Muggy summer afternoon',
      inputs: { temperature: 32, humidity: 70 },
      outputs: { indexC: 40.41, level: 'Danger' },
      tolerance: 0.01,
    },
    {
      title: 'NWS example: 100 °F, 55%',
      inputs: { units: 'us', temperature: 100, humidity: 55 },
      outputs: { indexF: 124 },
      tolerance: 0.5,
    },
    {
      title: 'NWS example: 100 °F, 15%',
      inputs: { units: 'us', temperature: 100, humidity: 15 },
      outputs: { indexF: 96 },
      tolerance: 0.5,
    },
    {
      title: 'Very dry desert air',
      inputs: { units: 'us', temperature: 100, humidity: 10 },
      outputs: { indexF: 94.12 },
      tolerance: 0.01,
    },
    {
      title: 'Very humid and warm',
      inputs: { units: 'us', temperature: 84, humidity: 90 },
      outputs: { indexF: 98.34, level: 'Extreme caution' },
      tolerance: 0.01,
    },
    {
      title: 'Mild day',
      inputs: { units: 'us', temperature: 70, humidity: 50 },
      outputs: { indexF: 69.05, level: 'Low' },
    },
  ],
  refusals: [{ inputs: { temperature: 90, humidity: 50 }, message: 'between 5 and 57' }],
});
