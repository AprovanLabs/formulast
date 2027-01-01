import { check, defineFormula, f } from 'formulast';
import { si } from '../_shared/parts';
import { DIGITS, NAMES, pick } from './bands';

const MULT: Record<string, number> = {
  ...Object.fromEntries(DIGITS.map((d, i) => [d, i])),
  gold: -1,
  silver: -2,
  pink: -3,
};
const TOL: Record<string, number> = {
  brown: 1,
  red: 2,
  orange: 0.05,
  yellow: 0.02,
  green: 0.5,
  blue: 0.25,
  violet: 0.1,
  gray: 0.01,
  gold: 5,
  silver: 10,
  none: 20,
};
const TCR: Record<string, number> = {
  black: 250,
  brown: 100,
  red: 50,
  orange: 15,
  yellow: 25,
  green: 20,
  blue: 10,
  violet: 5,
  gray: 1,
};
const digit = (label: string) => f.choice({ label, options: pick(DIGITS, (k) => String(MULT[k])) });

export default defineFormula({
  title: 'Resistor color code',
  summary: 'Reads the resistance, tolerance, and range from the colored bands on a resistor.',
  about:
    'Read the bands from the end where they sit closest; the tolerance band is usually set apart. Three- and four-band parts carry two digits, and five- and six-band parts carry three. The sixth band gives the temperature coefficient. Colors follow IEC 60062:2016. Some older or high-voltage parts use gray for 0.05%, or yellow and gray in place of gold and silver.',
  tags: [
    'resistor',
    'color code',
    'colour code',
    'bands',
    'iec 60062',
    'tolerance',
    'ohms',
    'circuit',
    'what value is this resistor',
  ],
  equation: 'R = digits × 10^multiplier\nrange = R × (1 ± tolerance)',
  sources: [{ title: 'IEC 60062:2016, Marking codes for resistors and capacitors' }],
  inputs: {
    bands: f.choice({
      label: 'Number of bands',
      default: 'four',
      options: { three: '3 bands', four: '4 bands', five: '5 bands', six: '6 bands' },
    }),
    band1: digit('First digit'),
    band2: digit('Second digit'),
    band3: f.optional(
      f.choice({
        label: 'Third digit',
        help: 'Only for 5- and 6-band resistors.',
        options: pick(DIGITS, (k) => String(MULT[k])),
      }),
    ),
    multiplier: f.choice({
      label: 'Multiplier',
      options: pick(Object.keys(MULT), (k) => `×${si(10 ** MULT[k], '').trim()}`),
    }),
    tolerance: f.choice<string>({
      label: 'Tolerance band',
      default: 'gold',
      help: 'Ignored for 3-band resistors, which are ±20%.',
      options: {
        ...pick(
          Object.keys(TOL).filter((k) => k !== 'none'),
          (k) => `±${TOL[k]}%`,
        ),
        none: 'None (±20%)',
      },
    }),
    tempco: f.optional(
      f.choice({
        label: 'Temperature coefficient band',
        help: 'Only for 6-band resistors.',
        options: pick(Object.keys(TCR), (k) => `${TCR[k]} ppm/K`),
      }),
    ),
  },
  outputs: {
    value: f.text({ label: 'Resistance' }),
    ohms: f.number({ label: 'Resistance in ohms', unit: 'Ω' }),
    spread: f.percent({ label: 'Tolerance (±)' }),
    lowest: f.number({ label: 'Lowest in tolerance', unit: 'Ω' }),
    highest: f.number({ label: 'Highest in tolerance', unit: 'Ω' }),
    drift: f.optional(f.number({ label: 'Temperature coefficient', unit: 'ppm/K' })),
    colors: f.list({ label: 'Bands in order', of: f.text({ label: 'Color' }) }),
  },
  compute: ({ bands, band1, band2, band3, multiplier, tolerance, tempco }) => {
    const precise = bands === 'five' || bands === 'six';
    check(!precise || band3, 'Choose a third digit for a 5- or 6-band resistor.', 'band3');
    check(bands !== 'six' || tempco, 'Choose the sixth band’s color.', 'tempco');
    const digits = precise ? [band1, band2, band3!] : [band1, band2];
    const n = digits.reduce((t, d) => t * 10 + MULT[d], 0);
    const ohms = Number(`${n}e${MULT[multiplier]}`);
    const tol = bands === 'three' ? 'none' : tolerance;
    const spread = TOL[tol];
    const colors = [...digits, multiplier];
    if (tol !== 'none') colors.push(tol);
    if (bands === 'six') colors.push(tempco!);
    return {
      value: `${si(ohms, 'Ω')} ±${spread}%`,
      ohms,
      spread,
      lowest: ohms * (1 - spread / 100),
      highest: ohms * (1 + spread / 100),
      drift: bands === 'six' ? TCR[tempco!] : null,
      colors: colors.map((c) => NAMES[c]),
    };
  },
  examples: [
    {
      title: '4.7 kΩ, four bands',
      inputs: { band1: 'yellow', band2: 'violet', multiplier: 'red', tolerance: 'gold' },
      outputs: { ohms: 4700, value: '4.7 kΩ ±5%', lowest: 4465, highest: 4935 },
    },
    {
      title: '560 Ω, five bands',
      inputs: {
        bands: 'five',
        band1: 'green',
        band2: 'blue',
        band3: 'black',
        multiplier: 'black',
        tolerance: 'brown',
      },
      outputs: { ohms: 560, spread: 1, colors: ['Green', 'Blue', 'Black', 'Black', 'Brown'] },
    },
    {
      title: '2.7 MΩ',
      inputs: { band1: 'red', band2: 'violet', multiplier: 'green', tolerance: 'gold' },
      outputs: { ohms: 2700000 },
    },
    {
      title: 'Below 10 Ω, three bands',
      inputs: { bands: 'three', band1: 'red', band2: 'red', multiplier: 'gold' },
      outputs: { ohms: 2.2, spread: 20, highest: 2.64 },
    },
    {
      title: 'Six bands',
      inputs: {
        bands: 'six',
        band1: 'brown',
        band2: 'black',
        band3: 'black',
        multiplier: 'brown',
        tolerance: 'brown',
        tempco: 'red',
      },
      outputs: { ohms: 1000, drift: 50 },
    },
  ],
  refusals: [
    {
      inputs: { bands: 'five', band1: 'red', band2: 'red', multiplier: 'red' },
      message: 'third digit',
    },
  ],
});
