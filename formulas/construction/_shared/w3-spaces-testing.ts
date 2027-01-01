// Unit switching for the tests of the layout widgets.

type Inputs = Record<string, any>;

/** Inputs with every length in `keys`, at the top or in table rows, mapped through `f`. */
export function mapLengths(inputs: Inputs, keys: string[], f: (v: number) => number): Inputs {
  const one = (o: Inputs): Inputs =>
    Object.fromEntries(
      Object.entries(o).map(([k, v]) => [
        k,
        Array.isArray(v) ? v.map(one) : keys.includes(k) && typeof v === 'number' ? f(v) : v,
      ]),
    );
  return one(inputs);
}

/** Inputs switched to the other system, each length rounded to `digits` significant digits. */
export function switched(
  inputs: Inputs,
  keys: string[],
  metricPerUs: number,
  digits: number,
  defaults: Record<string, [number, number]> = {},
): Inputs {
  const us = inputs.units === 'us';
  const full = { ...inputs };
  for (const [k, d] of Object.entries(defaults)) full[k] ??= d[us ? 1 : 0];
  const k = us ? metricPerUs : 1 / metricPerUs;
  return {
    ...mapLengths(full, keys, (v) => Number((v * k).toPrecision(digits))),
    units: us ? 'metric' : 'us',
  };
}

/** Inputs with each length moved by up to `by` either way, the same way on every run. */
export function shaken(inputs: Inputs, keys: string[], by: number, seed = 3): Inputs {
  let s = seed;
  return mapLengths(inputs, keys, (v) => {
    s = (s * 16807) % 2147483647;
    return v === 0 ? 0 : v + by * ((2 * s) / 2147483647 - 1);
  });
}
