import { refuse } from 'formulast';
import { clip, pad } from '../_shared/w1-cal';

export const US = 1000000n;
const KEYS = ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds'] as const;
export type Key = (typeof KEYS)[number];
/** Microseconds per fixed unit. */
const SIZE: Partial<Record<Key, bigint>> = {
  weeks: 604800n * US,
  days: 86400n * US,
  hours: 3600n * US,
  minutes: 60n * US,
  seconds: US,
};
const LETTER: Record<Key, string> = {
  years: 'Y',
  months: 'M',
  weeks: 'W',
  days: 'D',
  hours: 'H',
  minutes: 'M',
  seconds: 'S',
};

export interface Dur {
  sign: 1 | -1;
  /** Whole units as written; seconds may hold microseconds. */
  n: Record<Key, number>;
  /** Sub-second microseconds, 0 to 999999. */
  micro: number;
  form: string;
  spread: boolean;
}

const no = (m: string): never => refuse(m, 'duration');
const zero = (): Record<Key, number> => ({
  years: 0,
  months: 0,
  weeks: 0,
  days: 0,
  hours: 0,
  minutes: 0,
  seconds: 0,
});

interface Part {
  k: Key;
  whole: string;
  frac: string;
  neg: boolean;
  /** The unit as written, when several share one slot. */
  unit?: string;
}

export const fixedUs = (d: Dur, keys: readonly Key[] = KEYS) =>
  keys.reduce(
    (s, k) => s + (SIZE[k] ? BigInt(d.n[k]) * SIZE[k]! : 0n),
    keys.includes('seconds') ? BigInt(d.micro) : 0n,
  );

function build(parts: Part[], sign: 1 | -1, form: string, strict: boolean): Dur {
  const d: Dur = { sign, n: zero(), micro: 0, form, spread: false };
  const seen = new Set<string>();
  let extra = 0n;
  let anyNeg = false;
  let anyPos = false;
  for (const [i, p] of parts.entries()) {
    const unit = p.unit ?? p.k;
    if (seen.has(unit)) no(`The ${unit} are given twice.`);
    seen.add(unit);
    const whole = p.whole.replace(/^0+(?=\d)/, '') || '0';
    if (whole.length > 12) no('That duration is too long.');
    const frac = p.frac.replace(/0+$/, '');
    if (p.frac && strict && i < parts.length - 1)
      no('ISO 8601 allows a fraction only on the smallest unit given.');
    if (+whole || frac) {
      if (p.neg) anyNeg = true;
      else anyPos = true;
    }
    d.n[p.k] += +whole;
    if (!frac) continue;
    if (frac.length > 9) no('Use at most 9 decimal places.');
    const num = BigInt(frac);
    const den = 10n ** BigInt(frac.length);
    const size = SIZE[p.k];
    if (!size) {
      if (p.k === 'years' && (num * 12n) % den === 0n) {
        d.n.months += Number((num * 12n) / den);
        d.spread = true;
        continue;
      }
      return no(
        'Fractions of years or months have no fixed length. Only fractions of a year that make whole months, such as P1.5Y, are accepted.',
      );
    }
    const scaled = num * size;
    if (scaled % den !== 0n) no('That fraction is finer than one microsecond.');
    extra += scaled / den;
    if (p.k !== 'seconds') d.spread = true;
  }
  if (anyNeg && anyPos) no('Mixed signs inside one duration are not supported.');
  if (anyNeg) {
    if (sign < 0) no('Put the minus sign once, before the P.');
    d.sign = -1;
  }
  // Carry fractions into smaller units.
  for (const k of ['days', 'hours', 'minutes', 'seconds'] as Key[]) {
    const q = extra / SIZE[k]!;
    d.n[k] += Number(q);
    extra -= q * SIZE[k]!;
  }
  d.micro = Number(extra);
  if (d.n.years * 12 + d.n.months > 120000 || fixedUs(d) > 3660000n * 86400n * US)
    no('That duration is longer than 10,000 years.');
  if (!d.n.years && !d.n.months && fixedUs(d) === 0n) d.sign = 1;
  return d;
}

function parseIso(t: string): Dur {
  let s = t.toUpperCase();
  let sign: 1 | -1 = 1;
  if (s[0] === '-' || s[0] === '+') {
    if (s[0] === '-') sign = -1;
    s = s.slice(1);
  }
  if (/^P\d{4}-?\d{2}-?\d{2}($|T)/.test(s) || /^P.*:/.test(s))
    no(
      'The alternative ISO 8601 form (PYYYY-MM-DDThh:mm:ss) is not supported. Use the form P1Y2M3D.',
    );
  const halves = s.slice(1).split('T');
  if (halves.length > 2) no('A duration has at most one T.');
  if (halves.length === 2 && !halves[1]) no('Put a time amount after T, such as PT30M.');
  const parts: Part[] = [];
  for (const [side, h] of halves.entries()) {
    const order: Key[] = side
      ? ['hours', 'minutes', 'seconds']
      : ['years', 'months', 'weeks', 'days'];
    let last = -1;
    let rest = h;
    while (rest) {
      const m = /^(-?)(\d+)(?:[.,](\d+))?([A-Z])/.exec(rest);
      if (!m)
        return no(`Can't read "${clip(rest, 20)}" in the duration. Write it like P1Y2M3DT4H5M6S.`);
      const at = order.findIndex((k) => LETTER[k] === m[4]);
      if (at < 0)
        no(
          side
            ? `"${m[4]}" is not a time unit. Use H, M, or S after T.`
            : m[4] === 'H' || m[4] === 'S'
              ? `Put T before hours and seconds, as in PT${m[2]}${m[4]}.`
              : `"${m[4]}" is not a date unit. Use Y, M, W, or D.`,
        );
      if (at <= last) no('Units must appear once each, from largest to smallest.');
      last = at;
      parts.push({ k: order[at], whole: m[2], frac: m[3] ?? '', neg: m[1] === '-' });
      rest = rest.slice(m[0].length);
    }
  }
  if (!parts.length) no('The duration is empty. Write something like P3D or PT2H.');
  return build(parts, sign, 'ISO 8601', true);
}

