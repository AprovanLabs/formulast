import { check, defineFormula, f } from 'formulast';
import { vaporPressure as e0 } from '../_shared/common';

const deg = { units: { f: { unit: '°F' } } };

export default defineFormula({
  title: 'Vapor pressure deficit',
  summary:
    'Finds the vapor pressure deficit at the leaf and in the air of a greenhouse from temperature and humidity.',
  about:
    'Vapor pressure deficit measures how strongly the air pulls water from a plant. The same humidity dries leaves harder on a warm day, which is why growers watch this number. Air inside a leaf is saturated at leaf temperature, and leaves often run a degree or two cooler than the air, or warmer under strong lights. Many greenhouse crops do well between about 0.4 and 1.6 kPa, lower for cuttings and seedlings. A negative value means moisture can condense on the leaf. Give a target to see the humidity that would reach it.',
  tags: [
    'vpd',
    'vapor pressure deficit',
    'greenhouse',
    'humidity',
    'leaf temperature',
    'what is my vpd',
    'grow room',
  ],
  equation:
    'es(T) = 0.6108 × exp(17.27 T ÷ (T + 237.3)) kPa\nea = es(air) × RH\nair VPD = es(air) − ea\nleaf VPD = es(leaf) − ea',
  sources: [
    {
      title: 'FAO Irrigation and Drainage Paper 56, Chapter 3: Meteorological data',
      url: 'https://www.fao.org/4/x0490e/x0490e07.htm',
    },
  ],
  inputs: {
    units: f.choice({
      label: 'Temperature scale',
      default: 'c',
      options: { c: 'Celsius', f: 'Fahrenheit' },
    }),
    air: f.number({
      label: 'Air temperature',
      unit: '°C',
      min: -10,
      max: 55,
      follows: { units: { f: { unit: '°F', min: 14, max: 131 } } },
    }),
    rh: f.percent({ label: 'Relative humidity', min: 1, max: 100 }),
    offset: f.number({
      label: 'Leaf minus air temperature',
      unit: '°C',
      min: -10,
      max: 10,
      default: 0,
      step: 0.5,
      help: 'Negative when leaves are cooler than the air.',
      follows: { units: { f: { unit: '°F', min: -18, max: 18, step: 1 } } },
    }),
    target: f.optional(
      f.number({
        label: 'Target leaf VPD',
        unit: 'kPa',
        min: 0.05,
        max: 5,
        step: 0.1,
        help: 'Optional. Gives the humidity needed to reach it.',
      }),
    ),
  },
  outputs: {
    leafVpd: f.number({ label: 'Leaf VPD', unit: 'kPa', decimals: 2 }),
    airVpd: f.number({ label: 'Air VPD', unit: 'kPa', decimals: 2 }),
    targetRh: f.optional(f.percent({ label: 'Humidity for the target', decimals: 0 })),
    dewPoint: f.number({ label: 'Dew point', unit: '°C', decimals: 1, follows: deg }),
    saturated: f.number({ label: 'Saturation vapor pressure of air', unit: 'kPa', decimals: 2 }),
    actual: f.number({ label: 'Actual vapor pressure', unit: 'kPa', decimals: 2 }),
    chart: f.table({
      label: 'Leaf VPD across humidity',
      columns: {
        humidity: f.percent({ label: 'Relative humidity' }),
        vpd: f.number({ label: 'Leaf VPD', unit: 'kPa', decimals: 2 }),
      },
    }),
  },
  chart: { type: 'line', table: 'chart', x: 'humidity', y: ['vpd'] },
  compute: ({ units, air, rh, offset, target }) => {
    const fahr = units === 'f';
    const c = fahr ? ((air - 32) * 5) / 9 : air;
    const leaf = c + (fahr ? (offset * 5) / 9 : offset);
    const saturated = e0(c);
    const atLeaf = e0(leaf);
    const actual = (saturated * rh) / 100;
    const a = Math.log(actual / 0.6108);
    const dew = (237.3 * a) / (17.27 - a);
    let targetRh: number | null = null;
    if (target !== null) {
      targetRh = ((atLeaf - target) / saturated) * 100;
      check(
        targetRh > 0 && targetRh <= 100,
        'No humidity reaches that target at these temperatures.',
        'target',
      );
    }
    return {
      leafVpd: atLeaf - actual,
      airVpd: saturated - actual,
      targetRh,
      dewPoint: fahr ? (dew * 9) / 5 + 32 : dew,
      saturated,
      actual,
      chart: Array.from({ length: 17 }, (_, i) => ({
        humidity: 20 + i * 5,
        vpd: atLeaf - (saturated * (20 + i * 5)) / 100,
      })),
    };
  },
  examples: [
    {
      title: 'Greenhouse with cooler leaves',
      inputs: { air: 25, rh: 60, offset: -2 },
      outputs: {
        leafVpd: 0.9087709919,
        airVpd: 1.267111087,
        actual: 1.900666631,
        saturated: 3.167777718,
        dewPoint: 16.69562181,
      },
    },
    {
      title: 'FAO-56 saturation pressures',
      inputs: { air: 24.5, rh: 100 },
      outputs: { saturated: 3.075, airVpd: 0 },
      tolerance: 0.001,
    },
    {
      title: 'Humidity for a 1 kPa target',
      inputs: { air: 24, rh: 50, offset: -1, target: 1 },
      outputs: {
        leafVpd: 1.317478884,
        airVpd: 1.491958739,
        actual: 1.491958739,
        saturated: 2.983917477,
        dewPoint: 12.94057557,
        targetRh: 60.63966702,
      },
    },
    {
      title: 'Readings in Fahrenheit',
      inputs: { units: 'f', air: 78, rh: 65, offset: -3 },
      outputs: {
        leafVpd: 0.8358906091,
        airVpd: 1.14594553,
        actual: 2.128184556,
        saturated: 3.274130086,
        dewPoint: 65.27850001,
      },
    },
  ],
  refusals: [{ inputs: { air: 10, rh: 50, target: 3 }, message: 'No humidity' }],
});
