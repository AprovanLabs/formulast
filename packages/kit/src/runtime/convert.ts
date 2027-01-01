// Moves an entered number from one unit to another when the form switches units.
import { activeChanges, type Conversion, resolve, type Spec, type Values } from '../core/fields';
import { namesGap } from '../core/gaps';
import { INCH, MILE, parseUnit, sameDims, UK_GALLON, type Unit, US_GALLON } from '../lib/units';

export type Move = (x: number) => number;

const like = (k: number, of: string): Unit => {
  const u = parseUnit(of)!;
  return { factor: u.factor * k, dims: u.dims };
};
const ARCSEC = Math.PI / 648000;
const TROY = 0.0311034768;
const GRAIN = TROY / 480;

/** Spellings people put beside fields that the expression parser leaves alone. */
const EXTRA: Record<string, () => Unit> = {
  cc: () => like(1, 'mL'),
  floz: () => like(1 / 128, 'gal'),
  ukgal: () => like(UK_GALLON, 'm3'),
  cfm: () => like(1, 'ft3/min'),
  gpm: () => like(1, 'gal/min'),
  sqm: () => like(1, 'm2'),
  mil: () => like(INCH / 1000, 'm'),
  pc: () => like(3.085677581491367e16, 'm'),
  kpc: () => like(3.085677581491367e19, 'm'),
  Mpc: () => like(3.085677581491367e22, 'm'),
  Gpc: () => like(3.085677581491367e25, 'm'),
  ozt: () => like(TROY, 'kg'),
  dwt: () => like(TROY / 20, 'kg'),
  gr: () => like(GRAIN, 'kg'),
  grain: () => like(GRAIN, 'kg'),
  grains: () => like(GRAIN, 'kg'),
  ct: () => like(2e-4, 'kg'),
  ksi: () => like(1000, 'psi'),
  psia: () => like(1, 'psi'),
  psig: () => like(1, 'psi'),
  barg: () => like(1, 'bar'),
  bara: () => like(1, 'bar'),
  kpa: () => like(1, 'kPa'),
  mmhg: () => like(1, 'mmHg'),
  kw: () => like(1, 'kW'),
  inAq: () => like(249.08891, 'Pa'),
  fc: () => like(1, 'lm/ft2'),
  gpg: () => like(GRAIN / US_GALLON, 'kg/m3'),
  arcmin: () => like(60 * ARCSEC, 'rad'),
  arcsec: () => like(ARCSEC, 'rad'),
  mas: () => like(ARCSEC / 1e3, 'rad'),
  µas: () => like(ARCSEC / 1e6, 'rad'),
  VA: () => like(1, 'W'),
  kVA: () => like(1, 'kW'),
  MVA: () => like(1, 'MW'),
  PiB: () => like(1024, 'TiB'),
  therm: () => like(1e5, 'BTU'),
  therms: () => like(1e5, 'BTU'),
  mpg: () => like(MILE / US_GALLON, 'm/m3'),
  '°R': () => like(5 / 9, 'K'),
};

const tidy = (t: string) =>
  t
    .trim()
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/⁴/g, '^4')
    .replace(/⁻¹/g, '^-1')
    .replace(/(US )?fl\.? ?oz/g, 'floz')
    .replace(/(imp|imperial|UK) gal(lons?)?/g, 'ukgal')
    .replace(/US (gal)/g, '$1')
    .replace(/sq\.? ?(ft|in|m|yd|mi|km|cm|mm)\b/g, '$1^2')
    .replace(/cu\.? ?(ft|in|m|yd)\b/g, '$1^3')
    .replace(/bar ?\(?(g|a)\)?$/, 'bar$1')
    .replace(/in ?(H₂O|H2O|WC|wc|wg)/g, 'inAq')
    .replace(/-days?\b/, '·day')
    .replace(/[·*]/g, ' ')
    .replace(/\s+per\s+/, '/')
    .replace(/^(per |\/)/, '1/');

const SCALE: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9 };

interface Read extends Unit {
  /** Words that aren't units, such as `plants` in `plants/acre`. */
  words: string;
  /** Whether the unit is an angle, which shares its dimensions with plain ratios. */
  angle: boolean;
  /** A family that shares dimensions with others but doesn't convert to them. */
  family: string;
}

const familyOf = (t: string) =>
  /(^|[\s/(])(psig|barg)($|[\s/^)])/.test(t)
    ? 'gauge'
    : /(^|[\s/(])[kM]?VA($|[\s/^)])/.test(t)
      ? 'apparent'
      : '';

