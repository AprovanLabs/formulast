import { defineFormula, type Example, f, type Meta } from 'formulast';

/** [name, symbol, size of one unit in the base unit] */
export type Unit = readonly [string, string, number];

export const INCH = 0.0254;
export const FOOT = 0.3048;
export const YARD = 0.9144;
export const MILE = 1609.344;
export const NAUTICAL_MILE = 1852;
export const POUND = 0.45359237;
export const OUNCE = POUND / 16;
export const GRAIN = POUND / 7000;
export const GRAVITY = 9.80665;
export const POUND_FORCE = POUND * GRAVITY;
/** Cubic meters. */
export const US_GALLON = 231 * INCH ** 3;
export const UK_GALLON = 0.00454609;
export const BTU = 1055.05585262;

export const NIST = {
  title: 'NIST Special Publication 811, Appendix B.9: Factors for units listed by kind of quantity',
  url: 'https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9',
};

export const options = <K extends string>(
  units: Record<K, readonly [string, string, ...any[]]>,
) => {
  const out = {} as Record<K, string>;
  for (const k of Object.keys(units) as K[]) {
    const [name, symbol] = units[k];
    out[k] = name === symbol ? name : `${name} (${symbol})`;
  }
  return out;
};

export const unitInputs = <K extends string>(
  units: Record<K, readonly [string, string, ...any[]]>,
  label: string,
  min = -1e30,
  max = 1e30,
) => ({
  value: f.number({ label, min, max }),
  from: f.choice<K>({ label: 'From', options: options(units) }),
  to: f.choice<K>({ label: 'To', options: options(units) }),
});

export const unitOutputs = {
  result: f.number({ label: 'Converted value', help: 'The value in the target unit.' }),
  unit: f.text({ label: 'Target unit', help: 'Symbol of the target unit.' }),
};

export const allUnits = f.table({
  label: 'In every unit',
  columns: {
    unit: f.text({ label: 'Unit' }),
    value: f.number({ label: 'Value' }),
  },
});

export const everyUnit = <K extends string>(
  units: Record<K, readonly [string, string, ...any[]]>,
  into: (k: K) => number,
) => {
  const names = options(units);
  return (Object.keys(units) as K[]).map((k) => ({ unit: names[k], value: into(k) }));
};

type In<K extends string> = { value: number; from: K; to: K };
type Out = { result: number; unit: string; factor: number };

/** A converter whose units are fixed multiples of one base unit. */
export function converter<const K extends string>(
  def: Meta & {
    label: string;
    units: Record<K, Unit>;
    examples: Example<In<NoInfer<K>>, Out>[];
  },
) {
  const { label, units, examples, ...meta } = def;
  return defineFormula({
    equation: 'result = value × size of source unit ÷ size of target unit',
    sources: [NIST],
    ...meta,
    inputs: unitInputs<K>(units, label),
    outputs: {
      ...unitOutputs,
      factor: f.number({
        label: 'Conversion factor',
        help: 'Multiply a value in the source unit by this to get the target unit.',
      }),
      all: allUnits,
    },
    compute: ({ value, from, to }) => {
      const size = units[from][2];
      const factor = size / units[to][2];
      return {
        result: (value * size) / units[to][2],
        unit: units[to][1],
        factor,
        all: everyUnit<K>(units, (k) => (value * size) / units[k][2]),
      };
    },
    examples: examples as Example<In<K>, Out>[],
  });
}
