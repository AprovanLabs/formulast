import { type Change, check, f, formatNumber, gcd, round, type When } from 'formulast';

export type Units = 'imperial' | 'metric';

export const CM_PER_IN = 2.54;

/** The unit switch. Measurements are in inches or centimeters, purchases in yards or meters. */
export const unitsInput = (def: Units = 'imperial', imperial = 'in, yd', metric = 'cm, m') =>
  f.choice({
    label: 'Units',
    default: def,
    options: { imperial: `Imperial (${imperial})`, metric: `Metric (${metric})` },
  });

interface Extra {
  help?: string;
  advanced?: boolean;
  when?: When;
  step?: number;
  decimals?: number;
}

type Range = [min: number, max: number, def?: number];

/**
 * Field builders for one formula. Each takes the imperial case and the metric case, and
 * writes whichever is the default into the field and the other under `follows`.
 */
export function system(def: Units = 'imperial') {
  const other: Units = def === 'imperial' ? 'metric' : 'imperial';
  const split = (imp: Change<number>, met: Change<number>) => {
    const [base, alt] = def === 'imperial' ? [imp, met] : [met, imp];
    const change: Record<string, unknown> = {};
    for (const k of Object.keys(alt) as (keyof Change<number>)[])
      if (alt[k] !== undefined && alt[k] !== base[k]) change[k] = alt[k];
    return {
      ...base,
      follows: Object.keys(change).length ? { units: { [other]: change } } : undefined,
    };
  };
  const range = (unit: string, [min, max, d]: Range): Change<number> => ({
    unit,
    min,
    max,
    default: d,
  });
  /** A number input with its own unit, bounds, and default in each system. */
  const input = (
    label: string,
    imp: [unit: string, ...Range],
    met: [unit: string, ...Range],
    extra: Extra = {},
  ) =>
    f.number({
      label,
      ...extra,
      ...split(range(imp[0], imp.slice(1) as Range), range(met[0], met.slice(1) as Range)),
    });
  /** A number output whose unit follows the system. */
  const output = (
    label: string,
    imp: string,
    met: string,
    extra: Extra = {},
    otherLabel?: string,
  ) =>
    f.number({
      label,
      ...extra,
      ...split(
        { unit: imp, label: otherLabel && def === 'metric' ? otherLabel : label },
        { unit: met, label: otherLabel && def === 'imperial' ? otherLabel : label },
      ),
    });
  return {
    input,
    output,
    split,
    /** A measurement in inches or centimeters. */
    len: (label: string, imp: Range, met: Range, extra?: Extra) =>
      input(label, ['in', ...imp], ['cm', ...met], extra),
    /** A length bought by the yard or the meter. */
    bolt: (label: string, imp: Range, met: Range, extra?: Extra) =>
      input(label, ['yd', ...imp], ['m', ...met], extra),
    lenOut: (label: string, extra?: Extra) => output(label, 'in', 'cm', extra),
    boltOut: (label: string, extra?: Extra) => output(label, 'yd', 'm', extra),
    /** Usable width of the fabric. */
    width: (imp = 44, met = 112, extra: Extra = {}, label = 'Usable fabric width') =>
      input(label, ['in', 10, 130, imp], ['cm', 25, 330, met], {
        help: 'The width you can cut from, inside the selvages.',
        ...extra,
      }),
    /** The step a shop cuts to. */
    buyStep: () =>
      input('Round purchases up to', ['yd', 0.01, 5, 0.125], ['m', 0.01, 5, 0.1], {
        advanced: true,
        help: 'The smallest step the shop cuts. 0.125 yd is an eighth of a yard.',
      }),
    price: (what = 'Price') =>
      f.optional(
        f.money({
          label: `${what} per ${def === 'metric' ? 'meter' : 'yard'}`,
          min: 0,
          max: 100000,
          advanced: true,
          help: 'Optional. Adds the cost of the fabric to buy.',
          follows: {
            units: {
              [other]: { label: `${what} per ${other === 'metric' ? 'meter' : 'yard'}` },
            },
          },
        }),
      ),
  };
}

export const costOut = f.optional(f.money({ label: 'Cost of fabric' }));
export const costOf = (price: number | null, amount: number) =>
  price === null ? null : price * amount;

const dust = (x: number) => 1e-9 * Math.max(1, Math.abs(x));
/** Rounds up, forgiving floating-point dust. */
export const up = (x: number) => Math.max(0, Math.ceil(x - dust(x)));
/** Rounds down, forgiving floating-point dust. */
export const down = (x: number) => Math.max(0, Math.floor(x + dust(x)));
export const upTo = (x: number, step: number) => up(x / step) * step;
export const fits = (x: number, room: number) => x <= room + dust(room);

/** Inches in a yard, or centimeters in a meter. */
export const perBolt = (u: Units) => (u === 'imperial' ? 36 : 100);
/** Converts a measurement to yards or meters. */
export const toBolt = (x: number, u: Units) => x / perBolt(u);
/** The amount to buy for a length of fabric, rounded up to the shop's step. */
export const toBuy = (x: number, u: Units, step: number) => upTo(toBolt(x, u), step);

/** Refuses a mode's main input when it is missing. */
export function need<T>(v: T | null, message: string, field: string): T {
  check(v !== null, message, field);
  return v;
}

/** A measurement as text: inches to the nearest sixteenth, centimeters to the millimeter. */
export function measure(x: number, u: Units, bare = false): string {
  if (u === 'metric') {
    const s = Math.abs(x) < 1 ? formatNumber(x) : formatNumber(round(x, 1));
    return bare ? s : `${s} cm`;
  }
  const n = Math.round(x * 16);
  let s: string;
  if (n === 0 && x > 0) s = formatNumber(x);
  else {
    const whole = Math.floor(n / 16);
    const part = n % 16;
    const g = gcd(part, 16);
    s = !part ? `${whole}` : `${whole ? `${whole} ` : ''}${part / g}/${16 / g}`;
  }
  return bare ? s : `${s} in`;
}

export const sizeText = (w: number, h: number, u: Units) =>
  `${measure(w, u, true)} × ${measure(h, u)}`;

/**
 * The fewest widths of fabric that, sewn side by side, cover `span`. Each seam takes
 * `seam` from both of the pieces it joins.
 */
export function widthsFor(span: number, width: number, seam: number, field: string) {
  if (fits(span, width)) return 1;
  const loss = 2 * seam;
  check(
    width - loss > width / 4,
    'The seam allowance uses up too much of the fabric width.',
    field,
  );
  return up((span - loss) / (width - loss));
}

/**
 * Length of fabric for `count` identical rectangles cut from strips across the fabric.
 * Tries both orientations and keeps the shorter. Null when the piece is too wide.
 */
export function stripLength(count: number, w: number, h: number, width: number) {
  if (count <= 0) return 0;
  let best: number | null = null;
  for (const [across, along] of [
    [w, h],
    [h, w],
  ]) {
    const per = down(width / across);
    if (per < 1) continue;
    const total = up(count / per) * along;
    if (best === null || total < best) best = total;
  }
  return best;
}

/** Strips across the fabric, joined end to end with straight seams, that give `total` length. */
export const joinedStrips = (total: number, width: number, seam: number) =>
  total <= 0 ? 0 : up(total / (width - 2 * seam));