function term(text: string): Read | null {
  let t = text.trim();
  let k = 1;
  const n = /^(\d+(\.\d+)?)\s*(?=[^\d\s.])/.exec(t);
  if (n) {
    k = Number(n[1]);
    t = t.slice(n[0].length);
  }
  const w = /^(thousand|million|billion) /.exec(t);
  if (w) {
    k *= SCALE[w[1]];
    t = t.slice(w[0].length);
  }
  let factor = k;
  let dims = like(1, 'm').dims.map(() => 0);
  const words: string[] = [];
  let angle = false;
  for (const raw of t.split(/\s+/)) {
    const part = raw === '′' ? 'arcmin' : raw === '″' ? 'arcsec' : raw;
    const u = Object.hasOwn(EXTRA, part) ? EXTRA[part]() : parseUnit(part);
    if (!u) {
      if (!/^[A-Za-z€£¥%]+$/.test(part)) return null;
      words.push(part.toLowerCase());
      continue;
    }
    if (/^(°|deg|degrees?|rads?|radians?|rev|turns?|rpm|arcmin|arcsec|mas|µas)(\^?\d)?$/.test(part))
      angle = true;
    factor *= u.factor;
    dims = dims.map((d, i) => d + u.dims[i]);
  }
  return { factor, dims, words: words.join(' '), angle, family: familyOf(t) };
}

/** A unit as written beside a field. */
function read(text: string): Read | null {
  const t = tidy(text);
  const whole = parseUnit(t);
  if (whole) {
    const angle = /(^|[\s/(])(°|deg|degrees?|rads?|radians?|rev|turns?|rpm)($|[\s/^)])/.test(t);
    return { ...whole, words: '', angle, family: '' };
  }
  if (/[()]/.test(t)) return null;
  const [head, ...rest] = t.split('/');
  const out = term(head);
  if (!out) return null;
  for (const r of rest) {
    const u = term(r);
    if (!u) return null;
    out.factor /= u.factor;
    out.dims = out.dims.map((d, i) => d - u.dims[i]);
    out.words += `/${u.words}`;
    out.angle ||= u.angle;
    out.family ||= u.family;
  }
  if (!/[^/]/.test(out.words)) out.words = '';
  return out;
}

const POWER: Record<string, number> = { dBm: 1e-3, dBW: 1 };

/** How to move a number between two units, or null when they don't convert. */
export function between(from: Spec, to: Spec): Move | null {
  const [a, b] = [from.unit!, to.unit!];
  if (a === b) return (x) => x;
  if (Object.hasOwn(POWER, a) || Object.hasOwn(POWER, b)) {
    const watts = (u: string) => {
      const r = parseUnit(u);
      return r && sameDims(r.dims, parseUnit('W')!.dims) ? r.factor : 0;
    };
    const [pa, pb] = [POWER[a], POWER[b]];
    if (pa && pb) return (x) => x + 10 * Math.log10(pa / pb);
    if (pa && watts(b)) return (x) => (pa * 10 ** (x / 10)) / watts(b);
    if (pb && watts(a)) return (x) => (x > 0 ? 10 * Math.log10((x * watts(a)) / pb) : NaN);
    return null;
  }
  const [u, v] = [read(a), read(b)];
  if (!u || !v || u.words !== v.words || u.angle !== v.angle || u.family !== v.family) return null;
  if (!sameDims(u.dims, v.dims)) {
    // Fuel economy: distance per volume against volume per distance.
    const flip =
      u.dims.some((d) => d !== 0) &&
      sameDims(
        u.dims,
        v.dims.map((d) => -d),
      );
    return flip && !u.words && /mpg|\/100 ?km/.test(a + b)
      ? (x) => (x ? 1 / (x * u.factor) / v.factor : NaN)
      : null;
  }
  const ratio: Move = (x) => (x * u.factor) / v.factor;
  if (!u.offset && !v.offset) return ratio;
  const shifted: Move = (x) => (x * u.factor + (u.offset ?? 0) - (v.offset ?? 0)) / v.factor;
  if (from.convert === 'difference' || to.convert === 'difference' || namesGap(from.label))
    return ratio;
  return shifted;
}

const plain = (s: Spec) => !s.format || s.format === 'plain';

