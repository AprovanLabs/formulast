import { check, defineFormula, f, refuse } from 'formulast';

// Conventional kitchen chart: [gas mark, label, °F, °C, description]
const MARKS: [number, string, number, number, string][] = [
  [0.25, '¼', 225, 110, 'Very cool'],
  [0.5, '½', 250, 120, 'Very cool'],
  [1, '1', 275, 140, 'Cool'],
  [2, '2', 300, 150, 'Cool'],
  [3, '3', 325, 160, 'Moderate'],
  [4, '4', 350, 180, 'Moderate'],
  [5, '5', 375, 190, 'Moderately hot'],
  [6, '6', 400, 200, 'Moderately hot'],
  [7, '7', 425, 220, 'Hot'],
  [8, '8', 450, 230, 'Hot'],
  [9, '9', 475, 240, 'Very hot'],
  [10, '10', 500, 260, 'Very hot'],
];

const toF = (c: number) => (c * 9) / 5 + 32;
const toC = (x: number) => ((x - 32) * 5) / 9;

export default defineFormula({
  title: 'Fan oven temperature',
  summary: 'Converts oven temperatures between conventional and fan ovens, °C, °F, and gas mark.',
  about:
    'A fan, or convection, oven moves hot air around the food, so it cooks faster than a conventional oven at the same setting. The usual adjustment is 20 °C lower in metric recipes and 25 °F lower in US ones. Gas marks follow the rounded chart used in British recipes, where gas mark 4 is 350 °F or 180 °C. Some ovens adjust for convection on their own, so check the manual.',
  tags: [
    'convection',
    'fan oven',
    'gas mark',
    'oven temperature',
    'baking',
    'fahrenheit to celsius',
    'what temperature for a fan oven',
  ],
  equation:
    'fan °C = conventional °C − 20\nconvection °F = conventional °F − 25\n°F = °C × 9/5 + 32\ngas mark n ≥ 1: °F = 250 + 25 × n',
  sources: [
    {
      title: 'BBC Good Food, Conversion guides',
      url: 'https://www.bbcgoodfood.com/howto/guide/conversion-guides',
    },
  ],
  inputs: {
    temperature: f.number({
      label: 'Recipe temperature',
      unit: '°C',
      min: 0.25,
      max: 550,
      follows: {
        scale: {
          f: { unit: '°F' },
          fanF: { unit: '°F' },
          gas: { label: 'Recipe gas mark', unit: 'gas mark', step: 0.25 },
        },
      },
    }),
    scale: f.choice({
      label: 'Given as',
      default: 'c',
      options: {
        c: '°C, conventional',
        f: '°F, conventional',
        fanC: '°C, fan',
        fanF: '°F, convection',
        gas: 'Gas mark (0.25, 0.5, 1–10)',
      },
    }),
  },
  outputs: {
    fanCelsius: f.number({ label: 'Fan oven (°C)', unit: '°C', decimals: 0 }),
    celsius: f.number({ label: 'Conventional (°C)', unit: '°C', decimals: 0 }),
    fanFahrenheit: f.number({ label: 'Convection (°F)', unit: '°F', decimals: 0 }),
    fahrenheit: f.number({ label: 'Conventional (°F)', unit: '°F', decimals: 0 }),
    gasMark: f.text({ label: 'Nearest gas mark' }),
    heat: f.text({ label: 'Oven heat' }),
  },
  headline: { scale: { f: 'fanFahrenheit', fanC: 'celsius', fanF: 'fahrenheit' } },
  compute: ({ temperature: t, scale }) => {
    let c: number;
    let fh: number;
    if (scale === 'gas') {
      const m = MARKS.find((x) => x[0] === t);
      if (!m) refuse('Gas marks are 0.25, 0.5, or a whole number from 1 to 10.', 'temperature');
      [, , fh, c] = m;
    } else if (scale === 'c' || scale === 'fanC') {
      c = scale === 'fanC' ? t + 20 : t;
      fh = toF(c);
    } else {
      fh = scale === 'fanF' ? t + 25 : t;
      c = toC(fh);
    }
    check(
      fh >= 150 && fh <= 600,
      'Enter an oven temperature between about 65 and 315 °C (150–600 °F).',
      'temperature',
    );
    const col = scale === 'f' || scale === 'fanF' ? 2 : 3;
    const v = col === 2 ? fh : c;
    const near = MARKS.reduce((a, b) => (Math.abs(b[col] - v) < Math.abs(a[col] - v) ? b : a));
    const off = fh < 212 ? 'Below gas mark ¼' : fh > 512 ? 'Above gas mark 10' : null;
    return {
      fanCelsius: c - 20,
      celsius: c,
      fanFahrenheit: fh - 25,
      fahrenheit: fh,
      gasMark: off ?? near[1],
      heat: fh < 212 ? 'Very low' : fh > 512 ? 'Extremely hot' : near[4],
    };
  },
  examples: [
    {
      title: '180 °C cake',
      inputs: { temperature: 180 },
      outputs: { fanCelsius: 160, fahrenheit: 356, fanFahrenheit: 331, gasMark: '4' },
    },
    {
      title: '350 °F to convection',
      inputs: { temperature: 350, scale: 'f' },
      outputs: { fanFahrenheit: 325, celsius: 176.67, gasMark: '4' },
      tolerance: 0.01,
    },
    {
      title: 'Gas mark 6',
      inputs: { temperature: 6, scale: 'gas' },
      outputs: { fahrenheit: 400, celsius: 200, fanCelsius: 180 },
    },
    {
      title: 'From a fan setting',
      inputs: { temperature: 200, scale: 'fanC' },
      outputs: { celsius: 220, gasMark: '7' },
    },
  ],
  refusals: [{ inputs: { temperature: 3.5, scale: 'gas' }, message: 'Gas marks' }],
});
