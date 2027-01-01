import { f } from 'formulast';

/** Decibels of a power ratio. */
export const powerDb = (ratio: number) => 10 * Math.log10(ratio);
/** Decibels of a voltage or pressure ratio. */
export const voltDb = (ratio: number) => 20 * Math.log10(ratio);
export const powerRatio = (db: number) => 10 ** (db / 10);
export const voltRatio = (db: number) => 10 ** (db / 20);

export const impedanceInput = (label = 'Impedance', help?: string) =>
  f.number({ label, unit: 'Ω', min: 1, max: 100, default: 8, help });

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
const E24 = [
  10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91,
];

/** The IEC 60063 preferred value closest to `value` in ratio. */
export function nearestStandard(value: number, series: 'e12' | 'e24'): number {
  const decade = Math.floor(Math.log10(value));
  let best = value;
  let gap = Infinity;
  for (let d = decade - 1; d <= decade + 1; d++)
    for (const b of series === 'e12' ? E12 : E24) {
      const v = Number(`${b}e${d - 1}`);
      const g = Math.abs(Math.log(v / value));
      if (g < gap) {
        gap = g;
        best = v;
      }
    }
  return best;
}

export const E_SERIES_SOURCE = {
  title: 'IEC 60063 E series of preferred numbers (Wikipedia)',
  url: 'https://en.wikipedia.org/wiki/E_series_of_preferred_numbers',
};

/** `count` frequencies spaced evenly in ratio, from `from` to `to`. */
export const logSpaced = (from: number, to: number, count: number) =>
  Array.from({ length: count }, (_, i) => from * (to / from) ** (i / (count - 1)));

/** A short frequency label for a chart axis, such as "250" or "1.6k". */
export const hzLabel = (hz: number) =>
  hz < 999.5 ? String(Math.round(hz)) : `${Number((hz / 1000).toPrecision(hz < 10000 ? 3 : 2))}k`;
