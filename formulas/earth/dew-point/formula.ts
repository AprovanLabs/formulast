import { check, defineFormula, f } from 'formulast';
import { dewPoint, tempUnits, toC, toF, vaporPressure } from '../_shared/common';

export default defineFormula({
  title: 'Dew point',
  summary: 'Finds the dew point from temperature and humidity, or the humidity from the dew point.',
  about:
    'The dew point is the temperature air must cool to before its water vapor condenses. It tracks how muggy the air feels better than relative humidity does, and surfaces colder than it will fog or sweat. Give either humidity or dew point. The Magnus approximation used here is accurate to a few tenths of a degree between −45 and 60 °C. Below freezing it describes dew over liquid water, which sits slightly under the frost point.',
  tags: [
    'dew point',
    'dewpoint',
    'relative humidity',
    'humidity',
    'condensation',
    'absolute humidity',
    'weather',
    'what is the dew point',
  ],
  equation:
    'eₛ = 6.112·exp(17.62·T ÷ (243.12 + T)) hPa\nγ = ln(RH ÷ 100) + 17.62·T ÷ (243.12 + T)\nTd = 243.12·γ ÷ (17.62 − γ)',
  sources: [
    {
      title: 'WMO, Guide to Instruments and Methods of Observation (WMO-No. 8), Vol. I, Annex 4.B',
    },
  ],
  headline: 'solved',
  solve: { inputs: ['humidity', 'dew'], count: 1 },
  inputs: {
    units: tempUnits(),
    temperature: f.number({
      label: 'Air temperature',
      unit: '°C',
      follows: { units: { us: { unit: '°F' } } },
      min: -50,
      max: 140,
    }),
    humidity: f.optional(f.percent({ label: 'Relative humidity', min: 1, max: 100 })),
    dew: f.optional(
      f.number({
        label: 'Dew point',
        unit: '°C',
        follows: { units: { us: { unit: '°F' } } },
        min: -150,
        max: 140,
      }),
    ),
  },
  outputs: {
    dewC: f.number({
      label: 'Dew point',
      unit: '°C',
      decimals: 1,
    }),
    dewF: f.number({
      label: 'Dew point',
      unit: '°F',
      decimals: 1,
    }),
    rh: f.percent({ label: 'Relative humidity', decimals: 1 }),
    feel: f.text({ label: 'How it feels in warm weather' }),
    absolute: f.number({ label: 'Water vapor in the air', unit: 'g/m³', decimals: 1 }),
    vapor: f.number({ label: 'Vapor pressure', unit: 'hPa', decimals: 2 }),
    spread: f.number({ label: 'Cooling needed to reach saturation', unit: '°C', decimals: 1 }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: ({ units, temperature, humidity, dew }) => {
    check((humidity === null) !== (dew === null), 'Fill in either relative humidity or dew point.');
    const c = (x: number) => (units === 'us' ? toC(x) : x);
    const t = c(temperature);
    check(
      t >= -45 && t <= 60,
      `Enter a temperature between ${units === 'us' ? '−49 and 140 °F' : '−45 and 60 °C'}.`,
      'temperature',
    );
    const d = dew === null ? dewPoint(t, humidity!) : c(dew);
    check(d <= t + 1e-9, 'The dew point can’t be above the air temperature.', 'dew');
    const e = vaporPressure(d);
    return {
      dewC: d,
      dewF: toF(d),
      rh: humidity ?? (100 * e) / vaporPressure(t),
      feel:
        d < 10
          ? 'Dry'
          : d < 16
            ? 'Comfortable'
            : d < 18
              ? 'Slightly humid'
              : d < 21
                ? 'Humid'
                : d < 24
                  ? 'Very humid'
                  : 'Oppressive',
      absolute: ((e * 100) / (461.5 * (t + 273.15))) * 1000,
      vapor: e,
      spread: Math.max(0, t - d),
      solved: dew !== null ? 'rh' : units === 'us' ? 'dewF' : 'dewC',
    };
  },
  examples: [
    {
      title: 'Warm afternoon',
      inputs: { temperature: 25, humidity: 60 },
      outputs: { dewC: 16.69, vapor: 18.96, absolute: 13.78 },
      tolerance: 0.01,
    },
    {
      title: 'Tropical evening',
      inputs: { temperature: 30, humidity: 80 },
      outputs: { dewC: 26.17, feel: 'Oppressive' },
      tolerance: 0.01,
    },
    {
      title: 'Indoors in °F',
      inputs: { units: 'us', temperature: 68, humidity: 50 },
      outputs: { dewF: 48.66, solved: 'dewF' },
      tolerance: 0.01,
    },
    {
      title: 'Humidity from dew point',
      inputs: { temperature: 25, dew: 15 },
      outputs: { rh: 53.85, solved: 'rh' },
      tolerance: 0.01,
    },
  ],
  refusals: [{ inputs: { temperature: 10, dew: 12 }, message: 'above the air' }],
});
