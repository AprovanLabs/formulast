import { check, defineFormula, f } from 'formulast';
import { C, exactly, unitsBy } from '../_shared/common';

const MEDIA = {
  air: 343,
  water: 1481,
  steel: 5960,
  light: C,
} as const;
type Medium = keyof typeof MEDIA | 'custom';
const SCALE = { hz: 1, khz: 1e3, mhz: 1e6, ghz: 1e9, thz: 1e12 };
const LEN = { m: 1, cm: 0.01, mm: 0.001, um: 1e-6, nm: 1e-9 };
const byFreq = unitsBy('frequencyUnit', { khz: 'kHz', mhz: 'MHz', ghz: 'GHz', thz: 'THz' });
const byLen = unitsBy('lengthUnit', { cm: 'cm', mm: 'mm', um: 'µm', nm: 'nm' });

export default defineFormula({
  title: 'Wave speed and wavelength',
  summary: 'Relates the speed, frequency, and wavelength of a sound, light, or other wave.',
  about:
    'Every wave obeys speed = frequency × wavelength. Pick a medium and give either frequency or wavelength. To find the speed instead, choose the custom medium and fill in both. Results come back in the units you selected. The preset speeds are typical values; sound in air speeds up by about 0.6 m/s for each degree warmer.',
  tags: [
    'wave speed',
    'wavelength',
    'frequency',
    'period',
    'waves',
    'sound',
    'radio',
    'what is the wavelength',
  ],
  equation: 'v = f·λ\nT = 1 ÷ f',
  headline: 'solved',
  inputs: {
    medium: f.choice<Medium>({
      label: 'Wave and medium',
      default: 'air',
      options: {
        air: 'Sound in air (343 m/s)',
        water: 'Sound in fresh water (1,481 m/s)',
        steel: 'Sound in steel (5,960 m/s)',
        light: 'Light or radio in vacuum',
        custom: 'Custom or unknown speed',
      },
    }),
    frequency: f.optional(
      f.number({ label: 'Frequency', unit: 'Hz', follows: byFreq, min: 1e-9, max: 1e15 }),
    ),
    frequencyUnit: f.choice({
      label: 'Frequency unit',
      default: 'hz',
      options: { hz: 'Hz', khz: 'kHz', mhz: 'MHz', ghz: 'GHz', thz: 'THz' },
    }),
    wavelength: f.optional(
      f.number({ label: 'Wavelength', unit: 'm', follows: byLen, min: 1e-9, max: 1e15 }),
    ),
    lengthUnit: f.choice({
      label: 'Wavelength unit',
      default: 'm',
      options: { m: 'm', cm: 'cm', mm: 'mm', um: 'µm', nm: 'nm' },
    }),
    speed: f.optional(
      f.number({
        label: 'Custom wave speed',
        unit: 'm/s',
        min: 1e-6,
        max: C,
        when: { medium: 'custom' },
        help: 'Clear this and fill in both frequency and wavelength to solve for the speed.',
      }),
    ),
  },
  outputs: {
    lambda: f.number({ label: 'Wavelength', unit: 'm', follows: byLen }),
    freq: f.number({ label: 'Frequency', unit: 'Hz', follows: byFreq }),
    v: f.number({ label: 'Wave speed', unit: 'm/s' }),
    period: f.number({ label: 'Period', unit: 's' }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: ({ medium, frequency, frequencyUnit, wavelength, lengthUnit, speed }) => {
    const fs = SCALE[frequencyUnit];
    const ls = LEN[lengthUnit];
    let v: number | null = medium === 'custom' ? speed : MEDIA[medium];
    let fr = frequency === null ? null : frequency * fs;
    let l = wavelength === null ? null : wavelength * ls;
    exactly(
      2,
      [v, fr, l],
      medium === 'custom'
        ? 'Fill in exactly two of frequency, wavelength, and speed.'
        : 'Fill in either frequency or wavelength. To find the speed, choose a custom medium.',
    );
    const solved = l === null ? 'lambda' : fr === null ? 'freq' : 'v';
    if (l === null) l = v! / fr!;
    else if (fr === null) fr = v! / l;
    else v = fr * l;
    check(v! <= C * 1.000001, 'That wave would outrun light. Check the values and units.');
    return { lambda: l / ls, freq: fr! / fs, v: v!, period: 1 / fr!, solved };
  },
  examples: [
    {
      title: 'Concert A in air',
      inputs: { frequency: 440 },
      outputs: { lambda: 0.779545, v: 343 },
      tolerance: 0.000001,
    },
    {
      title: 'FM radio station',
      inputs: { medium: 'light', frequency: 100, frequencyUnit: 'mhz' },
      outputs: { lambda: 2.99792458 },
    },
    {
      title: 'Green light',
      inputs: {
        medium: 'light',
        wavelength: 500,
        lengthUnit: 'nm',
        frequencyUnit: 'thz',
      },
      outputs: { freq: 599.584916 },
    },
    {
      title: 'Ripples in a tank',
      inputs: { medium: 'custom', frequency: 20, wavelength: 1.5, lengthUnit: 'cm' },
      outputs: { v: 0.3, period: 0.05 },
    },
    {
      title: 'Sound in cold air',
      inputs: { medium: 'custom', frequency: 500, speed: 330 },
      outputs: { lambda: 0.66, period: 0.002 },
      tolerance: 1e-9,
    },
  ],
  refusals: [{ inputs: { frequency: 10, wavelength: 2 }, message: 'either' }],
});
