import { check, defineFormula, f } from 'formulast';
import { toC, toF } from '../_shared/common';

const chillF = (t: number, mph: number) => {
  const v = mph ** 0.16;
  return 35.74 + 0.6215 * t - 35.75 * v + 0.4275 * t * v;
};

export default defineFormula({
  title: 'Wind chill',
  summary: 'Works out the wind chill temperature from air temperature and wind speed.',
  about:
    'Wind strips heat from exposed skin, so moving air feels colder than the thermometer reads. This uses the index adopted by the US and Canadian weather services in 2001, defined for temperatures at or below 10 °C (50 °F) and winds above 4.8 km/h (3 mph). Risk levels follow Environment Canada. The index assumes shade; bright sun can make it feel 6 to 10 °C warmer. Wind cools objects faster but never below the actual air temperature.',
  tags: [
    'wind chill',
    'windchill',
    'feels like',
    'apparent temperature',
    'frostbite',
    'weather',
    'cold',
    'how cold does it feel',
  ],
  equation: 'WC (°F) = 35.74 + 0.6215·T − 35.75·V^0.16 + 0.4275·T·V^0.16\nT in °F, V in mph',
  sources: [
    {
      title: 'National Weather Service, Understanding Wind Chill',
      url: 'https://www.weather.gov/safety/cold-wind-chill-chart',
    },
    {
      title: 'Environment and Climate Change Canada, Wind chill and the Wind Chill Index',
      url: 'https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html',
    },
  ],
  caution:
    'General guidance. Follow local weather warnings and take extra care with children and older adults.',
  headline: { units: { us: 'chillF' } },
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric (°C, km/h)', us: 'US (°F, mph)' },
    }),
    temperature: f.number({
      label: 'Air temperature',
      unit: '°C',
      follows: { units: { us: { unit: '°F' } } },
      min: -130,
      max: 50,
    }),
    wind: f.number({
      label: 'Wind speed',
      unit: 'km/h',
      follows: { units: { us: { unit: 'mph' } } },
      min: 0,
      max: 250,
    }),
  },
  outputs: {
    chillC: f.number({ label: 'Wind chill', unit: '°C', decimals: 1 }),
    chillF: f.number({ label: 'Wind chill', unit: '°F', decimals: 1 }),
    dropC: f.number({ label: 'Colder than the air by', unit: '°C', decimals: 1 }),
    dropF: f.number({ label: 'Colder than the air by', unit: '°F', decimals: 1 }),
    risk: f.text({ label: 'Frostbite risk' }),
  },
  compute: ({ units, temperature, wind }) => {
    const us = units === 'us';
    const t = us ? temperature : toF(temperature);
    const v = us ? wind : wind / 1.609344;
    check(
      t <= 50.0001,
      `Wind chill is defined only at or below ${us ? '50 °F' : '10 °C'}.`,
      'temperature',
    );
    check(t >= -130, 'That temperature is unrealistically low.', 'temperature');
    check(
      v > 3,
      `Wind chill is defined only for winds above ${us ? '3 mph' : '4.8 km/h'}.`,
      'wind',
    );
    const w = chillF(t, v);
    const c = toC(w);
    const r = Math.round(c);
    return {
      chillC: c,
      chillF: w,
      dropC: toC(t) - c,
      dropF: t - w,
      risk:
        t >= 32 || r > -10
          ? 'Low'
          : r > -28
            ? 'Moderate: risk with long exposure'
            : r > -40
              ? 'High: exposed skin can freeze in 10–30 minutes'
              : r > -48
                ? 'Very high: exposed skin can freeze in 5–10 minutes'
                : r > -55
                  ? 'Severe: exposed skin can freeze in 2–5 minutes'
                  : 'Extreme: exposed skin can freeze in 2 minutes or less',
    };
  },
  examples: [
    {
      title: 'Windy winter day',
      inputs: { temperature: -10, wind: 30 },
      outputs: { chillC: -19.52 },
      tolerance: 0.1,
    },
    {
      title: '0 °F with a 15 mph wind',
      inputs: { units: 'us', temperature: 0, wind: 15 },
      outputs: { chillF: -19.4, dropF: 19.4 },
      tolerance: 0.01,
    },
    {
      title: 'Cool and breezy',
      inputs: { units: 'us', temperature: 40, wind: 10 },
      outputs: { chillF: 33.64, risk: 'Low' },
      tolerance: 0.01,
    },
  ],
  refusals: [
    { inputs: { temperature: 15, wind: 20 }, message: 'at or below' },
    { inputs: { temperature: 0, wind: 2 }, message: 'above 4.8' },
  ],
});
