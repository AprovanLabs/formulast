// Units of measure and switching between metric and US units.
import { type Change, type Field, type Follows, f } from '../core/fields';
import { refuse } from '../core/formula';
import { namesGap } from '../core/gaps';

export const INCH = 0.0254;
export const FOOT = 0.3048;
export const YARD = 0.9144;
export const MILE = 1609.344;
export const NAUTICAL_MILE = 1852;
export const POUND = 0.45359237;
export const OUNCE = POUND / 16;
export const US_GALLON = 231 * INCH ** 3;
export const UK_GALLON = 0.00454609;
export const GRAVITY = 9.80665;
export const POUND_FORCE = POUND * GRAVITY;
export const BTU = 1055.05585262;

/** Exponents of m, kg, s, A, K, mol, cd, bit, and money. */
export type Dims = number[];

export interface Unit {
  /** Size in SI base units. */
  factor: number;
  dims: Dims;
  /** Added after scaling, for °C and °F. */
  offset?: number;
}

const BASE = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd', 'bit', '$'];
const dims = (spec: string): Dims => {
  const d = BASE.map(() => 0);
  for (const part of spec.split(' ').filter(Boolean)) {
    const m = /^([a-zA-Z$]+)(-?\d*)$/.exec(part)!;
    d[BASE.indexOf(m[1])] = m[2] ? +m[2] : 1;
  }
  return d;
};

// symbol|aliases = factor dims. A leading * accepts SI prefixes.
const TABLE: [string, number, string, number?][] = [
  ['*m|meter|meters|metre|metres', 1, 'm'],
  ['in|inch|inches|"', INCH, 'm'],
  ["ft|foot|feet|'", FOOT, 'm'],
  ['yd|yard|yards', YARD, 'm'],
  ['mi|mile|miles', MILE, 'm'],
  ['nmi|NM', NAUTICAL_MILE, 'm'],
  ['au|AU', 149597870700, 'm'],
  ['ly', 9460730472580800, 'm'],
  ['*g|gram|grams', 1e-3, 'kg'],
  ['t|tonne|tonnes', 1000, 'kg'],
  ['lb|lbs|pound|pounds', POUND, 'kg'],
  ['oz|ounce|ounces', OUNCE, 'kg'],
  ['st|stone', 14 * POUND, 'kg'],
  ['ton|tons', 2000 * POUND, 'kg'],
  ['*s|sec|secs|second|seconds', 1, 's'],
  ['min|mins|minute|minutes', 60, 's'],
  ['h|hr|hrs|hour|hours', 3600, 's'],
  ['d|day|days', 86400, 's'],
  ['wk|week|weeks', 604800, 's'],
  ['mo|month|months', 2629746, 's'],
  ['yr|year|years', 31556952, 's'],
  ['*A|amp|amps', 1, 'A'],
  ['*K|kelvin', 1, 'K'],
  ['°C|degC|celsius', 1, 'K', 273.15],
  ['°F|degF|fahrenheit', 5 / 9, 'K', (459.67 * 5) / 9],
  ['*mol|mole|moles', 1, 'mol'],
  ['cd', 1, 'cd'],
  ['*L|l|liter|liters|litre|litres', 1e-3, 'm3'],
  ['gal|gallon|gallons', US_GALLON, 'm3'],
  ['qt|quart|quarts', US_GALLON / 4, 'm3'],
  ['pt|pint|pints', US_GALLON / 8, 'm3'],
  ['cup|cups', US_GALLON / 16, 'm3'],
  ['floz', US_GALLON / 128, 'm3'],
  ['tbsp', US_GALLON / 256, 'm3'],
  ['tsp', US_GALLON / 768, 'm3'],
  ['ha|hectare|hectares', 1e4, 'm2'],
  ['acre|acres|ac', 4046.8564224, 'm2'],
  ['mph', MILE / 3600, 'm s-1'],
  ['kph|kmh', 1 / 3.6, 'm s-1'],
  ['kn|kt|knot|knots', NAUTICAL_MILE / 3600, 'm s-1'],
  ['*N|newton|newtons', 1, 'kg m s-2'],
  ['lbf', POUND_FORCE, 'kg m s-2'],
  ['kgf', GRAVITY, 'kg m s-2'],
  ['*Pa|pascal|pascals', 1, 'kg m-1 s-2'],
  ['bar', 1e5, 'kg m-1 s-2'],
  ['mbar', 100, 'kg m-1 s-2'],
  ['atm', 101325, 'kg m-1 s-2'],
  ['psi', POUND_FORCE / INCH ** 2, 'kg m-1 s-2'],
  ['mmHg|torr', 133.322387415, 'kg m-1 s-2'],
  ['inHg', 3386.389, 'kg m-1 s-2'],
  ['*J|joule|joules', 1, 'kg m2 s-2'],
  ['cal', 4.184, 'kg m2 s-2'],
  ['kcal|Cal', 4184, 'kg m2 s-2'],
  ['*Wh', 3600, 'kg m2 s-2'],
  ['*eV', 1.602176634e-19, 'kg m2 s-2'],
  ['BTU|Btu|btu', BTU, 'kg m2 s-2'],
  ['*W|watt|watts', 1, 'kg m2 s-3'],
  ['hp', 745.69987158227, 'kg m2 s-3'],
  ['*Hz|hertz', 1, 's-1'],
  // An angular speed, so that torque times rpm is power. `convert` bridges it to Hz.
  ['rpm', (2 * Math.PI) / 60, 's-1'],
  ['*V|volt|volts', 1, 'kg m2 s-3 A-1'],
  ['*Ω|ohm|ohms', 1, 'kg m2 s-3 A-2'],
  ['*C|coulomb|coulombs', 1, 'A s'],
  ['*Ah', 3600, 'A s'],
  ['*F|farad|farads', 1, 'kg-1 m-2 s4 A2'],
  ['*H|henry', 1, 'kg m2 s-2 A-2'],
  ['*T|tesla', 1, 'kg s-2 A-1'],
  ['lm|lumen|lumens', 1, 'cd'],
  ['lx|lux', 1, 'cd m-2'],
  ['*bit|bits|b', 1, 'bit'],
  ['*B|byte|bytes', 8, 'bit'],
  ['KiB', 8 * 1024, 'bit'],
  ['MiB', 8 * 1024 ** 2, 'bit'],
  ['GiB', 8 * 1024 ** 3, 'bit'],
  ['TiB', 8 * 1024 ** 4, 'bit'],
  ['*bps', 1, 'bit s-1'],
  ['rad|radian|radians', 1, ''],
  ['deg|°|degree|degrees', Math.PI / 180, ''],
  ['rev|turn|turns', 2 * Math.PI, ''],
  ['$|dollar|dollars', 1, '$'],
];