const WORDS = new Map<string, Key>();
for (const [k, ws] of [
  ['years', 'y yr yrs year years'],
  ['months', 'mo mos mth mths month months'],
  ['weeks', 'w wk wks week weeks'],
  ['days', 'd day days'],
  ['hours', 'h hr hrs hour hours'],
  ['minutes', 'm min mins minute minutes'],
  ['seconds', 's sec secs second seconds'],
] as [Key, string][])
  for (const w of ws.split(' ')) WORDS.set(w, k);

export function parseDuration(text: string): Dur {
  const t = text.trim().replace(/^−/, '-');
  if (!t) no('Enter a duration such as P1Y2M10DT2H30M.');
  if (/^R\d*\//i.test(t) || t.includes('/'))
    no('Intervals and repeating intervals are not supported. Give the duration alone.');
  if (/^[+-]?p/i.test(t)) return parseIso(t);
  let s = t.toLowerCase();
  let sign: 1 | -1 = 1;
  if (s[0] === '-' || s[0] === '+') {
    if (s[0] === '-') sign = -1;
    s = s.slice(1).trim();
  }
  let m = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(s);
  const mf = /^(\d+):([0-5]\d):([0-5]\d)\.(\d+)$/.exec(s);
  if (m || mf) {
    m = (m ?? mf)!;
    return build(
      [
        { k: 'hours', whole: m[1], frac: '', neg: false },
        { k: 'minutes', whole: m[2], frac: '', neg: false },
        { k: 'seconds', whole: m[3] ?? '0', frac: m[4] ?? '', neg: false },
      ],
      sign,
      'Clock (hours:minutes:seconds)',
      false,
    );
  }
  m = /^(\d+)(?:\.(\d+))?$/.exec(s);
  if (m)
    return build(
      [{ k: 'seconds', whole: m[1], frac: m[2] ?? '', neg: false }],
      sign,
      'Seconds',
      false,
    );
  const parts: Part[] = [];
  let rest = s;
  while (rest) {
    const w = /^(\d+)(?:\.(\d+))?\s*([a-z]+)/.exec(rest);
    if (!w) return no(`Can't read "${clip(rest, 30)}". Write P1DT2H, 1 day 2 hours, or 26:00:00.`);
    rest = rest.slice(w[0].length).replace(/^\s*(?:,\s*)?(?:and\s+)?/, '');
    if (/^(ms|msec|msecs|milliseconds?)$/.test(w[3])) {
      const digits = (w[1] + (w[2] ?? '')).padStart(4 + (w[2]?.length ?? 0), '0');
      const cut = digits.length - 3 - (w[2]?.length ?? 0);
      parts.push({
        k: 'seconds',
        whole: digits.slice(0, cut),
        frac: digits.slice(cut),
        neg: false,
        unit: 'milliseconds',
      });
      continue;
    }
    const k = WORDS.get(w[3]);
    if (!k) return no(`Unknown unit "${clip(w[3], 20)}".`);
    parts.push({ k, whole: w[1], frac: w[2] ?? '', neg: false });
  }
  return build(parts, sign, 'Written units', false);
}

export const secText = (whole: number | bigint, micro: number) =>
  micro ? `${whole}.${pad(micro, 6).replace(/0+$/, '')}` : `${whole}`;

/** Decimal text of `us / per`, rounded to 6 places. */
export function decimal(us: bigint, per: bigint): string {
  const q = (us * US * 2n + per) / (per * 2n);
  return secText(q / US, Number(q % US));
}

export function writeIso(d: Dur): string {
  const part = (k: Key) =>
    k === 'seconds'
      ? d.n.seconds || d.micro
        ? `${secText(d.n.seconds, d.micro)}S`
        : ''
      : d.n[k]
        ? `${d.n[k]}${LETTER[k]}`
        : '';
  const date = KEYS.slice(0, 4).map(part).join('');
  const time = KEYS.slice(4).map(part).join('');
  if (!date && !time) return 'PT0S';
  return `${d.sign < 0 ? '-' : ''}P${date}${time ? `T${time}` : ''}`;
}

export function balance(d: Dur): Dur {
  const n = zero();
  const months = d.n.years * 12 + d.n.months;
  n.years = Math.floor(months / 12);
  n.months = months % 12;
  let us = fixedUs(d);
  for (const k of ['days', 'hours', 'minutes', 'seconds'] as Key[]) {
    n[k] = Number(us / SIZE[k]!);
    us %= SIZE[k]!;
  }
  return { ...d, n, micro: Number(us) };
}

export function words(d: Dur): string {
  const out: string[] = [];
  for (const k of KEYS) {
    const v = k === 'seconds' ? secText(d.n.seconds, d.micro) : String(d.n[k]);
    if (v !== '0') out.push(`${v} ${v === '1' ? k.slice(0, -1) : k}`);
  }
  if (!out.length) return '0 seconds';
  const list =
    out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out[out.length - 1]}` : out[0];
  return (d.sign < 0 ? 'minus ' : '') + list;
}

export function clockText(us: bigint): string {
  const s = us / US;
  return `${s / 3600n}:${pad(Number((s / 60n) % 60n))}:${pad(Number(s % 60n))}${us % US ? secText(0, Number(us % US)).slice(1) : ''}`;
}

export { KEYS };