/** The explicit conversion in force, as `[factor, offset]` from the field's own unit. */
function explicit(s: Spec, values: Partial<Values>): Conversion | undefined {
  let c: Conversion | undefined;
  for (const ch of activeChanges(s, values)) {
    if (ch.convert !== undefined && ch.convert !== 'difference') c = ch.convert;
    else if (ch.unit !== undefined || ch.format !== undefined) c = undefined;
  }
  return c;
}

const pair = (c: Conversion | undefined): [number, number] =>
  c === undefined || c === false ? [1, 0] : typeof c === 'number' ? [c, 0] : c;

const declared = (c: Conversion | undefined) => c !== undefined && c !== false;

/** The conversion factor and offset declared for a field in this state. */
export const factorOf = (s: Spec, values: Partial<Values>) => pair(explicit(s, values));

/** How a number moves between two states of one field, or null when it stays. */
export function mover(
  base: Spec,
  was: Spec,
  is: Spec,
  before: Partial<Values>,
  after: Partial<Values>,
): Move | null {
  if (base.kind !== 'number' || base.convert === false) return null;
  const [c0, c1] = [explicit(base, before), explicit(base, after)];
  if (c0 === false || c1 === false) return null;
  if (declared(c0) || declared(c1)) {
    const [[k0, o0], [k1, o1]] = [pair(c0), pair(c1)];
    if (k0 === k1 && o0 === o1) return null;
    return (x) => ((x - o0) / k0) * k1 + o1;
  }
  if (!was.unit || !is.unit || was.unit === is.unit || !plain(was) || !plain(is)) return null;
  // A new label usually means a different quantity, and a whole number is usually a count.
  if (was.label !== is.label || base.integer) return null;
  return between(was, is);
}

/** Whether the author settled how this field moves. */
const settledBy = (base: Spec, before: Partial<Values>, after: Partial<Values>) =>
  base.convert === false ||
  explicit(base, before) !== undefined ||
  explicit(base, after) !== undefined;

/** Whether a field that stays put means something else after the switch. */
function stranded(base: Spec, before: Partial<Values>, after: Partial<Values>): boolean {
  if (!base.follows || settledBy(base, before, after)) return false;
  const [was, is] = [resolve(base, before), resolve(base, after)];
  if (was === is) return false;
  if (base.kind === 'number') {
    if (mover(base, was, is, before, after)) return false;
    return (
      was.unit !== is.unit ||
      was.label !== is.label ||
      (was.format ?? 'plain') !== (is.format ?? 'plain')
    );
  }
  // "Pace per km" turning into "Pace per mile" is a quantity too.
  return (
    (base.kind === 'text' || base.kind === 'grid' || base.kind === 'json') && was.label !== is.label
  );
}

/** Every part of the inputs that follows something, with the input that holds it. */
export function followers(
  inputs: Record<string, Spec>,
): { key: string; part?: string; spec: Spec }[] {
  const out: { key: string; part?: string; spec: Spec }[] = [];
  for (const key of Object.keys(inputs)) {
    const s = inputs[key];
    if (s.follows) out.push({ key, spec: s });
    if (s.of?.follows) out.push({ key, part: '', spec: s.of });
    for (const part of Object.keys(s.columns ?? {}))
      if (s.columns![part].follows) out.push({ key, part, spec: s.columns![part] });
  }
  return out;
}

/**
 * Whether entered numbers convert when the inputs go from `before` to `after`. Either every
 * field whose unit or label changes converts, or none does.
 */
export function converts(
  inputs: Record<string, Spec>,
  before: Partial<Values>,
  after: Partial<Values>,
): boolean {
  const all = followers(inputs);
  if (!all.length) return false;
  const moved = Object.keys(inputs).filter(
    (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
  );
  if (moved.some((k) => inputs[k].convert === false && inputs[k].kind !== 'number')) return false;
  return !all.some((f) => stranded(f.spec, before, after));
}

/** A converted number, rounded for reading and kept inside bounds it only just misses. */
export function moved(x: number, move: Move, is: Spec): number {
  const y = move(x);
  if (!Number.isFinite(y)) return x;
  let r = is.integer ? Math.round(y) : Number(y.toPrecision(6));
  if (r === 0) r = 0;
  // Bounds are often rounded by hand, so a near miss is forgiven. A far one shows as an error.
  const slack = (b: number) => Math.max(Math.abs(b) * 0.01, is.integer ? 0.5 : 0);
  if (is.max !== undefined && r > is.max && r - is.max <= slack(is.max)) return is.max;
  if (is.min !== undefined && r < is.min && is.min - r <= slack(is.min)) return is.min;
  return r;
}