const PREFIX: Record<string, number> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  µ: 1e-6,
  μ: 1e-6,
  m: 1e-3,
  c: 1e-2,
  d: 0.1,
  h: 100,
  k: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
  P: 1e15,
};

let index: Map<string, [number, string, number | undefined, boolean]> | undefined;
function table() {
  if (!index) {
    index = new Map();
    for (const [names, k, d, o] of TABLE) {
      const pre = names[0] === '*';
      for (const n of (pre ? names.slice(1) : names).split('|')) index.set(n, [k, d, o, pre]);
    }
  }
  return index;
}

/** One named unit, such as `km`, `feet`, or `kWh`, or null. */
export function unitNamed(name: string): Unit | null {
  const t = table();
  const hit = t.get(name);
  if (hit)
    return hit[2] === undefined
      ? { factor: hit[0], dims: dims(hit[1]) }
      : { factor: hit[0], dims: dims(hit[1]), offset: hit[2] };
  const p = Object.hasOwn(PREFIX, name[0]) ? PREFIX[name[0]] : 0;
  const rest = p ? t.get(name.slice(1)) : undefined;
  if (!rest?.[3]) return null;
  // Only the usual prefixes, so words like "dm" work but "hm" and "cs" don't.
  if (
    'cdh'.includes(name[0]) &&
    !['cm', 'cl', 'cL', 'dm', 'dL', 'dl', 'hPa', 'hL', 'hl'].includes(name)
  )
    return null;
  return { factor: rest[0] * p, dims: dims(rest[1]) };
}

export const sameDims = (a: Dims, b: Dims) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
export const noDims = (): Dims => BASE.map(() => 0);
export const mixDims = (a: Dims, b: Dims, k = 1): Dims => a.map((x, i) => x + k * b[i]);
export const powDims = (a: Dims, k: number): Dims => a.map((x) => x * k);

const NAMED: [string, string][] = [
  ['N', 'kg m s-2'],
  ['Pa', 'kg m-1 s-2'],
  ['J', 'kg m2 s-2'],
  ['W', 'kg m2 s-3'],
  ['V', 'kg m2 s-3 A-1'],
  ['Ω', 'kg m2 s-3 A-2'],
  ['C', 'A s'],
];

/** The SI unit for a set of dimensions, such as `m/s` or `W`. */
export function siName(d: Dims): string {
  for (const [n, spec] of NAMED) if (sameDims(d, dims(spec))) return n;
  const part = (i: number, k: number) => (k === 1 ? BASE[i] : `${BASE[i]}^${Number(k.toFixed(3))}`);
  const top: string[] = [];
  const bottom: string[] = [];
  d.forEach((k, i) => {
    if (k > 0) top.push(part(i, k));
    else if (k < 0) bottom.push(part(i, -k));
  });
  if (!bottom.length) return top.join('·');
  if (!top.length)
    return d
      .map((k, i) => (k ? part(i, k) : ''))
      .filter(Boolean)
      .join('·');
  return `${top.join('·')}/${bottom.length > 1 ? `(${bottom.join('·')})` : bottom[0]}`;
}

/** A compound unit such as `km/h`, `m^2`, `kg·m/s2`, or `W/(m2 K)`, or null. */
export function parseUnit(text: string): Unit | null {
  return compound(text, unitNamed);
}

function compound(text: string, named: (n: string) => Unit | null): Unit | null {
  const t = text
    .trim()
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/[·*]/g, ' ')
    .replace(/\s+per\s+/g, '/');
  const whole = named(t);
  if (whole) return whole;
  const toks = t.match(/[A-Za-zµμΩ°$]+|\^?-?\d+|[/()]|\S/g) ?? [];
  let i = 0;
  const one = (depth: number): Unit | null => {
    const tok = toks[i++];
    let u: Unit | null = null;
    if (tok === '(' && depth < 8) {
      u = many(depth + 1);
      if (toks[i++] !== ')') return null;
    } else if (tok === '1') u = { factor: 1, dims: noDims() };
    else if (tok) u = named(tok);
    if (!u) return null;
    if (/^\^?-?\d+$/.test(toks[i] ?? '')) {
      const k = Number(toks[i++].replace('^', ''));
      if (Math.abs(k) > 12) return null;
      u = { factor: u.factor ** k, dims: powDims(u.dims, k) };
    }
    return { factor: u.factor, dims: u.dims };
  };
  const many = (depth: number): Unit | null => {
    let u = one(depth);
    while (u && i < toks.length && toks[i] !== ')') {
      const div = toks[i] === '/';
      if (div) i++;
      const v = one(depth);
      if (!v) return null;
      u = div
        ? { factor: u.factor / v.factor, dims: mixDims(u.dims, v.dims, -1) }
        : { factor: u.factor * v.factor, dims: mixDims(u.dims, v.dims) };
    }
    return u;
  };
  const u = toks.length ? many(0) : null;
  return u && i === toks.length ? u : null;
}

const words = (t: string) => t.match(/[A-Za-zµμΩ°$]+/g) ?? [];
const TURN = 2 * Math.PI;

const spinWord = (w: string): 'cycles' | 'angle' | undefined =>
  w === 'hertz' || (w.endsWith('Hz') && unitNamed(w))
    ? 'cycles'
    : /^(rpm|rad|radians?|deg|degrees?|°|rev|turns?)$/.test(w)
      ? 'angle'
      : undefined;

/** Whether a unit counts cycles (`Hz`) or turns (`rpm`, `rev`, `rad/s`). */
export function spinOf(text: string): 'cycles' | 'angle' | undefined {
  let found: 'cycles' | 'angle' | undefined;
  for (const w of words(text)) found = spinWord(w) ?? found;
  return found;
}

/** The power of the part of a unit that spins: 1 for `rpm`, -1 for `W/Hz`, 2 for `Hz^2`. */
export function spinPower(text: string): number {
  if (!spinOf(text)) return 0;
  const u = compound(text, (n) =>
    unitNamed(n) ? { factor: 1, dims: BASE.map((_, i) => (i === 0 && spinWord(n) ? 1 : 0)) } : null,
  );
  return u ? u.dims[0] : 1;
}

/** `degrees` marks a plain number of degrees from inverse trigonometry. */
export type Spin = 'cycles' | 'angle' | 'degrees';

/**
 * The factor between the bases of two units. It is 1 except between cycles and angles,
 * where one cycle is a full turn. `power` is the `spinPower` of the units.
 */
export const spinFactor = (a?: Spin, b?: Spin, power = 1) =>
  !a || !b || a === b || a === 'degrees' || b === 'degrees'
    ? 1
    : TURN ** (a === 'cycles' ? power : -power);

/** Converts between units written as text: `convert(5, 'mi', 'km')`. Refuses mismatches. */
export function convert(x: number, from: string, to: string, field?: string): number {
  return shift(x, from, to, field, false);
}

function shift(x: number, from: string, to: string, field: string | undefined, gap: boolean) {
  const a = parseUnit(from) ?? refuse(`Unknown unit "${from.slice(0, 30)}".`, field);
  const b = parseUnit(to) ?? refuse(`Unknown unit "${to.slice(0, 30)}".`, field);
  if (!sameDims(a.dims, b.dims))
    refuse(`Can't convert ${from.slice(0, 30)} to ${to.slice(0, 30)}.`, field);
  const turn = spinFactor(spinOf(from), spinOf(to), spinPower(from));
  const off = gap ? 0 : (a.offset ?? 0) - (b.offset ?? 0);
  return (x * a.factor * turn + off) / b.factor;
}

export type System = 'metric' | 'us';

/** A choice between metric and US units. Name the input `units`. */
export const systemInput = (start: System = 'metric', o: { convert?: boolean } = {}) =>
  f.choice({
    label: 'Units',
    options: { metric: 'Metric', us: 'US' },
    default: start,
    convert: o.convert,
  });

/**
 * A number field in `metric` units that switches to `us` units with the `units` input.
 * Bounds and the default convert too unless `us` changes are given.
 */
export function measure(
  label: string,
  metric: string,
  us: string,
  o: {
    min?: number;
    max?: number;
    default?: number;
    decimals?: number;
    step?: number;
    help?: string;
    advanced?: boolean;
    /** `'difference'` for a difference between temperatures. Labels such as "Temperature rise" imply it. */
    convert?: 'difference';
    us?: Change<number>;
  } = {},
): Field<number> {
  const { us: given = {}, convert: how, ...rest } = o;
  const c: Change<number> = { unit: us };
  const [a, b] = [parseUnit(metric), parseUnit(us)];
  const gap = !!a && !!b && !!(a.offset || b.offset) && (how === 'difference' || namesGap(label));
  // Kept in the case, which outputs accept too.
  if (gap) c.convert = 'difference';
  const move = (x: number, round: (y: number) => number) =>
    round(shift(x, metric, us, undefined, gap));
  if (rest.min !== undefined) c.min = move(rest.min, (y) => Number(y.toPrecision(6)));
  if (rest.max !== undefined) c.max = move(rest.max, (y) => Number(y.toPrecision(6)));
  if (rest.default !== undefined)
    c.default = Math.min(
      c.max ?? Infinity,
      Math.max(
        c.min ?? -Infinity,
        move(rest.default, (y) => Number(y.toPrecision(3))),
      ),
    );
  const follows: Follows<number> = { units: { us: { ...c, ...given } } };
  return f.number({ label, unit: metric, ...rest, follows });
}

/** Pass `{ convert: 'difference' }` for a difference between temperatures. */
type Gap = { convert?: 'difference' };

/** The value in metric units, whichever system it was entered in. */
export const toMetric = (x: number, system: System, metric: string, us: string, o: Gap = {}) =>
  system === 'us' ? shift(x, us, metric, undefined, o.convert === 'difference') : x;
/** A metric value in the chosen system. */
export const fromMetric = (x: number, system: System, metric: string, us: string, o: Gap = {}) =>
  system === 'us' ? shift(x, metric, us, undefined, o.convert === 'difference') : x;
